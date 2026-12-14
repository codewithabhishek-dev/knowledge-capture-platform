"""Workspace API against a migrated PostgreSQL test database.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Never point this at Supabase.

Each request gets a fresh AsyncSession (as get_db does in production) bound to one outer
transaction that is rolled back after the test, so the services' own `db.begin()` runs as
a savepoint and no rows survive the test.
"""

import asyncio
import os
from collections.abc import AsyncIterator, Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncConnection,
    AsyncEngine,
    AsyncSession,
    create_async_engine,
)

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app
from knowledge_capture.schemas.workspace import WorkspaceCreateRequest
from knowledge_capture.services import workspaces

# Endpoints shared with the extension use their own auth dependencies; override all of them.
USER_DEPENDENCIES = (get_current_user, read_access, write_access)

SignIn = Callable[[UUID], None]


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
            bind=connection,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        ) as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    finally:
        app.dependency_overrides.pop(get_db, None)
        for dependency in USER_DEPENDENCIES:
            app.dependency_overrides.pop(dependency, None)


@pytest.fixture
def sign_in() -> SignIn:
    def _sign_in(user_id: UUID) -> None:
        for dependency in USER_DEPENDENCIES:
            app.dependency_overrides[dependency] = lambda: AuthenticatedUser(
                id=str(user_id), email=None
            )

    return _sign_in


async def _auth_user(connection: AsyncConnection) -> UUID:
    """A Supabase Auth user with no `users` row yet, like a website-only sign-up."""
    user_id = uuid4()
    await connection.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
    return user_id


@pytest.fixture
async def alice(connection: AsyncConnection) -> UUID:
    return await _auth_user(connection)


@pytest.fixture
async def bob(connection: AsyncConnection) -> UUID:
    return await _auth_user(connection)


