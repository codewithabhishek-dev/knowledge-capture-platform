"""Extension access tokens on the shared capture, workspace and tag endpoints.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Never point this at Supabase.

Real token signing and a real `extension_sessions` row are used, so this also covers the
request flow "extension auth dependency queries the session, then a service opens its own
transaction".
"""

import os
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession, create_async_engine
from supabase_auth.errors import AuthApiError

from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_tokens import create_access_token
from knowledge_capture.core.security import get_supabase_client
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app

CLIENT_ID = "a" * 32
BOTH_SCOPES = "capture:read capture:write"


@pytest.fixture(autouse=True)
def signing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "SECRET_KEY", "integration-test-signing-key-32-bytes-min")


class _RejectingSupabase:
    """Stands in for Supabase: every token is rejected, as a non-website token would be."""

    auth = SimpleNamespace(
        get_user=lambda _token: (_ for _ in ()).throw(AuthApiError("invalid", 401, "bad_jwt"))
    )


@pytest.fixture
async def connection() -> AsyncIterator[AsyncConnection]:
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set TEST_DATABASE_URL to run the PostgreSQL integration checks")
    engine = create_async_engine(database_url)
    try:
        async with engine.connect() as conn:
            transaction = await conn.begin()
            try:
                yield conn
            finally:
                await transaction.rollback()
    finally:
        await engine.dispose()


@pytest.fixture
async def client(connection: AsyncConnection) -> AsyncIterator[AsyncClient]:
    async def test_db() -> AsyncIterator[AsyncSession]:
        async with AsyncSession(
            bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
        ) as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    app.dependency_overrides[get_supabase_client] = lambda: _RejectingSupabase()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_supabase_client, None)


async def _user_with_workspace(connection: AsyncConnection) -> tuple[UUID, UUID]:
    user_id, workspace_id = uuid4(), uuid4()
    await connection.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
    await connection.execute(text("INSERT INTO users (id) VALUES (:id)"), {"id": user_id})
    await connection.execute(
        text(
            "INSERT INTO workspaces (id, owner_user_id, name, is_default) "
            "VALUES (:w, :u, 'Inbox', true)"
        ),
        {"w": workspace_id, "u": user_id},
    )
    return user_id, workspace_id


async def _session(
    connection: AsyncConnection,
    user_id: UUID,
    scope: str = BOTH_SCOPES,
    revoked: bool = False,
) -> UUID:
    session_id = uuid4()
    await connection.execute(
        text(
            "INSERT INTO extension_sessions (id, user_id, client_id, scope, expires_at, revoked_at) "
            "VALUES (:id, :u, :c, :s, :e, :r)"
        ),
        {
            "id": session_id,
            "u": user_id,
            "c": CLIENT_ID,
            "s": scope,
            "e": datetime.now(UTC) + timedelta(days=1),
            "r": datetime.now(UTC) if revoked else None,
        },
    )
    return session_id


def _headers(user_id: UUID, session_id: UUID, scope: str = BOTH_SCOPES) -> dict[str, str]:
    token, _ = create_access_token(user_id, session_id, CLIENT_ID, scope)
    return {"Authorization": f"Bearer {token}"}


def _selection(workspace_id: UUID, **fields: object) -> dict[str, object]:
    return {
        "workspace_id": str(workspace_id),
        "client_capture_id": str(uuid4()),
        "capture_type": "selection",
        "title": "Page title",
        "content": "Selected text",
        "source_url": "https://example.com/article",
        "source_title": "Page title",
        **fields,
    }


