"""Workspace endpoint authentication and request validation (no database needed).

Behaviour that depends on PostgreSQL (ownership scoping, case-insensitive uniqueness,
foreign keys) is covered in tests/integration/test_workspaces_api.py.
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

WORKSPACE_URL = f"/api/v1/workspaces/{uuid4()}"


@pytest.fixture(autouse=True)
def database_is_never_used() -> Iterator[AsyncMock]:
    # Requests rejected before the handler runs must not touch any database, including the
    # one backend/.env may point at.
    session = AsyncMock()

    async def fake_db() -> AsyncIterator[AsyncMock]:
        yield session

    app.dependency_overrides[get_db] = fake_db
    yield session
    session.assert_not_called()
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
        ("POST", "/api/v1/workspaces", {"name": "Inbox"}),
        ("GET", "/api/v1/workspaces", None),
        ("GET", WORKSPACE_URL, None),
        ("PATCH", WORKSPACE_URL, {"name": "Renamed"}),
        ("DELETE", WORKSPACE_URL, None),
    ],
)
async def test_every_workspace_endpoint_requires_a_bearer_token(
    async_client: AsyncClient, method: str, url: str, body: dict[str, str] | None
) -> None:
    response = await async_client.request(method, url, json=body)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "body",
    [
        {"name": "Inbox", "owner_user_id": str(uuid4())},
        {"name": "Inbox", "is_default": True},
        {"name": "Inbox", "id": str(uuid4())},
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 151},
        {"name": "Inbox", "description": "x" * 2001},
        {},
    ],
)
async def test_create_rejects_invalid_or_untrusted_fields(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    response = await async_client.post("/api/v1/workspaces", json=body)

    assert response.status_code == 422


@pytest.mark.parametrize(
    "body",
    [
        {"owner_user_id": str(uuid4())},
        {"name": None},
        {"name": "  "},
        {"is_default": True},
    ],
)
async def test_update_rejects_invalid_or_untrusted_fields(
    async_client: AsyncClient, signed_in: None, body: dict[str, object]
) -> None:
    response = await async_client.patch(WORKSPACE_URL, json=body)

    assert response.status_code == 422


@pytest.mark.parametrize(
    ("method", "url"),
    [("GET", "/api/v1/workspaces/not-a-uuid"), ("DELETE", "/api/v1/workspaces/1")],
)
async def test_malformed_workspace_id_is_rejected(
    async_client: AsyncClient, signed_in: None, method: str, url: str
) -> None:
    response = await async_client.request(method, url)

    assert response.status_code == 422


@pytest.mark.parametrize("query", ["limit=0", "limit=101", "offset=-1"])
async def test_list_rejects_out_of_range_pagination(
    async_client: AsyncClient, signed_in: None, query: str
) -> None:
    response = await async_client.get(f"/api/v1/workspaces?{query}")

    assert response.status_code == 422


async def test_malformed_supabase_user_id_is_rejected(async_client: AsyncClient) -> None:
    for dependency in USER_DEPENDENCIES:
        app.dependency_overrides[dependency] = lambda: AuthenticatedUser(
            id="not-a-uuid", email=None
        )
    try:
        response = await async_client.get("/api/v1/workspaces")
    finally:
        for dependency in USER_DEPENDENCIES:
            app.dependency_overrides.pop(dependency, None)

    assert response.status_code == 401
