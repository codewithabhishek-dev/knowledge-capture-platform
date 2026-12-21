"""Tag and capture-tag endpoint authentication and request validation (no database needed).

Behaviour that depends on PostgreSQL (ownership scoping, uniqueness, cascades) is covered in
tests/integration/test_tags_api.py.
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
from knowledge_capture.schemas.tag import MAX_TAGS_PER_CAPTURE, TagCreateRequest

# Endpoints shared with the extension use their own auth dependencies; override all of them.
USER_DEPENDENCIES = (get_current_user, read_access, write_access)

TAG_URL = f"/api/v1/tags/{uuid4()}"
CAPTURE_TAGS_URL = f"/api/v1/captures/{uuid4()}/tags"
CAPTURE_TAG_URL = f"{CAPTURE_TAGS_URL}/{uuid4()}"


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
        ("POST", "/api/v1/tags", {"name": "x"}),
        ("GET", "/api/v1/tags", None),
        ("GET", TAG_URL, None),
        ("PATCH", TAG_URL, {"name": "x"}),
        ("DELETE", TAG_URL, None),
        ("GET", CAPTURE_TAGS_URL, None),
        ("PUT", CAPTURE_TAGS_URL, {"tag_ids": []}),
        ("DELETE", CAPTURE_TAG_URL, None),
    ],
)
async def test_every_tag_endpoint_requires_a_bearer_token(
    async_client: AsyncClient, method: str, url: str, body: dict[str, object] | None
) -> None:
    response = await async_client.request(method, url, json=body)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 101},
        {"name": "a\x00b"},  # NUL would be a database error, not a validation error
        {"name": "line\nbreak"},
        {"name": None},
        {"is_favorite": None},
        {"is_favorite": "maybe"},
        {"name": "ok", "user_id": str(uuid4())},
        {"name": "ok", "id": str(uuid4())},
    ],
)
async def test_create_and_update_reject_invalid_or_untrusted_fields(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    assert (await async_client.post("/api/v1/tags", json=body)).status_code == 422
    # An empty update body is a valid no-op, so only compare bodies that carry a bad field.
    if body:
        assert (await async_client.patch(TAG_URL, json=body)).status_code == 422


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"tag_ids": None},
        {"tag_ids": "x"},
        {"tag_ids": ["not-a-uuid"]},
        {"tag_ids": [str(uuid4()) for _ in range(MAX_TAGS_PER_CAPTURE + 1)]},
        {"tag_ids": [], "user_id": str(uuid4())},
    ],
)
async def test_replace_rejects_invalid_bodies(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    response = await async_client.put(CAPTURE_TAGS_URL, json=body)

    assert response.status_code == 422


@pytest.mark.parametrize("query", ["limit=0", "limit=101", "offset=-1"])
async def test_list_rejects_invalid_pagination(
    async_client: AsyncClient, signed_in: None, query: str
) -> None:
    response = await async_client.get(f"/api/v1/tags?{query}")

    assert response.status_code == 422


async def test_malformed_ids_are_422(async_client: AsyncClient, signed_in: None) -> None:
    assert (await async_client.get("/api/v1/tags/nope")).status_code == 422
    assert (await async_client.get("/api/v1/captures/nope/tags")).status_code == 422


def test_name_is_trimmed() -> None:
    assert TagCreateRequest(name="  reading  ").name == "reading"