async def _create(client: AsyncClient, name: str, **fields: object) -> dict[str, object]:
    response = await client.post("/api/v1/workspaces", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    body: dict[str, object] = response.json()
    return body


# Create


async def test_create_assigns_workspace_to_signed_in_user_and_creates_user_row(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    workspace = await _create(client, "  Reading list  ", description="Articles")

    assert workspace["owner_user_id"] == str(alice)
    assert workspace["name"] == "Reading list"
    assert workspace["description"] == "Articles"
    # First workspace for this user, so it becomes the default.
    assert workspace["is_default"] is True
    owner = await connection.scalar(
        text("SELECT owner_user_id FROM workspaces WHERE id = :id"), {"id": workspace["id"]}
    )
    assert owner == alice
    users = await connection.scalar(
        text("SELECT count(*) FROM users WHERE id = :id"), {"id": alice}
    )
    assert users == 1


@pytest.mark.parametrize("duplicate", ["Inbox", "INBOX", "inbox", " inbox "])
async def test_create_rejects_duplicate_name_case_insensitively(
    client: AsyncClient, sign_in: SignIn, alice: UUID, duplicate: str
) -> None:
    sign_in(alice)
    await _create(client, "Inbox")

    response = await client.post("/api/v1/workspaces", json={"name": duplicate})

    assert response.status_code == 409
    assert response.json() == {"detail": "A workspace with this name already exists"}


async def test_failed_create_leaves_no_partial_rows(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    await _create(client, "Inbox")

    assert (await client.post("/api/v1/workspaces", json={"name": "inbox"})).status_code == 409

    count = await connection.scalar(
        text("SELECT count(*) FROM workspaces WHERE owner_user_id = :id"), {"id": alice}
    )
    assert count == 1


async def test_different_users_may_use_the_same_name(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    await _create(client, "Inbox")
    sign_in(bob)

    workspace = await _create(client, "inbox")

    assert workspace["owner_user_id"] == str(bob)


# Default workspace


async def test_only_the_first_workspace_becomes_default(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    first = await _create(client, "First")
    second = await _create(client, "Second")
    third = await _create(client, "Third")

    assert [first["is_default"], second["is_default"], third["is_default"]] == [True, False, False]
    # Creating more workspaces never moves the existing default.
    current_first = (await client.get(f"/api/v1/workspaces/{first['id']}")).json()
    assert current_first == first
    listed = (await client.get("/api/v1/workspaces")).json()
    assert [w["id"] for w in listed if w["is_default"]] == [first["id"]]


async def test_each_user_gets_their_own_default(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    alice_first = await _create(client, "Inbox")
    sign_in(bob)
    bob_first = await _create(client, "Inbox")
    bob_second = await _create(client, "Archive")

    assert alice_first["is_default"] is True
    assert bob_first["is_default"] is True
    assert bob_second["is_default"] is False
    sign_in(alice)
    assert (await client.get(f"/api/v1/workspaces/{alice_first['id']}")).json()["is_default"]


async def test_failed_duplicate_create_does_not_consume_the_default(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    await _create(client, "Inbox")
    assert (await client.post("/api/v1/workspaces", json={"name": "INBOX"})).status_code == 409
    sign_in(bob)

    assert (await _create(client, "Inbox"))["is_default"] is True


@pytest.mark.parametrize("is_default", [True, False])
async def test_update_cannot_change_is_default(
    client: AsyncClient, sign_in: SignIn, alice: UUID, is_default: bool
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    other = await _create(client, "Other")

    for workspace in (default, other):
        url = f"/api/v1/workspaces/{workspace['id']}"
        response = await client.patch(url, json={"is_default": is_default})
        assert response.status_code == 422
        assert (await client.get(url)).json()["is_default"] == workspace["is_default"]


async def test_create_cannot_set_is_default(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    await _create(client, "Default")

    response = await client.post("/api/v1/workspaces", json={"name": "Other", "is_default": True})

    assert response.status_code == 422
    defaults = await connection.scalar(
        text("SELECT count(*) FROM workspaces WHERE owner_user_id = :id AND is_default"),
        {"id": alice},
    )
    assert defaults == 1


async def test_user_without_default_gets_one_on_next_create(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    # Users whose workspaces predate the default rule have none; existing rows are never
    # promoted for them, and the next workspace they create becomes the default.
    sign_in(alice)
    first = await _create(client, "First")
    await connection.execute(
        text("UPDATE workspaces SET is_default = false WHERE owner_user_id = :id"), {"id": alice}
    )

    second = await _create(client, "Second")

    assert second["is_default"] is True
    assert (await client.get(f"/api/v1/workspaces/{first['id']}")).json()["is_default"] is False


@pytest.fixture
async def committed_user() -> AsyncIterator[tuple[AsyncEngine, UUID]]:
    """A user with a `users` row, using committed transactions on separate connections.

    Concurrency needs real commits: savepoints on one shared connection would serialize the
    requests. The `users` row is created up front because, for a brand-new user, the
    INSERT ... ON CONFLICT in ensure_user_row already serializes the first creates, which
    would hide the race. Deleting the auth user afterwards cascades to all of its rows.
    """
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set TEST_DATABASE_URL to run the PostgreSQL integration checks")

    engine = create_async_engine(database_url)
    user_id = uuid4()
    try:
        async with engine.begin() as conn:
            await conn.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
            await conn.execute(text("INSERT INTO users (id) VALUES (:id)"), {"id": user_id})
        yield engine, user_id
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM auth.users WHERE id = :id"), {"id": user_id})
        await engine.dispose()


async def _create_in_new_session(engine: AsyncEngine, user_id: UUID, name: str) -> bool:
    user = AuthenticatedUser(id=str(user_id), email=None)
    async with AsyncSession(engine, expire_on_commit=False) as session:
        created = await workspaces.create_workspace(
            session, user, WorkspaceCreateRequest(name=name)
        )
    return created.is_default


async def _stored_counts(engine: AsyncEngine, user_id: UUID) -> tuple[int, int]:
    async with engine.connect() as conn:
        total, defaults = (
            await conn.execute(
                text(
                    "SELECT count(*), count(*) FILTER (WHERE is_default) "
                    "FROM workspaces WHERE owner_user_id = :id"
                ),
                {"id": user_id},
            )
        ).one()
    return int(total), int(defaults)


async def test_create_waits_for_an_in_flight_create_and_is_not_default(
    committed_user: tuple[AsyncEngine, UUID],
) -> None:
    """Deterministic race: another transaction is mid-way through creating the default.

    Without the per-user lock, the create cannot see the other transaction's uncommitted
    default, inserts a second default, and fails on uq_workspaces_one_default once the
    other transaction commits. With the lock it waits, then sees the default.
    """
    engine, user_id = committed_user

    async with engine.connect() as in_flight:
        await in_flight.begin()
        await in_flight.execute(
            text("SELECT id FROM users WHERE id = :id FOR NO KEY UPDATE"), {"id": user_id}
        )
        await in_flight.execute(
            text(
                "INSERT INTO workspaces (owner_user_id, name, is_default) "
                "VALUES (:id, 'In flight', true)"
            ),
            {"id": user_id},
        )

        racing = asyncio.create_task(_create_in_new_session(engine, user_id, "Racing"))
        # Long enough for the racing create to reach the lock; it must still be waiting.
        await asyncio.sleep(0.5)
        assert not racing.done()

        await in_flight.commit()

    assert await racing is False
    assert await _stored_counts(engine, user_id) == (2, 1)


async def test_concurrent_creates_all_succeed_with_exactly_one_default(
    committed_user: tuple[AsyncEngine, UUID],
) -> None:
    engine, user_id = committed_user
    # 8 requests stay within the default pool (5 + 10 overflow) so none waits for a connection.
    request_count = 8

    results = await asyncio.gather(
        *(
            _create_in_new_session(engine, user_id, f"Concurrent {index}")
            for index in range(request_count)
        )
    )

    assert sorted(results) == [False] * (request_count - 1) + [True]
    assert await _stored_counts(engine, user_id) == (request_count, 1)


# Read


async def test_list_returns_only_the_signed_in_users_workspaces(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    alice_ids = {(await _create(client, name))["id"] for name in ("One", "Two")}
    sign_in(bob)
    await _create(client, "Bob only")

    sign_in(alice)
    response = await client.get("/api/v1/workspaces")

    assert response.status_code == 200
    assert {workspace["id"] for workspace in response.json()} == alice_ids


async def test_list_creates_a_default_workspace_for_a_new_user(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    first = await client.get("/api/v1/workspaces")
    second = await client.get("/api/v1/workspaces")

    assert first.status_code == 200
    assert [(w["name"], w["is_default"]) for w in first.json()] == [("Default", True)]
    # Repeating the request does not create another one.
    assert second.json() == first.json()


async def test_a_later_page_of_an_empty_list_creates_nothing(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    assert (await client.get("/api/v1/workspaces?offset=5")).json() == []


async def test_list_pages_are_disjoint_and_complete(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    created = {(await _create(client, f"Workspace {index}"))["id"] for index in range(3)}

    first = (await client.get("/api/v1/workspaces?limit=2")).json()
    second = (await client.get("/api/v1/workspaces?limit=2&offset=2")).json()

    assert len(first) == 2
    assert len(second) == 1
    assert {workspace["id"] for workspace in first + second} == created


async def test_get_returns_own_workspace(client: AsyncClient, sign_in: SignIn, alice: UUID) -> None:
    sign_in(alice)
    workspace = await _create(client, "Inbox")

    response = await client.get(f"/api/v1/workspaces/{workspace['id']}")

    assert response.status_code == 200
    assert response.json() == workspace


async def test_get_hides_other_users_and_missing_workspaces_behind_404(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "Private")
    sign_in(bob)

    other_user = await client.get(f"/api/v1/workspaces/{workspace['id']}")
    missing = await client.get(f"/api/v1/workspaces/{uuid4()}")

    assert other_user.status_code == missing.status_code == 404
    # Identical responses: an id that exists for someone else cannot be told apart.
    assert other_user.json() == missing.json() == {"detail": "Workspace not found"}


# Update


async def test_update_changes_only_provided_fields(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "Inbox", description="Original")
    url = f"/api/v1/workspaces/{workspace['id']}"

    renamed = (await client.patch(url, json={"name": "Renamed"})).json()
    assert renamed["name"] == "Renamed"
    assert renamed["description"] == "Original"

    described = (await client.patch(url, json={"description": "Updated"})).json()
    assert described["name"] == "Renamed"
    assert described["description"] == "Updated"

    cleared = (await client.patch(url, json={"description": None})).json()
    assert cleared["name"] == "Renamed"
    assert cleared["description"] is None

    unchanged = await client.patch(url, json={})
    assert unchanged.status_code == 200
    assert unchanged.json() == cleared
    assert cleared["owner_user_id"] == str(alice)


async def test_update_rejects_name_used_by_another_own_workspace(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    await _create(client, "Inbox")
    other = await _create(client, "Archive")

    response = await client.patch(f"/api/v1/workspaces/{other['id']}", json={"name": "INBOX"})

    assert response.status_code == 409
    current = (await client.get(f"/api/v1/workspaces/{other['id']}")).json()
    assert current["name"] == "Archive"


async def test_update_may_change_only_the_case_of_its_own_name(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "inbox")

    response = await client.patch(f"/api/v1/workspaces/{workspace['id']}", json={"name": "Inbox"})

    assert response.status_code == 200
    assert response.json()["name"] == "Inbox"


async def test_update_of_another_users_workspace_returns_404_and_changes_nothing(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "Private")
    sign_in(bob)

    response = await client.patch(f"/api/v1/workspaces/{workspace['id']}", json={"name": "Taken"})

    assert response.status_code == 404
    sign_in(alice)
    assert (await client.get(f"/api/v1/workspaces/{workspace['id']}")).json() == workspace


async def test_update_cannot_change_owner(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "Inbox")

    response = await client.patch(
        f"/api/v1/workspaces/{workspace['id']}", json={"owner_user_id": str(bob)}
    )

    assert response.status_code == 422
    current = (await client.get(f"/api/v1/workspaces/{workspace['id']}")).json()
    assert current["owner_user_id"] == str(alice)


# Delete


async def test_delete_removes_own_empty_workspace(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    # Create two workspaces so the "only workspace" delete guard is not triggered.
    await _create(client, "Inbox")
    workspace = await _create(client, "Archive")
    url = f"/api/v1/workspaces/{workspace['id']}"

    response = await client.delete(url)

    assert response.status_code == 204
    assert response.content == b""
    assert (await client.get(url)).status_code == 404
    assert (await client.delete(url)).status_code == 404


async def test_delete_of_another_users_workspace_returns_404_and_keeps_it(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    workspace = await _create(client, "Private")
    sign_in(bob)

    response = await client.delete(f"/api/v1/workspaces/{workspace['id']}")

    assert response.status_code == 404
    sign_in(alice)
    assert (await client.get(f"/api/v1/workspaces/{workspace['id']}")).status_code == 200


async def test_delete_of_missing_workspace_returns_404(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    response = await client.delete(f"/api/v1/workspaces/{uuid4()}")

    assert response.status_code == 404


async def test_delete_of_workspace_with_live_captures_is_blocked_and_keeps_captures(
    client: AsyncClient,
    connection: AsyncConnection,
    sign_in: SignIn,
    alice: UUID,
) -> None:
    soft_deleted = False
    sign_in(alice)
    workspace = await _create(client, "Inbox")
    await _create(client, "Spare")  # the only workspace cannot be deleted at all
    capture_id = uuid4()
    await connection.execute(
        text(
            "INSERT INTO captures (id, user_id, workspace_id, title, content, deleted_at) "
            "VALUES (:id, :user_id, :workspace_id, 'Title', 'Body', "
            "CASE WHEN :soft_deleted THEN now() END)"
        ),
        {
            "id": capture_id,
            "user_id": alice,
            "workspace_id": UUID(str(workspace["id"])),
            "soft_deleted": soft_deleted,
        },
    )

    response = await client.delete(f"/api/v1/workspaces/{workspace['id']}")

    assert response.status_code == 409
    assert response.json() == {"detail": "Workspace contains captures and cannot be deleted"}
    assert (await client.get(f"/api/v1/workspaces/{workspace['id']}")).status_code == 200
    remaining = await connection.scalar(
        text("SELECT count(*) FROM captures WHERE id = :id"), {"id": capture_id}
    )
    assert remaining == 1


# Delete: default promotion

BASE_TIME = datetime(2026, 1, 1, tzinfo=UTC)


async def _set_created_at(connection: AsyncConnection, workspace_id: object, hours: int) -> None:
    await connection.execute(
        text("UPDATE workspaces SET created_at = :created_at WHERE id = :id"),
        {"created_at": BASE_TIME + timedelta(hours=hours), "id": UUID(str(workspace_id))},
    )


async def _default_ids(client: AsyncClient) -> list[object]:
    listed = (await client.get("/api/v1/workspaces")).json()
    return [workspace["id"] for workspace in listed if workspace["is_default"]]


async def test_deleting_a_non_default_workspace_keeps_the_default(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    other = await _create(client, "Other")

    assert (await client.delete(f"/api/v1/workspaces/{other['id']}")).status_code == 204

    assert (await client.get(f"/api/v1/workspaces/{default['id']}")).json() == default


async def test_deleting_the_default_promotes_the_oldest_remaining_workspace(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    newer = await _create(client, "Newer")
    oldest = await _create(client, "Oldest")
    # Creation order differs from created_at order, so promotion must follow created_at.
    await _set_created_at(connection, default["id"], 0)
    await _set_created_at(connection, newer["id"], 2)
    await _set_created_at(connection, oldest["id"], 1)

    response = await client.delete(f"/api/v1/workspaces/{default['id']}")

    assert response.status_code == 204
    assert await _default_ids(client) == [oldest["id"]]
    promoted = (await client.get(f"/api/v1/workspaces/{oldest['id']}")).json()
    assert (promoted["name"], promoted["description"]) == (oldest["name"], oldest["description"])


async def test_promotion_breaks_created_at_ties_by_lowest_id(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    tied = [await _create(client, f"Tied {index}") for index in range(3)]
    await _set_created_at(connection, default["id"], 0)
    for workspace in tied:
        await _set_created_at(connection, workspace["id"], 1)

    await client.delete(f"/api/v1/workspaces/{default['id']}")

    # PostgreSQL orders uuid values the same way Python's UUID comparison does.
    expected = min(UUID(str(workspace["id"])) for workspace in tied)
    assert await _default_ids(client) == [str(expected)]


async def test_the_only_workspace_cannot_be_deleted_until_another_exists(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    only = await _create(client, "Only")

    blocked = await client.delete(f"/api/v1/workspaces/{only['id']}")

    assert blocked.status_code == 409
    assert blocked.json() == {"detail": "You cannot delete your only workspace"}
    assert (await client.get(f"/api/v1/workspaces/{only['id']}")).status_code == 200

    other = await _create(client, "Other")
    assert (await client.delete(f"/api/v1/workspaces/{only['id']}")).status_code == 204
    # The remaining workspace is promoted, and is now the one that cannot be deleted.
    assert await _default_ids(client) == [other["id"]]
    assert (await client.delete(f"/api/v1/workspaces/{other['id']}")).status_code == 409


async def test_blocked_default_delete_returns_409_and_promotes_nothing(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    other = await _create(client, "Other")
    await connection.execute(
        text(
            "INSERT INTO captures (id, user_id, workspace_id, title, content) "
            "VALUES (:id, :user_id, :workspace_id, 'Title', 'Body')"
        ),
        {"id": uuid4(), "user_id": alice, "workspace_id": UUID(str(default["id"]))},
    )

    response = await client.delete(f"/api/v1/workspaces/{default['id']}")

    assert response.status_code == 409
    assert response.json() == {"detail": "Workspace contains captures and cannot be deleted"}
    assert await _default_ids(client) == [default["id"]]
    assert (await client.get(f"/api/v1/workspaces/{other['id']}")).json() == other


async def test_other_users_default_cannot_be_deleted_or_promoted(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    default = await _create(client, "Default")
    other = await _create(client, "Other")
    sign_in(bob)
    await _create(client, "Bob default")

    response = await client.delete(f"/api/v1/workspaces/{default['id']}")

    assert response.status_code == 404
    sign_in(alice)
    assert await _default_ids(client) == [default["id"]]
    assert (await client.get(f"/api/v1/workspaces/{other['id']}")).json() == other


async def _delete_in_new_session(engine: AsyncEngine, user_id: UUID, workspace_id: UUID) -> int:
    user = AuthenticatedUser(id=str(user_id), email=None)
    async with AsyncSession(engine, expire_on_commit=False) as session:
        try:
            await workspaces.delete_workspace(session, user, workspace_id)
        except HTTPException as exc:
            return exc.status_code
    return 204


async def _workspace_id(engine: AsyncEngine, user_id: UUID, name: str) -> UUID:
    async with engine.connect() as conn:
        workspace_id = await conn.scalar(
            text("SELECT id FROM workspaces WHERE owner_user_id = :id AND name = :name"),
            {"id": user_id, "name": name},
        )
    assert isinstance(workspace_id, UUID)
    return workspace_id


async def test_default_delete_waits_for_an_in_flight_create_and_promotes_it(
    committed_user: tuple[AsyncEngine, UUID],
) -> None:
    """Deterministic race: a create is mid-transaction while the default is deleted.

    Without the user lock, the delete cannot see the uncommitted workspace, finds nothing
    to promote, and the user ends up with a workspace but no default.
    """
    engine, user_id = committed_user
    await _create_in_new_session(engine, user_id, "Default")
    default_id = await _workspace_id(engine, user_id, "Default")

    async with engine.connect() as in_flight:
        await in_flight.begin()
        await in_flight.execute(
            text("SELECT id FROM users WHERE id = :id FOR NO KEY UPDATE"), {"id": user_id}
        )
        await in_flight.execute(
            text("INSERT INTO workspaces (owner_user_id, name) VALUES (:id, 'In flight')"),
            {"id": user_id},
        )

        deleting = asyncio.create_task(_delete_in_new_session(engine, user_id, default_id))
        # Long enough for the delete to reach the lock; it must still be waiting.
        await asyncio.sleep(0.5)
        assert not deleting.done()

        await in_flight.commit()

    assert await deleting == 204
    assert await _stored_counts(engine, user_id) == (1, 1)
    async with engine.connect() as conn:
        promoted = await conn.scalar(
            text("SELECT name FROM workspaces WHERE owner_user_id = :id AND is_default"),
            {"id": user_id},
        )
    assert promoted == "In flight"


async def test_concurrent_deletes_of_the_default_delete_once_and_promote_once(
    committed_user: tuple[AsyncEngine, UUID],
) -> None:
    engine, user_id = committed_user
    for name in ("Default", "Second", "Third"):
        await _create_in_new_session(engine, user_id, name)
    default_id = await _workspace_id(engine, user_id, "Default")

    statuses = await asyncio.gather(
        *(_delete_in_new_session(engine, user_id, default_id) for _ in range(4))
    )

    assert sorted(statuses) == [204, 404, 404, 404]
    assert await _stored_counts(engine, user_id) == (2, 1)


async def test_concurrent_creates_and_deletes_keep_exactly_one_default(
    committed_user: tuple[AsyncEngine, UUID],
) -> None:
    engine, user_id = committed_user
    for name in ("Default", "Old 1", "Old 2", "Old 3"):
        await _create_in_new_session(engine, user_id, name)
    to_delete = [await _workspace_id(engine, user_id, name) for name in ("Default", "Old 1")]

    results = await asyncio.gather(
        *(_delete_in_new_session(engine, user_id, workspace_id) for workspace_id in to_delete),
        *(_create_in_new_session(engine, user_id, f"New {index}") for index in range(4)),
    )

    assert results[:2] == [204, 204]
    assert await _stored_counts(engine, user_id) == (6, 1)


async def test_delete_purges_soft_deleted_captures_but_not_live_ones_elsewhere(
    client: AsyncClient,
    connection: AsyncConnection,
    sign_in: SignIn,
    alice: UUID,
) -> None:
    sign_in(alice)
    doomed = await _create(client, "Doomed")
    other = await _create(client, "Other")
    gone, kept = uuid4(), uuid4()
    for capture_id, workspace_id, deleted in (
        (gone, doomed["id"], True),
        (kept, other["id"], False),
    ):
        await connection.execute(
            text(
                "INSERT INTO captures (id, user_id, workspace_id, title, content, deleted_at) "
                "VALUES (:id, :u, :w, 'T', 'B', CASE WHEN :d THEN now() END)"
            ),
            {"id": capture_id, "u": alice, "w": UUID(str(workspace_id)), "d": deleted},
        )

    response = await client.delete(f"/api/v1/workspaces/{doomed['id']}")

    assert response.status_code == 204
    left = await connection.scalar(
        text("SELECT count(*) FROM captures WHERE id = ANY(:ids)"), {"ids": [gone, kept]}
    )
    assert left == 1  # only the other workspace's live capture remains
