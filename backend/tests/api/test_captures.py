"""Capture endpoint authentication and request validation (no database needed).

Behaviour that depends on PostgreSQL (ownership scoping, idempotency, soft deletion) is
covered in tests/integration/test_captures_api.py.
"""

from collections.abc import AsyncIterator, Iterator
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from httpx import AsyncClient

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app

# Endpoints shared with the extension use their own auth dependencies; override all of them.
USER_DEPENDENCIES = (get_current_user, read_access, write_access)

CAPTURE_URL = f"/api/v1/captures/{uuid4()}"


def valid_body(**overrides: object) -> dict[str, object]:
    return {
        "workspace_id": str(uuid4()),
        "title": "Title",
        "content": "Body",
        "source_url": "https://example.com/a",
        **overrides,
    }


@pytest.fixture(autouse=True)
def database_is_never_used() -> Iterator[AsyncMock]:
    # Requests rejected before the handler runs must not touch any database.
    session = AsyncMock()

    async def fake_db() -> AsyncIterator[AsyncMock]:
        yield session

    app.dependency_overrides[get_db] = fake_db
    yield session
    assert not session.method_calls
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def signed_in() -> Iterator[None]:
    for dependency in USER_DEPENDENCIES:
        app.dependency_overrides[dependency] = lambda: AuthenticatedUser(
            id=str(uuid4()), email=None
        )
    yield
    for dependency in USER_DEPENDENCIES:
        app.dependency_overrides.pop(dependency, None)


@pytest.mark.parametrize(
    ("method", "url", "body"),
    [
        ("POST", "/api/v1/captures", valid_body()),
        ("GET", "/api/v1/captures", None),
        ("GET", CAPTURE_URL, None),
        ("PATCH", CAPTURE_URL, {"title": "New"}),
        ("DELETE", CAPTURE_URL, None),
    ],
)
async def test_every_capture_endpoint_requires_a_bearer_token(
    async_client: AsyncClient, method: str, url: str, body: dict[str, object] | None
) -> None:
    response = await async_client.request(method, url, json=body)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "body",
    [
        valid_body(capture_type="video"),
        valid_body(content_format="pdf"),
        valid_body(user_id=str(uuid4())),
        valid_body(extension_session_id=str(uuid4())),
        valid_body(id=str(uuid4())),
        valid_body(source_url_normalized="https://example.com/a"),
        valid_body(title=""),
        valid_body(title="x" * 501),
        valid_body(content=""),
        valid_body(source_url="javascript:alert(1)"),
        valid_body(source_url="https://example.com:notaport/"),
        valid_body(source_url="/relative"),
        valid_body(client_capture_id="not-a-uuid"),
        valid_body(captured_at="2026-01-01T00:00:00"),  # naive datetime
        valid_body(source_url=None),  # a page needs a source
        # Favicon URLs are untrusted: only plain http(s) without credentials.
        valid_body(source_favicon_url="javascript:alert(1)"),
        valid_body(source_favicon_url="data:image/png;base64,AAAA"),
        valid_body(source_favicon_url="file:///etc/passwd"),
        valid_body(source_favicon_url="ftp://example.com/favicon.ico"),
        valid_body(source_favicon_url="//example.com/favicon.ico"),
        valid_body(source_favicon_url="/favicon.ico"),
        valid_body(source_favicon_url="https://user:secret@example.com/favicon.ico"),
        valid_body(source_favicon_url="https://example.com:notaport/favicon.ico"),
        valid_body(source_favicon_url=""),
        valid_body(source_favicon_url="https://example.com/" + "a" * 2048),
        valid_body(capture_type="selection", source_url=None),
        {"title": "T", "content": "C"},  # no workspace
    ],
)
async def test_create_rejects_invalid_or_untrusted_fields(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    response = await async_client.post("/api/v1/captures", json=body)

    assert response.status_code == 422


@pytest.mark.parametrize("capture_type", ["page", "selection", "note"])
@pytest.mark.parametrize("content_format", ["text", "markdown", "html"])
def test_every_supported_type_and_format_is_accepted_by_the_schema(
    capture_type: str, content_format: str
) -> None:
    from knowledge_capture.schemas.capture import CaptureCreateRequest

    request = CaptureCreateRequest.model_validate(
        valid_body(capture_type=capture_type, content_format=content_format)
    )

    assert request.capture_type == capture_type


@pytest.mark.parametrize(
    "body",
    [
        {"user_id": str(uuid4())},
        {"extension_session_id": str(uuid4())},
        {"title": None},
        {"is_favorite": None},
        {"is_favorite": "maybe"},
        {"content": None},
        {"workspace_id": None},
        {"capture_type": "video"},
        {"content_format": "pdf"},
        {"source_url": "ftp://example.com"},
        {"source_favicon_url": "javascript:alert(1)"},
        {"deleted_at": "2026-01-01T00:00:00Z"},
    ],
)
async def test_update_rejects_invalid_or_untrusted_fields(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    response = await async_client.patch(CAPTURE_URL, json=body)

    assert response.status_code == 422


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "capture_type=video",
        "content_format=pdf",
        "is_favorite=maybe",
        "workspace_id=x",
        "tag_ids=x",
        "sort=oldest",
        "sort=relevance",  # needs a search query
        "q=a%00b",
        f"q={'x' * 201}",
        "created_from=2026-02-01T00:00:00Z&created_to=2026-01-01T00:00:00Z",
        "updated_from=2026-02-01T00:00:00Z&updated_to=2026-01-01T00:00:00Z",
        "created_from=2026-02-01T00:00:00",  # naive datetime
        f"user_id={uuid4()}",  # unknown parameters are rejected, never ignored
        "&".join(f"tag_ids={uuid4()}" for _ in range(11)),  # more than the 10-tag limit
    ],
)
async def test_list_rejects_invalid_query(
    async_client: AsyncClient, signed_in: None, query: str
) -> None:
    response = await async_client.get(f"/api/v1/captures?{query}")

    assert response.status_code == 422