async def test_extension_captures_are_normal_captures_the_website_can_read(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    headers = _headers(user_id, await _session(connection, user_id))

    workspaces = await client.get("/api/v1/workspaces", headers=headers)
    assert [w["id"] for w in workspaces.json()] == [str(workspace_id)]

    created = await client.post("/api/v1/captures", json=_selection(workspace_id), headers=headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["source_url"] == "https://example.com/article"
    assert body["source_domain"] == "example.com"
    assert body["source_title"] == "Page title"

    # The same rows come back from the list and detail endpoints (what All Captures uses).
    listing = await client.get("/api/v1/captures", headers=headers)
    assert [c["id"] for c in listing.json()] == [body["id"]]
    found = await client.get("/api/v1/captures", params={"q": "Selected"}, headers=headers)
    assert [c["id"] for c in found.json()] == [body["id"]]
    detail = await client.get(f"/api/v1/captures/{body['id']}", headers=headers)
    assert detail.json()["content"] == "Selected text"


async def test_tags_are_assigned_with_the_complete_set_and_listed(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    tag_ids = [uuid4(), uuid4()]
    for index, tag_id in enumerate(tag_ids):
        await connection.execute(
            text("INSERT INTO tags (id, user_id, name) VALUES (:id, :u, :n)"),
            {"id": tag_id, "u": user_id, "n": f"tag{index}"},
        )
    headers = _headers(user_id, await _session(connection, user_id))

    assert len((await client.get("/api/v1/tags", headers=headers)).json()) == 2
    capture = (
        await client.post("/api/v1/captures", json=_selection(workspace_id), headers=headers)
    ).json()
    put = await client.put(
        f"/api/v1/captures/{capture['id']}/tags",
        json={"tag_ids": [str(t) for t in tag_ids]},
        headers=headers,
    )
    assert put.status_code == 200, put.text
    listed = await client.get(f"/api/v1/captures/{capture['id']}/tags", headers=headers)
    assert {t["id"] for t in listed.json()} == {str(t) for t in tag_ids}


async def test_retrying_with_the_same_client_capture_id_creates_one_capture(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    headers = _headers(user_id, await _session(connection, user_id))
    body = _selection(workspace_id)

    first = await client.post("/api/v1/captures", json=body, headers=headers)
    second = await client.post("/api/v1/captures", json=body, headers=headers)

    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json()["id"] == second.json()["id"]


async def test_read_only_scope_cannot_write(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    session_id = await _session(connection, user_id, scope="capture:read")
    headers = _headers(user_id, session_id, scope="capture:read")

    assert (await client.get("/api/v1/captures", headers=headers)).status_code == 200
    response = await client.post("/api/v1/captures", json=_selection(workspace_id), headers=headers)
    assert response.status_code == 403


async def test_write_only_scope_cannot_read(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, _ = await _user_with_workspace(connection)
    session_id = await _session(connection, user_id, scope="capture:write")
    headers = _headers(user_id, session_id, scope="capture:write")

    assert (await client.get("/api/v1/workspaces", headers=headers)).status_code == 403


async def test_revoked_session_and_garbage_tokens_are_rejected(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, _ = await _user_with_workspace(connection)
    revoked = _headers(user_id, await _session(connection, user_id, revoked=True))
    unknown_session = _headers(user_id, uuid4())

    assert (await client.get("/api/v1/captures", headers=revoked)).status_code == 401
    assert (await client.get("/api/v1/captures", headers=unknown_session)).status_code == 401
    garbage = {"Authorization": "Bearer not-a-token"}
    assert (await client.get("/api/v1/captures", headers=garbage)).status_code == 401


async def test_extension_cannot_use_website_only_operations(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    headers = _headers(user_id, await _session(connection, user_id))
    capture = (
        await client.post("/api/v1/captures", json=_selection(workspace_id), headers=headers)
    ).json()
    tag_id = uuid4()
    await connection.execute(
        text("INSERT INTO tags (id, user_id, name) VALUES (:id, :u, 'x')"),
        {"id": tag_id, "u": user_id},
    )
    cid = capture["id"]

    attempts = [
        ("PATCH", f"/api/v1/captures/{cid}", {"title": "x"}),
        ("DELETE", f"/api/v1/captures/{cid}", None),
        ("DELETE", f"/api/v1/captures/{cid}/tags/{tag_id}", None),
        ("POST", "/api/v1/workspaces", {"name": "New"}),
        ("PATCH", f"/api/v1/workspaces/{workspace_id}", {"name": "New"}),
        ("DELETE", f"/api/v1/workspaces/{workspace_id}", None),
        ("POST", "/api/v1/tags", {"name": "new"}),
        ("PATCH", f"/api/v1/tags/{tag_id}", {"name": "new"}),
        ("DELETE", f"/api/v1/tags/{tag_id}", None),
    ]
    for method, url, json in attempts:
        response = await client.request(method, url, json=json, headers=headers)
        assert response.status_code == 401, (method, url)
    # Nothing was changed by the refused calls.
    still = await client.get(f"/api/v1/captures/{cid}", headers=headers)
    assert still.json()["title"] == "Page title"


async def test_an_extension_only_reaches_its_own_users_data(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    alice, alice_ws = await _user_with_workspace(connection)
    bob, bob_ws = await _user_with_workspace(connection)
    alice_headers = _headers(alice, await _session(connection, alice))
    bob_headers = _headers(bob, await _session(connection, bob))
    capture = (
        await client.post("/api/v1/captures", json=_selection(alice_ws), headers=alice_headers)
    ).json()

    assert (await client.get("/api/v1/captures", headers=bob_headers)).json() == []
    other = await client.get(f"/api/v1/captures/{capture['id']}", headers=bob_headers)
    assert other.status_code == 404
    # Bob cannot capture into Alice's workspace.
    into_alice = await client.post(
        "/api/v1/captures", json=_selection(alice_ws), headers=bob_headers
    )
    assert into_alice.status_code == 404
    assert bob_ws != alice_ws


async def test_captures_record_the_extension_session_that_saved_them(
    client: AsyncClient, connection: AsyncConnection
) -> None:
    user_id, workspace_id = await _user_with_workspace(connection)
    session_id = await _session(connection, user_id)
    headers = _headers(user_id, session_id)
    payload = _selection(workspace_id)

    created = await client.post("/api/v1/captures", json=payload, headers=headers)
    retried = await client.post("/api/v1/captures", json=payload, headers=headers)
    assert (created.status_code, retried.status_code) == (201, 200)

    stored = await connection.scalar(
        text("SELECT extension_session_id FROM captures WHERE id = :id"),
        {"id": created.json()["id"]},
    )
    assert stored == session_id
    # Revoking the session keeps the capture (it belongs to the user, not the session).
    await connection.execute(
        text("UPDATE extension_sessions SET revoked_at = now() WHERE id = :id"), {"id": session_id}
    )
    assert (await client.get("/api/v1/captures", headers=headers)).status_code == 401
