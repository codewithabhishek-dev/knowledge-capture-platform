"""Tag and capture-tag API against a migrated PostgreSQL test database.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Never point this at Supabase.

Same harness as the capture API tests: each request gets a fresh AsyncSession bound to one
outer transaction that is rolled back after the test. Concurrency tests need real commits and
use their own engine.
"""

import asyncio
import os
from collections.abc import AsyncIterator, Callable
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, text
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
from knowledge_capture.schemas.capture import CaptureCreateRequest
from knowledge_capture.schemas.tag import TagCreateRequest
from knowledge_capture.schemas.workspace import WorkspaceCreateRequest
from knowledge_capture.services import capture_tags, captures, tags, workspaces

# Endpoints shared with the extension use their own auth dependencies; override all of them.
USER_DEPENDENCIES = (get_current_user, read_access, write_access)

SignIn = Callable[[UUID], None]
Json = dict[str, object]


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
    user_id = uuid4()
    await connection.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
    return user_id


@pytest.fixture
async def alice(connection: AsyncConnection) -> UUID:
    return await _auth_user(connection)


@pytest.fixture
async def bob(connection: AsyncConnection) -> UUID:
    return await _auth_user(connection)


async def _tag(client: AsyncClient, name: str) -> str:
    response = await client.post("/api/v1/tags", json={"name": name})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _capture(client: AsyncClient) -> str:
    workspace = await client.post("/api/v1/workspaces", json={"name": "Inbox"})
    assert workspace.status_code in (201, 409), workspace.text
    if workspace.status_code == 409:
        workspace_id = (await client.get("/api/v1/workspaces")).json()[0]["id"]
    else:
        workspace_id = workspace.json()["id"]
    response = await client.post(
        "/api/v1/captures",
        json={"workspace_id": workspace_id, "title": "T", "content": "C", "capture_type": "note"},
    )
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _put(client: AsyncClient, capture_id: str, tag_ids: list[str]) -> Json | list[Json]:
    response = await client.put(f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": tag_ids})
    assert response.status_code == 200, response.text
    body: Json | list[Json] = response.json()
    return body


async def _names(client: AsyncClient, capture_id: str) -> list[str]:
    response = await client.get(f"/api/v1/captures/{capture_id}/tags")
    assert response.status_code == 200, response.text
    return [str(tag["name"]) for tag in response.json()]


async def _link_count(connection: AsyncConnection, capture_id: str) -> int:
    count = await connection.scalar(
        text("SELECT count(*) FROM capture_tags WHERE capture_id = :id"), {"id": UUID(capture_id)}
    )
    return int(count or 0)


# Tag CRUD


async def test_create_trims_name_and_sets_owner_from_auth(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    response = await client.post("/api/v1/tags", json={"name": "  Reading  "})

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Reading"
    assert set(body) == {"id", "name", "is_favorite", "created_at"}
    owner = await connection.scalar(
        text("SELECT user_id FROM tags WHERE id = :id"), {"id": UUID(body["id"])}
    )
    assert owner == alice


@pytest.mark.parametrize("name", ["", "   ", "x" * 101])
async def test_create_rejects_empty_and_too_long_names(
    client: AsyncClient, sign_in: SignIn, alice: UUID, name: str
) -> None:
    sign_in(alice)

    assert (await client.post("/api/v1/tags", json={"name": name})).status_code == 422


async def test_create_cannot_assign_another_users_id(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)

    response = await client.post("/api/v1/tags", json={"name": "x", "user_id": str(bob)})

    assert response.status_code == 422


@pytest.mark.parametrize("duplicate", ["Reading", "reading", "  READING "])
async def test_duplicate_names_are_409_ignoring_case_and_whitespace(
    client: AsyncClient, sign_in: SignIn, alice: UUID, duplicate: str
) -> None:
    sign_in(alice)
    await _tag(client, "Reading")

    response = await client.post("/api/v1/tags", json={"name": duplicate})

    assert response.status_code == 409
    assert len((await client.get("/api/v1/tags")).json()) == 1


async def test_two_users_can_use_the_same_name(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    await _tag(client, "Reading")
    sign_in(bob)

    assert (await client.post("/api/v1/tags", json={"name": "reading"})).status_code == 201


async def test_list_is_scoped_ordered_and_paginated(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    await _tag(client, "bobs")
    sign_in(alice)
    for name in ["banana", "Cherry", "apple"]:
        await _tag(client, name)

    everything = (await client.get("/api/v1/tags")).json()
    page = (await client.get("/api/v1/tags?limit=1&offset=1")).json()

    assert [t["name"] for t in everything] == ["apple", "banana", "Cherry"]
    assert [t["name"] for t in page] == ["banana"]


async def test_pagination_pages_cover_everything_once_and_bounds_are_accepted(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    for name in ["d", "b", "e", "a", "c"]:
        await _tag(client, name)

    pages = [(await client.get(f"/api/v1/tags?limit=2&offset={o}")).json() for o in (0, 2, 4)]

    assert [[t["name"] for t in page] for page in pages] == [["a", "b"], ["c", "d"], ["e"]]
    assert (await client.get("/api/v1/tags?offset=5")).json() == []
    assert len((await client.get("/api/v1/tags?limit=100")).json()) == 5


@pytest.mark.parametrize("name", ["a\x00b", "line\nbreak"])
async def test_control_characters_in_names_are_422_not_a_server_error(
    client: AsyncClient, sign_in: SignIn, alice: UUID, name: str
) -> None:
    sign_in(alice)
    tag_id = await _tag(client, "ok")

    assert (await client.post("/api/v1/tags", json={"name": name})).status_code == 422
    assert (await client.patch(f"/api/v1/tags/{tag_id}", json={"name": name})).status_code == 422


async def test_get_update_and_rename_to_other_case(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    tag_id = await _tag(client, "reading")

    assert (await client.get(f"/api/v1/tags/{tag_id}")).json()["name"] == "reading"
    # Changing only the case of the tag's own name is not a duplicate of itself.
    renamed = await client.patch(f"/api/v1/tags/{tag_id}", json={"name": " Reading "})
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Reading"
    # An empty patch is a no-op.
    assert (await client.patch(f"/api/v1/tags/{tag_id}", json={})).json()["name"] == "Reading"


async def test_rename_to_an_existing_name_is_409_and_changes_nothing(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    await _tag(client, "one")
    other = await _tag(client, "two")

    response = await client.patch(f"/api/v1/tags/{other}", json={"name": "ONE"})

    assert response.status_code == 409
    assert (await client.get(f"/api/v1/tags/{other}")).json()["name"] == "two"


async def test_favourite_flag_defaults_to_false_and_can_be_toggled_without_renaming(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    tag_id = await _tag(client, "starred")
    assert (await client.get(f"/api/v1/tags/{tag_id}")).json()["is_favorite"] is False

    starred = await client.patch(f"/api/v1/tags/{tag_id}", json={"is_favorite": True})
    assert starred.status_code == 200
    assert starred.json()["is_favorite"] is True
    assert starred.json()["name"] == "starred"
    listed = (await client.get("/api/v1/tags")).json()
    assert [(t["name"], t["is_favorite"]) for t in listed] == [("starred", True)]

    # A rename keeps the flag, and un-starring keeps the name.
    renamed = await client.patch(f"/api/v1/tags/{tag_id}", json={"name": "kept"})
    assert renamed.json()["is_favorite"] is True
    unstarred = await client.patch(f"/api/v1/tags/{tag_id}", json={"is_favorite": False})
    assert (unstarred.json()["name"], unstarred.json()["is_favorite"]) == ("kept", False)

    # Another user cannot star it, and gets the same 404 as for a missing tag.
    sign_in(bob)
    assert (
        await client.patch(f"/api/v1/tags/{tag_id}", json={"is_favorite": True})
    ).status_code == 404


@pytest.mark.parametrize("body", [{"name": None}, {"name": ""}, {"user_id": str(uuid4())}])
async def test_update_rejects_null_empty_and_ownership_fields(
    client: AsyncClient, sign_in: SignIn, alice: UUID, body: Json
) -> None:
    sign_in(alice)
    tag_id = await _tag(client, "x")

    assert (await client.patch(f"/api/v1/tags/{tag_id}", json=body)).status_code == 422


async def test_another_users_tag_is_indistinguishable_from_a_missing_one(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    tag_id = await _tag(client, "private")
    sign_in(bob)
    url = f"/api/v1/tags/{tag_id}"
    missing = f"/api/v1/tags/{uuid4()}"

    for method, body in [("GET", None), ("PATCH", {"name": "stolen"}), ("DELETE", None)]:
        foreign = await client.request(method, url, json=body)
        absent = await client.request(method, missing, json=body)
        assert foreign.status_code == absent.status_code == 404
        assert foreign.json() == absent.json()
    # Nothing changed for the owner.
    sign_in(alice)
    assert (await client.get(url)).json()["name"] == "private"


async def test_delete_tag_removes_links_but_not_captures(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    doomed = await _tag(client, "doomed")
    kept = await _tag(client, "kept")
    await _put(client, capture_id, [doomed, kept])

    response = await client.delete(f"/api/v1/tags/{doomed}")

    assert response.status_code == 204
    assert (await client.get(f"/api/v1/tags/{doomed}")).status_code == 404
    assert await _names(client, capture_id) == ["kept"]
    assert await _link_count(connection, capture_id) == 1
    assert (await client.get(f"/api/v1/captures/{capture_id}")).status_code == 200
    # Deleting again is a 404, like deleting a capture twice.
    assert (await client.delete(f"/api/v1/tags/{doomed}")).status_code == 404


# Capture tags


async def test_attach_one_then_many_and_retrieve(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    a, b, c = [await _tag(client, name) for name in ["b-tag", "a-tag", "c-tag"]]

    one = await _put(client, capture_id, [a])
    assert isinstance(one, list)
    assert [t["name"] for t in one] == ["b-tag"]
    await _put(client, capture_id, [a, b, c])

    assert await _names(client, capture_id) == ["a-tag", "b-tag", "c-tag"]


async def test_put_replaces_the_whole_set_and_is_idempotent(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    a, b, c = [await _tag(client, name) for name in "abc"]
    await _put(client, capture_id, [a, b])

    first = await _put(client, capture_id, [b, c])
    again = await _put(client, capture_id, [c, b])

    assert first == again
    assert await _names(client, capture_id) == ["b", "c"]
    assert await _link_count(connection, capture_id) == 2
    # An empty list clears the set but deletes neither the capture nor the tags.
    assert await _put(client, capture_id, []) == []
    assert len((await client.get("/api/v1/tags")).json()) == 3


async def test_duplicate_ids_in_one_request_create_one_link(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    a = await _tag(client, "a")

    await _put(client, capture_id, [a, a, a])

    assert await _link_count(connection, capture_id) == 1


async def test_links_store_the_capture_owners_user_id(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    await _put(client, capture_id, [await _tag(client, "a")])

    owner = await connection.scalar(
        text("SELECT user_id FROM capture_tags WHERE capture_id = :id"), {"id": UUID(capture_id)}
    )

    assert owner == alice


async def test_another_users_capture_is_404_for_every_operation(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    tag_id = await _tag(client, "mine")
    await _put(client, capture_id, [tag_id])
    sign_in(bob)
    bobs_tag = await _tag(client, "bobs")
    url = f"/api/v1/captures/{capture_id}/tags"

    assert (await client.get(url)).status_code == 404
    assert (await client.put(url, json={"tag_ids": [bobs_tag]})).status_code == 404
    assert (await client.delete(f"{url}/{tag_id}")).status_code == 404
    sign_in(alice)
    assert await _names(client, capture_id) == ["mine"]


async def test_another_users_tag_is_404_and_nothing_changes(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs_tag = await _tag(client, "bobs")
    sign_in(alice)
    capture_id = await _capture(client)
    mine = await _tag(client, "mine")
    await _put(client, capture_id, [mine])

    foreign = await client.put(f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": [bobs_tag]})
    missing = await client.put(
        f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": [str(uuid4())]}
    )
    mixed = await client.put(
        f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": [mine, bobs_tag]}
    )

    assert foreign.status_code == missing.status_code == mixed.status_code == 404
    assert foreign.json() == missing.json() == mixed.json()
    assert await _names(client, capture_id) == ["mine"]


async def test_foreign_tag_is_rejected_by_the_service_before_any_link_is_written(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    """The 404 comes from the explicit ownership check, not from a foreign-key violation.

    If the service skipped its check, the write would be attempted and the composite foreign
    key would be the thing rejecting it; this asserts no write to capture_tags is even sent.
    """
    sign_in(bob)
    bobs_tag = await _tag(client, "bobs")
    sign_in(alice)
    capture_id = await _capture(client)
    mine = await _tag(client, "mine")
    await _put(client, capture_id, [mine])

    statements: list[str] = []

    def record(conn: object, cursor: object, statement: str, *args: object) -> None:
        statements.append(statement.lstrip().upper())

    event.listen(connection.sync_engine, "before_cursor_execute", record)
    try:
        response = await client.put(
            f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": [mine, bobs_tag]}
        )
    finally:
        event.remove(connection.sync_engine, "before_cursor_execute", record)

    assert response.status_code == 404
    assert statements, "the request should have issued queries"
    writes = [
        s
        for s in statements
        if s.startswith(("INSERT INTO CAPTURE_TAGS", "DELETE FROM CAPTURE_TAGS"))
    ]
    assert writes == []


async def test_remove_one_link_keeps_capture_and_tag_and_repeat_is_404(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    a = await _tag(client, "a")
    b = await _tag(client, "b")
    await _put(client, capture_id, [a, b])

    response = await client.delete(f"/api/v1/captures/{capture_id}/tags/{a}")

    assert response.status_code == 204
    assert await _names(client, capture_id) == ["b"]
    assert (await client.get(f"/api/v1/tags/{a}")).status_code == 200
    assert (await client.get(f"/api/v1/captures/{capture_id}")).status_code == 200
    assert (await client.delete(f"/api/v1/captures/{capture_id}/tags/{a}")).status_code == 404
    # A tag that exists but was never attached gives the same answer as a missing one.
    other = await _tag(client, "other")
    assert (await client.delete(f"/api/v1/captures/{capture_id}/tags/{other}")).status_code == 404


async def test_soft_deleted_capture_cannot_be_read_or_modified(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture_id = await _capture(client)
    a = await _tag(client, "a")
    await _put(client, capture_id, [a])
    assert (await client.delete(f"/api/v1/captures/{capture_id}")).status_code == 204
    url = f"/api/v1/captures/{capture_id}/tags"

    assert (await client.get(url)).status_code == 404
    assert (await client.put(url, json={"tag_ids": []})).status_code == 404
    assert (await client.delete(f"{url}/{a}")).status_code == 404
    # The link row is untouched by the rejected requests.
    assert await _link_count(connection, capture_id) == 1


async def test_database_composite_keys_reject_a_cross_owner_link(
    connection: AsyncConnection, alice: UUID, bob: UUID
) -> None:
    """The final guard: even a buggy query cannot link another user's tag."""
    from sqlalchemy.exc import IntegrityError

    workspace, capture, tag = uuid4(), uuid4(), uuid4()
    for user in (alice, bob):
        await connection.execute(text("INSERT INTO users (id) VALUES (:id)"), {"id": user})
    await connection.execute(
        text("INSERT INTO workspaces (id, owner_user_id, name) VALUES (:w, :u, 'w')"),
        {"w": workspace, "u": alice},
    )
    await connection.execute(
        text(
            "INSERT INTO captures (id, user_id, workspace_id, title, content) "
            "VALUES (:c, :u, :w, 't', 'c')"
        ),
        {"c": capture, "u": alice, "w": workspace},
    )
    await connection.execute(
        text("INSERT INTO tags (id, user_id, name) VALUES (:t, :u, 'bobs')"),
        {"t": tag, "u": bob},
    )

    for owner in (alice, bob):
        savepoint = await connection.begin_nested()
        with pytest.raises(IntegrityError):
            await connection.execute(
                text("INSERT INTO capture_tags (capture_id, tag_id, user_id) VALUES (:c, :t, :u)"),
                {"c": capture, "t": tag, "u": owner},
            )
        await savepoint.rollback()


# Real commits and concurrent transactions


@pytest.fixture
async def committed_user() -> AsyncIterator[tuple[AsyncEngine, AuthenticatedUser]]:
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set TEST_DATABASE_URL to run the PostgreSQL integration checks")

    engine = create_async_engine(database_url)
    user_id = uuid4()
    try:
        async with engine.begin() as conn:
            await conn.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
        yield engine, AuthenticatedUser(id=str(user_id), email=None)
    finally:
        # Cascades to every row the test created.
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM auth.users WHERE id = :id"), {"id": user_id})
        await engine.dispose()


async def test_concurrent_creates_of_the_same_name_yield_one_tag_and_conflicts(
    committed_user: tuple[AsyncEngine, AuthenticatedUser],
) -> None:
    engine, user = committed_user

    async def create(name: str) -> object:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            try:
                return await tags.create_tag(session, user, TagCreateRequest(name=name))
            except HTTPException as exc:
                return exc

    results = await asyncio.gather(*(create(n) for n in ["Dup", "dup", "DUP", "dUp", "Dup"]))

    created = [r for r in results if not isinstance(r, HTTPException)]
    conflicts = [r for r in results if isinstance(r, HTTPException)]
    assert len(created) == 1
    assert [c.status_code for c in conflicts] == [409] * 4


async def test_concurrent_replaces_and_tag_deletes_leave_consistent_links(
    committed_user: tuple[AsyncEngine, AuthenticatedUser],
) -> None:
    """Invariants only (not every interleaving): over repeated rounds of overlapping replaces
    and tag deletes there is never a deadlock, foreign-key or duplicate-row error (those would
    propagate out of gather and fail the test), and the final links are exactly one of the
    requested sets minus the tags that were deleted."""
    engine, user = committed_user
    async with AsyncSession(engine, expire_on_commit=False) as session:
        workspace = await workspaces.create_workspace(
            session, user, WorkspaceCreateRequest(name="Inbox")
        )
    async with AsyncSession(engine, expire_on_commit=False) as session:
        capture, _ = await captures.create_capture(
            session,
            user,
            CaptureCreateRequest(
                workspace_id=workspace.id, title="T", content="C", capture_type="note"
            ),
        )

    async def replace(ids: list[UUID]) -> HTTPException | None:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            try:
                await capture_tags.replace_capture_tags(session, user, capture.id, ids)
            except HTTPException as exc:
                return exc
        return None

    async def delete(tag_id: UUID) -> None:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            await tags.delete_tag(session, user, tag_id)

    for round_number in range(8):
        tag_ids: list[UUID] = []
        for name in ["a", "b", "c", "d"]:
            async with AsyncSession(engine, expire_on_commit=False) as session:
                created = await tags.create_tag(
                    session, user, TagCreateRequest(name=f"{name}{round_number}")
                )
                tag_ids.append(created.id)
        requests = [tag_ids[:2], tag_ids[1:3], tag_ids, tag_ids[:2]]

        results = await asyncio.gather(
            *(replace(ids) for ids in requests), delete(tag_ids[3]), delete(tag_ids[1])
        )

        # A replace may only fail cleanly (404: a tag it wanted vanished first).
        assert all(r is None or r.status_code == 404 for r in results[:4])
        async with engine.connect() as conn:
            rows = (
                (
                    await conn.execute(
                        text("SELECT tag_id FROM capture_tags WHERE capture_id = :c"),
                        {"c": capture.id},
                    )
                )
                .scalars()
                .all()
            )
            existing = set(
                (
                    await conn.execute(
                        text("SELECT id FROM tags WHERE user_id = :u"), {"u": UUID(user.id)}
                    )
                )
                .scalars()
                .all()
            )
        assert len(rows) == len(set(rows))
        assert set(rows) <= existing, "links to deleted tags must be gone"
        # The last replace to commit wins; its set minus the deleted tags is what remains.
        deleted = {tag_ids[3], tag_ids[1]}
        assert set(rows) in [set(r) - deleted for r in requests] + [set()]
        # Start the next round from an empty capture.
        await replace([])
