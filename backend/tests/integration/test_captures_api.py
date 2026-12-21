"""Capture API against a migrated PostgreSQL test database.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Never point this at Supabase.

Like the workspace API tests, each request gets a fresh AsyncSession bound to one outer
transaction that is rolled back after the test. The concurrency test needs real commits and
uses its own engine.
"""

import asyncio
import os
from collections.abc import AsyncIterator, Callable
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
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
from knowledge_capture.schemas.workspace import WorkspaceCreateRequest
from knowledge_capture.services import captures, workspaces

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


async def _workspace(client: AsyncClient, name: str = "Inbox") -> str:
    response = await client.post("/api/v1/workspaces", json={"name": name})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _capture(client: AsyncClient, workspace_id: str, **fields: object) -> Json:
    body = {
        "workspace_id": workspace_id,
        "title": "Title",
        "content": "Body",
        "source_url": "https://example.com/a",
        **fields,
    }
    response = await client.post("/api/v1/captures", json=body)
    assert response.status_code == 201, response.text
    created: Json = response.json()
    return created


async def _row(connection: AsyncConnection, capture_id: object) -> dict[str, object]:
    result = await connection.execute(
        text("SELECT * FROM captures WHERE id = :id"), {"id": capture_id}
    )
    return dict(result.mappings().one())


async def _count(connection: AsyncConnection, user_id: UUID) -> int:
    count = await connection.scalar(
        text("SELECT count(*) FROM captures WHERE user_id = :id"), {"id": user_id}
    )
    return int(count or 0)


# Create


@pytest.mark.parametrize("capture_type", ["page", "selection"])
async def test_create_page_and_selection_captures(
    client: AsyncClient,
    connection: AsyncConnection,
    sign_in: SignIn,
    alice: UUID,
    capture_type: str,
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)

    capture = await _capture(
        client,
        workspace_id,
        capture_type=capture_type,
        content_format="markdown",
        source_url="HTTPS://Example.COM:8443/Path?q=1#section",
        source_title="Example",
    )

    assert capture["capture_type"] == capture_type
    assert capture["content_format"] == "markdown"
    assert capture["workspace_id"] == workspace_id
    assert capture["source_domain"] == "example.com"
    # Internal and ownership fields are not part of the response.
    assert {"user_id", "extension_session_id", "source_url_normalized", "deleted_at"}.isdisjoint(
        capture
    )
    row = await _row(connection, capture["id"])
    assert row["user_id"] == alice
    assert row["extension_session_id"] is None
    assert row["source_url_normalized"] == "https://example.com:8443/Path?q=1"


async def test_create_note_without_source_url(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)

    note = await _capture(client, workspace_id, capture_type="note", source_url=None)

    assert note["source_url"] is None
    assert note["source_domain"] is None


async def test_create_uses_client_captured_at_when_given(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)

    capture = await _capture(client, workspace_id, captured_at="2026-01-02T03:04:05Z")

    assert str(capture["captured_at"]).startswith("2026-01-02T03:04:05")


async def test_create_in_missing_workspace_is_404(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)

    response = await client.post(
        "/api/v1/captures",
        json={
            "workspace_id": str(uuid4()),
            "title": "T",
            "content": "C",
            "source_url": "https://example.com",
        },
    )

    assert response.status_code == 404
    assert await _count(connection, alice) == 0