async def test_malformed_capture_id_is_rejected(async_client: AsyncClient, signed_in: None) -> None:
    assert (await async_client.get("/api/v1/captures/nope")).status_code == 422


@pytest.mark.parametrize(
    "favicon",
    [None, "https://example.com/favicon.ico", "http://cdn.example.com/a/icon.svg?v=2"],
)
def test_favicon_is_optional_and_accepts_plain_http_urls(favicon: str | None) -> None:
    from knowledge_capture.schemas.capture import CaptureCreateRequest

    body = valid_body() if favicon is None else valid_body(source_favicon_url=favicon)
    assert CaptureCreateRequest.model_validate(body).source_favicon_url == favicon


def test_source_host_at_the_column_limit_is_accepted_and_stored_whole() -> None:
    from knowledge_capture.schemas.capture import MAX_SOURCE_HOST_LENGTH, CaptureCreateRequest
    from knowledge_capture.services.captures import _source_columns

    host = "A" * (MAX_SOURCE_HOST_LENGTH - len(".com")) + ".com"
    url = f"https://{host}/page"

    assert CaptureCreateRequest.model_validate(valid_body(source_url=url)).source_url == url
    columns = _source_columns(url)
    assert columns["source_domain"] == host.lower()  # normalized, not cut
    assert columns["source_url_normalized"] == f"https://{host.lower()}/page"


def test_source_host_over_the_column_limit_is_rejected_not_truncated() -> None:
    from pydantic import ValidationError

    from knowledge_capture.schemas.capture import MAX_SOURCE_HOST_LENGTH, CaptureCreateRequest

    url = f"https://{'a' * MAX_SOURCE_HOST_LENGTH}.com/page"

    with pytest.raises(ValidationError, match="host longer than"):
        CaptureCreateRequest.model_validate(valid_body(source_url=url))


def test_repeated_tag_ids_count_once_against_the_filter_limit() -> None:
    from knowledge_capture.schemas.capture import MAX_TAG_FILTERS, CaptureListQuery

    tag_id = uuid4()
    query = CaptureListQuery.model_validate({"tag_ids": [tag_id] * (MAX_TAG_FILTERS + 5)})

    assert query.tag_ids == [tag_id]


def test_tag_filter_limit_applies_to_distinct_ids() -> None:
    from pydantic import ValidationError

    from knowledge_capture.schemas.capture import MAX_TAG_FILTERS, CaptureListQuery

    ids = [uuid4() for _ in range(MAX_TAG_FILTERS)]
    assert CaptureListQuery.model_validate({"tag_ids": ids + ids}).tag_ids == ids

    with pytest.raises(ValidationError, match="different tags"):
        CaptureListQuery.model_validate({"tag_ids": [*ids, uuid4()]})


async def test_list_accepts_the_same_tag_id_repeated(
    async_client: AsyncClient, signed_in: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Reaches the service with a de-duplicated filter; the service itself is stubbed.
    seen: list[list[object]] = []

    async def fake_list(db: object, user_id: object, query: object) -> list[object]:
        seen.append(query.tag_ids)  # type: ignore[attr-defined]
        return []

    monkeypatch.setattr("knowledge_capture.services.captures.list_captures", fake_list)
    tag_id = uuid4()

    response = await async_client.get("/api/v1/captures?" + "&".join([f"tag_ids={tag_id}"] * 12))

    assert response.status_code == 200
    assert seen == [[tag_id]]