async def test_create_in_another_users_workspace_is_404_and_saves_nothing(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs_workspace = await _workspace(client)
    sign_in(alice)

    response = await client.post(
        "/api/v1/captures",
        json={
            "workspace_id": bobs_workspace,
            "title": "T",
            "content": "C",
            "source_url": "https://example.com",
        },
    )

    assert response.status_code == 404
    assert await _count(connection, alice) == 0
    assert await _count(connection, bob) == 0


async def test_client_cannot_assign_another_user_or_an_extension_session(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    base = {
        "workspace_id": workspace_id,
        "title": "T",
        "content": "C",
        "source_url": "https://example.com",
    }

    for extra in ({"user_id": str(bob)}, {"extension_session_id": str(uuid4())}):
        response = await client.post("/api/v1/captures", json={**base, **extra})
        assert response.status_code == 422

    assert await _count(connection, alice) == 0
    assert await _count(connection, bob) == 0


# Idempotency


async def test_repeating_a_client_capture_id_returns_the_original(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    key = str(uuid4())
    first = await _capture(client, workspace_id, client_capture_id=key, title="First")

    retry = await client.post(
        "/api/v1/captures",
        json={
            "workspace_id": workspace_id,
            "client_capture_id": key,
            "title": "Retry",
            "content": "Other",
            "source_url": "https://example.com/b",
        },
    )

    assert retry.status_code == 200
    assert retry.json() == first
    assert await _count(connection, alice) == 1


async def test_client_capture_id_is_scoped_to_the_user(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    key = str(uuid4())
    sign_in(alice)
    alices = await _capture(client, await _workspace(client), client_capture_id=key)
    sign_in(bob)

    bobs = await _capture(client, await _workspace(client), client_capture_id=key)

    assert bobs["id"] != alices["id"]


async def test_requests_without_a_key_are_never_deduplicated(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)

    await _capture(client, workspace_id)
    await _capture(client, workspace_id)

    assert await _count(connection, alice) == 2


async def test_reusing_the_key_of_a_deleted_capture_is_409(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    key = str(uuid4())
    first = await _capture(client, workspace_id, client_capture_id=key)
    await client.delete(f"/api/v1/captures/{first['id']}")

    response = await client.post(
        "/api/v1/captures",
        json={
            "workspace_id": workspace_id,
            "client_capture_id": key,
            "title": "T",
            "content": "C",
            "source_url": "https://example.com",
        },
    )

    assert response.status_code == 409


@pytest.fixture
async def committed_workspace() -> AsyncIterator[tuple[AsyncEngine, UUID, UUID]]:
    """A user and workspace in committed transactions, for tests that need real concurrency."""
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set TEST_DATABASE_URL to run the PostgreSQL integration checks")

    engine = create_async_engine(database_url)
    user_id = uuid4()
    try:
        async with engine.begin() as conn:
            await conn.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": user_id})
        user = AuthenticatedUser(id=str(user_id), email=None)
        async with AsyncSession(engine, expire_on_commit=False) as session:
            workspace = await workspaces.create_workspace(
                session, user, WorkspaceCreateRequest(name="Inbox")
            )
        yield engine, user_id, workspace.id
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM auth.users WHERE id = :id"), {"id": user_id})
        await engine.dispose()


async def test_concurrent_duplicate_submissions_create_exactly_one_capture(
    committed_workspace: tuple[AsyncEngine, UUID, UUID],
) -> None:
    engine, user_id, workspace_id = committed_workspace
    user = AuthenticatedUser(id=str(user_id), email=None)
    request = CaptureCreateRequest(
        workspace_id=workspace_id,
        client_capture_id=uuid4(),
        title="T",
        content="C",
        source_url="https://example.com",
    )

    async def submit() -> tuple[UUID, bool]:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            capture, created = await captures.create_capture(session, user, request)
        return capture.id, created

    results = await asyncio.gather(*(submit() for _ in range(8)))

    assert len({capture_id for capture_id, _ in results}) == 1
    assert [created for _, created in results].count(True) == 1
    async with engine.connect() as conn:
        count = await conn.scalar(
            text("SELECT count(*) FROM captures WHERE user_id = :id"), {"id": user_id}
        )
    assert count == 1


# List and get


async def _set_created_at(connection: AsyncConnection, capture_id: object, day: int) -> None:
    # Rows created in one test share a transaction timestamp, so order needs explicit times.
    await connection.execute(
        text(
            "UPDATE captures SET created_at = make_timestamptz(2026, 1, :d, 0, 0, 0) WHERE id = :id"
        ),
        {"d": day, "id": capture_id},
    )


async def test_list_is_newest_first_and_paginated(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    ids = []
    for day in (1, 2, 3, 4, 5):
        capture = await _capture(client, workspace_id, title=f"Day {day}")
        await _set_created_at(connection, capture["id"], day)
        ids.append(capture["id"])
    newest_first = ids[::-1]

    everything = (await client.get("/api/v1/captures")).json()
    page_one = (await client.get("/api/v1/captures?limit=2&offset=0")).json()
    page_two = (await client.get("/api/v1/captures?limit=2&offset=2")).json()
    page_three = (await client.get("/api/v1/captures?limit=2&offset=4")).json()

    assert [c["id"] for c in everything] == newest_first
    assert [c["id"] for c in page_one + page_two + page_three] == newest_first
    assert [len(page_one), len(page_two), len(page_three)] == [2, 2, 1]


async def test_list_filters_by_workspace_and_type(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    inbox = await _workspace(client, "Inbox")
    other = await _workspace(client, "Other")
    page = await _capture(client, inbox)
    note = await _capture(client, inbox, capture_type="note", source_url=None)
    elsewhere = await _capture(client, other)

    in_inbox = (await client.get(f"/api/v1/captures?workspace_id={inbox}")).json()
    notes = (await client.get("/api/v1/captures?capture_type=note")).json()
    inbox_pages = (
        await client.get(f"/api/v1/captures?workspace_id={inbox}&capture_type=page")
    ).json()

    assert {c["id"] for c in in_inbox} == {page["id"], note["id"]}
    assert [c["id"] for c in notes] == [note["id"]]
    assert [c["id"] for c in inbox_pages] == [page["id"]]
    assert elsewhere["id"] not in {c["id"] for c in in_inbox}


async def test_favourite_flag_toggles_filters_the_list_and_keeps_updated_at(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    inbox = await _workspace(client)
    plain = await _capture(client, inbox, title="plain")
    starred = await _capture(client, inbox, title="starred")
    assert starred["is_favorite"] is False

    # The test runs in one transaction, where now() never advances; an old timestamp makes
    # "updated_at changed" observable.
    old = "2020-01-01T00:00:00Z"
    await connection.execute(
        text("UPDATE captures SET updated_at = :old WHERE id = :id"),
        {"old": old, "id": starred["id"]},
    )
    url = f"/api/v1/captures/{starred['id']}"
    response = await client.patch(url, json={"is_favorite": True})
    assert response.status_code == 200
    assert response.json()["is_favorite"] is True
    # Starring is not an edit.
    assert response.json()["updated_at"].startswith("2020-01-01T00:00:00")
    assert response.json()["title"] == "starred"

    favourites = (await client.get("/api/v1/captures?is_favorite=true")).json()
    assert [c["id"] for c in favourites] == [starred["id"]]
    assert favourites[0]["is_favorite"] is True
    others = (await client.get("/api/v1/captures?is_favorite=false")).json()
    assert [c["id"] for c in others] == [plain["id"]]
    assert len((await client.get("/api/v1/captures")).json()) == 2

    # A real edit still bumps updated_at and keeps the flag.
    edited = await client.patch(url, json={"title": "renamed"})
    assert edited.json()["is_favorite"] is True
    assert not edited.json()["updated_at"].startswith("2020-01-01")

    unstarred = await client.patch(url, json={"is_favorite": False})
    assert unstarred.json()["is_favorite"] is False
    assert (await client.get("/api/v1/captures?is_favorite=true")).json() == []

    # Another user cannot star it, and never sees it in their favourites.
    sign_in(bob)
    assert (await client.patch(url, json={"is_favorite": True})).status_code == 404
    assert (await client.get("/api/v1/captures?is_favorite=true")).json() == []


async def test_list_is_scoped_to_the_user(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs_workspace = await _workspace(client)
    await _capture(client, bobs_workspace)
    sign_in(alice)
    mine = await _capture(client, await _workspace(client))

    listed = (await client.get("/api/v1/captures")).json()
    filtered_by_bobs = await client.get(f"/api/v1/captures?workspace_id={bobs_workspace}")

    assert [c["id"] for c in listed] == [mine["id"]]
    # Filtering by someone else's workspace looks the same as a missing workspace.
    assert filtered_by_bobs.status_code == 404
    assert (await client.get(f"/api/v1/captures?workspace_id={uuid4()}")).status_code == 404


async def test_soft_deleted_captures_are_excluded_from_list(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    kept = await _capture(client, workspace_id)
    deleted = await _capture(client, workspace_id)
    await client.delete(f"/api/v1/captures/{deleted['id']}")

    listed = (await client.get("/api/v1/captures")).json()

    assert [c["id"] for c in listed] == [kept["id"]]


async def test_get_returns_own_capture(client: AsyncClient, sign_in: SignIn, alice: UUID) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))

    response = await client.get(f"/api/v1/captures/{capture['id']}")

    assert response.status_code == 200
    assert response.json() == capture


async def test_missing_foreign_and_deleted_captures_return_the_same_404(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs = await _capture(client, await _workspace(client))
    sign_in(alice)
    workspace_id = await _workspace(client)
    deleted = await _capture(client, workspace_id)
    await client.delete(f"/api/v1/captures/{deleted['id']}")

    responses = [
        await client.get(f"/api/v1/captures/{capture_id}")
        for capture_id in (uuid4(), bobs["id"], deleted["id"])
    ]

    assert {r.status_code for r in responses} == {404}
    assert len({r.text for r in responses}) == 1


# Favicon


async def test_favicon_is_stored_and_returned_and_is_optional(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)

    with_icon = await _capture(
        client, workspace_id, source_favicon_url="https://example.com/static/icon.png"
    )
    without_icon = await _capture(client, workspace_id)

    assert with_icon["source_favicon_url"] == "https://example.com/static/icon.png"
    assert without_icon["source_favicon_url"] is None
    listed = {c["id"]: c for c in (await client.get("/api/v1/captures")).json()}
    assert listed[with_icon["id"]]["source_favicon_url"] == "https://example.com/static/icon.png"
    assert (await _row(connection, without_icon["id"]))["source_favicon_url"] is None


async def test_unsafe_favicon_schemes_are_rejected_before_anything_is_stored(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    for url in ("javascript:alert(1)", "data:image/png;base64,AAAA", "file:///etc/passwd"):
        response = await client.post(
            "/api/v1/captures",
            json={
                "workspace_id": workspace_id,
                "title": "T",
                "content": "C",
                "source_url": "https://example.com/",
                "source_favicon_url": url,
            },
        )
        assert response.status_code == 422
    assert await _count(connection, alice) == 0


async def test_database_refuses_a_non_http_favicon_even_if_the_api_were_bypassed(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))
    with pytest.raises(IntegrityError):
        await connection.execute(
            text("update captures set source_favicon_url = 'javascript:alert(1)' where id = :id"),
            {"id": UUID(capture["id"])},
        )


async def test_changing_the_source_url_drops_the_old_favicon_unless_one_is_sent(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(
        client, await _workspace(client), source_favicon_url="https://example.com/favicon.ico"
    )
    url = f"/api/v1/captures/{capture['id']}"

    kept = await client.patch(url, json={"title": "Renamed"})
    assert kept.json()["source_favicon_url"] == "https://example.com/favicon.ico"

    moved = await client.patch(url, json={"source_url": "https://other.example.org/"})
    assert moved.json()["source_favicon_url"] is None

    replaced = await client.patch(
        url,
        json={
            "source_url": "https://third.example.net/",
            "source_favicon_url": "https://third.example.net/icon.svg",
        },
    )
    assert replaced.json()["source_favicon_url"] == "https://third.example.net/icon.svg"


async def test_captures_saved_before_the_column_existed_read_as_null(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))
    # What a pre-migration row looks like: the column was never written.
    await connection.execute(
        text("update captures set source_favicon_url = null where id = :id"),
        {"id": UUID(capture["id"])},
    )
    assert (await client.get(f"/api/v1/captures/{capture['id']}")).json()[
        "source_favicon_url"
    ] is None


# Update


async def test_partial_update_changes_only_sent_fields(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client), source_title="Keep me")

    response = await client.patch(f"/api/v1/captures/{capture['id']}", json={"content": "New body"})

    assert response.status_code == 200
    updated = response.json()
    assert updated["content"] == "New body"
    unchanged = {k: v for k, v in capture.items() if k not in {"content", "updated_at"}}
    assert {k: updated[k] for k in unchanged} == unchanged


async def test_update_source_url_recomputes_derived_columns_and_null_clears_title(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client), source_title="Old")

    response = await client.patch(
        f"/api/v1/captures/{capture['id']}",
        json={"source_url": "https://Docs.Example.org/x#frag", "source_title": None},
    )

    assert response.status_code == 200
    assert response.json()["source_domain"] == "docs.example.org"
    assert response.json()["source_title"] is None
    row = await _row(connection, capture["id"])
    assert row["source_url_normalized"] == "https://docs.example.org/x"


async def test_move_capture_to_another_owned_workspace(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    inbox = await _workspace(client, "Inbox")
    archive = await _workspace(client, "Archive")
    capture = await _capture(client, inbox)

    response = await client.patch(
        f"/api/v1/captures/{capture['id']}", json={"workspace_id": archive}
    )

    assert response.status_code == 200
    assert response.json()["workspace_id"] == archive


async def test_cannot_move_capture_into_another_users_workspace(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs_workspace = await _workspace(client)
    sign_in(alice)
    inbox = await _workspace(client)
    capture = await _capture(client, inbox)

    response = await client.patch(
        f"/api/v1/captures/{capture['id']}", json={"workspace_id": bobs_workspace}
    )

    assert response.status_code == 404
    assert (await _row(connection, capture["id"]))["workspace_id"] == UUID(inbox)
    # A nonexistent workspace is indistinguishable.
    missing = await client.patch(
        f"/api/v1/captures/{capture['id']}", json={"workspace_id": str(uuid4())}
    )
    assert missing.status_code == 404


async def test_cannot_update_another_users_capture(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs = await _capture(client, await _workspace(client))
    sign_in(alice)

    response = await client.patch(f"/api/v1/captures/{bobs['id']}", json={"title": "Hacked"})

    assert response.status_code == 404
    assert (await _row(connection, bobs["id"]))["title"] == "Title"


async def test_cannot_modify_ownership_fields(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))

    for body in (
        {"user_id": str(bob)},
        {"extension_session_id": str(uuid4())},
        {"deleted_at": "2026-01-01T00:00:00Z"},
        {"client_capture_id": str(uuid4())},
    ):
        response = await client.patch(f"/api/v1/captures/{capture['id']}", json=body)
        assert response.status_code == 422

    row = await _row(connection, capture["id"])
    assert row["user_id"] == alice
    assert row["extension_session_id"] is None
    assert row["deleted_at"] is None


async def test_cannot_update_a_soft_deleted_capture(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))
    await client.delete(f"/api/v1/captures/{capture['id']}")

    response = await client.patch(f"/api/v1/captures/{capture['id']}", json={"title": "Back"})

    assert response.status_code == 404
    assert (await _row(connection, capture["id"]))["title"] == "Title"


async def test_update_cannot_leave_a_page_without_a_source_url(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    page = await _capture(client, workspace_id)
    note = await _capture(client, workspace_id, capture_type="note", source_url=None)

    cleared = await client.patch(f"/api/v1/captures/{page['id']}", json={"source_url": None})
    retyped = await client.patch(f"/api/v1/captures/{note['id']}", json={"capture_type": "page"})
    fine = await client.patch(
        f"/api/v1/captures/{note['id']}",
        json={"capture_type": "page", "source_url": "https://example.com"},
    )

    assert (cleared.status_code, retyped.status_code, fine.status_code) == (422, 422, 200)
    # The rejected updates changed nothing.
    assert (await client.get(f"/api/v1/captures/{page['id']}")).json() == page


# Delete


async def test_delete_is_soft_and_keeps_the_row(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))

    response = await client.delete(f"/api/v1/captures/{capture['id']}")

    assert response.status_code == 204
    row = await _row(connection, capture["id"])
    assert row["deleted_at"] is not None
    assert row["content"] == "Body"
    assert (await client.get(f"/api/v1/captures/{capture['id']}")).status_code == 404
    assert (await client.get("/api/v1/captures")).json() == []


async def test_deleting_twice_is_404(client: AsyncClient, sign_in: SignIn, alice: UUID) -> None:
    sign_in(alice)
    capture = await _capture(client, await _workspace(client))
    await client.delete(f"/api/v1/captures/{capture['id']}")

    assert (await client.delete(f"/api/v1/captures/{capture['id']}")).status_code == 404


async def test_cannot_delete_another_users_capture(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs = await _capture(client, await _workspace(client))
    sign_in(alice)

    response = await client.delete(f"/api/v1/captures/{bobs['id']}")

    assert response.status_code == 404
    assert (await _row(connection, bobs["id"]))["deleted_at"] is None


async def test_workspace_whose_captures_were_all_deleted_can_be_deleted(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    workspace_id = await _workspace(client)
    capture = await _capture(client, workspace_id)
    await client.delete(f"/api/v1/captures/{capture['id']}")

    response = await client.delete(f"/api/v1/workspaces/{workspace_id}")

    assert response.status_code == 204
    assert (await client.get(f"/api/v1/workspaces/{workspace_id}")).status_code == 404


async def test_summary_counts_live_captures_per_workspace(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    await _capture(client, await _workspace(client))
    sign_in(alice)
    inbox = await _workspace(client, "Inbox")
    other = await _workspace(client, "Other")
    await _workspace(client, "Empty")
    await _capture(client, inbox)
    await _capture(client, inbox)
    gone = await _capture(client, other)
    await client.delete(f"/api/v1/captures/{gone['id']}")

    summary = (await client.get("/api/v1/captures/summary")).json()

    assert summary["total"] == 2
    assert summary["created_since"] == 0
    assert summary["by_workspace"] == [{"workspace_id": inbox, "count": 2}]


async def test_summary_counts_captures_since_a_moment(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    await _capture(client, await _workspace(client))

    past = (await client.get("/api/v1/captures/summary?since=2000-01-01T00:00:00Z")).json()
    future = (await client.get("/api/v1/captures/summary?since=2999-01-01T00:00:00Z")).json()

    assert (past["created_since"], future["created_since"]) == (1, 0)
    assert (await client.get("/api/v1/captures/summary?since=yesterday")).status_code == 422
