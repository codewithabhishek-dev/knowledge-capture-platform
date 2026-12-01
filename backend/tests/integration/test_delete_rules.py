"""Delete rules and CHECK constraints against a migrated PostgreSQL test database.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Every test runs in a transaction that is rolled back,
so no rows are left behind. Never point this at Supabase.
"""

import os
import secrets
from collections.abc import AsyncIterator
from uuid import UUID, uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine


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


async def _insert_user_graph(conn: AsyncConnection) -> dict[str, UUID]:
    """Create a user with one row in every table that hangs off it."""
    ids = {
        "user": uuid4(),
        "workspace": uuid4(),
        "session": uuid4(),
        "refresh_token": uuid4(),
        "authorization_code": uuid4(),
        "capture": uuid4(),
        "tag": uuid4(),
    }
    statements = [
        ("INSERT INTO auth.users (id) VALUES (:user)", {}),
        ("INSERT INTO users (id) VALUES (:user)", {}),
        (
            "INSERT INTO workspaces (id, owner_user_id, name) VALUES (:workspace, :user, 'Inbox')",
            {},
        ),
        (
            "INSERT INTO extension_sessions (id, user_id, client_id, scope, expires_at) "
            "VALUES (:session, :user, 'client', 'capture:write', now() + interval '1 day')",
            {},
        ),
        (
            "INSERT INTO extension_refresh_tokens (id, session_id, token_hash, expires_at) "
            "VALUES (:refresh_token, :session, :token_hash, now() + interval '1 day')",
            # token_hash and code_hash are globally unique: never reuse fixed values.
            {"token_hash": secrets.token_hex(32)},
        ),
        (
            "INSERT INTO extension_authorization_codes "
            "(id, user_id, code_hash, client_id, redirect_uri, code_challenge, expires_at) "
            "VALUES (:authorization_code, :user, :code_hash, 'client', 'https://x/', "
            ":challenge, now() + interval '2 minutes')",
            {"code_hash": secrets.token_hex(32), "challenge": secrets.token_urlsafe(32)},
        ),
        (
            "INSERT INTO captures (id, user_id, workspace_id, extension_session_id, title, content) "
            "VALUES (:capture, :user, :workspace, :session, 'Title', 'Body')",
            {},
        ),
        ("INSERT INTO tags (id, user_id, name) VALUES (:tag, :user, 'reading')", {}),
        (
            "INSERT INTO capture_tags (capture_id, tag_id, user_id) VALUES (:capture, :tag, :user)",
            {},
        ),
    ]
    for statement, extra in statements:
        await conn.execute(text(statement), {**ids, **extra})
    return ids


async def _count(conn: AsyncConnection, table: str, column: str, value: UUID) -> int:
    # Table and column names come only from the literals in these tests.
    result = await conn.execute(
        text(f"SELECT count(*) FROM {table} WHERE {column} = :value"), {"value": value}
    )
    return int(result.scalar_one())


async def test_auth_user_delete_removes_every_owned_row(connection: AsyncConnection) -> None:
    ids = await _insert_user_graph(connection)

    await connection.execute(text("DELETE FROM auth.users WHERE id = :id"), {"id": ids["user"]})

    for table, column, key in [
        ("users", "id", "user"),
        ("workspaces", "owner_user_id", "user"),
        ("captures", "user_id", "user"),
        ("tags", "user_id", "user"),
        ("capture_tags", "user_id", "user"),
        ("extension_sessions", "user_id", "user"),
        ("extension_authorization_codes", "user_id", "user"),
        ("extension_refresh_tokens", "session_id", "session"),
    ]:
        assert await _count(connection, table, column, ids[key]) == 0, table


async def test_session_delete_keeps_captures_and_clears_only_session_reference(
    connection: AsyncConnection,
) -> None:
    ids = await _insert_user_graph(connection)

    await connection.execute(
        text("DELETE FROM extension_sessions WHERE id = :id"), {"id": ids["session"]}
    )

    capture = (
        await connection.execute(
            text("SELECT user_id, workspace_id, extension_session_id FROM captures WHERE id = :id"),
            {"id": ids["capture"]},
        )
    ).one()
    assert capture.user_id == ids["user"]
    assert capture.workspace_id == ids["workspace"]
    assert capture.extension_session_id is None
    assert await _count(connection, "extension_refresh_tokens", "session_id", ids["session"]) == 0
    assert await _count(connection, "capture_tags", "capture_id", ids["capture"]) == 1


async def test_capture_and_tag_deletes_remove_their_links(connection: AsyncConnection) -> None:
    ids = await _insert_user_graph(connection)

    await connection.execute(text("DELETE FROM tags WHERE id = :id"), {"id": ids["tag"]})
    assert await _count(connection, "capture_tags", "capture_id", ids["capture"]) == 0

    await connection.execute(
        text("INSERT INTO tags (id, user_id, name) VALUES (:tag, :user, 'again')"), ids
    )
    await connection.execute(
        text(
            "INSERT INTO capture_tags (capture_id, tag_id, user_id) VALUES (:capture, :tag, :user)"
        ),
        ids,
    )
    await connection.execute(text("DELETE FROM captures WHERE id = :id"), {"id": ids["capture"]})
    assert await _count(connection, "capture_tags", "tag_id", ids["tag"]) == 0


async def test_workspace_with_captures_still_cannot_be_deleted(
    connection: AsyncConnection,
) -> None:
    ids = await _insert_user_graph(connection)

    with pytest.raises(IntegrityError, match="fk_captures_workspace_owner"):
        async with connection.begin_nested():
            await connection.execute(
                text("DELETE FROM workspaces WHERE id = :id"), {"id": ids["workspace"]}
            )


@pytest.mark.parametrize(
    ("column", "constraint"),
    [
        ("content_format", "ck_captures_content_format"),
        ("capture_type", "ck_captures_capture_type"),
    ],
)
async def test_capture_enum_checks_reject_unknown_values(
    connection: AsyncConnection, column: str, constraint: str
) -> None:
    ids = await _insert_user_graph(connection)

    with pytest.raises(IntegrityError, match=constraint):
        async with connection.begin_nested():
            await connection.execute(
                text(f"UPDATE captures SET {column} = 'pdf' WHERE id = :id"),
                {"id": ids["capture"]},
            )


@pytest.mark.parametrize(
    ("content_format", "capture_type"),
    [("text", "page"), ("markdown", "selection"), ("html", "note")],
)
async def test_capture_enum_checks_accept_allowed_values(
    connection: AsyncConnection, content_format: str, capture_type: str
) -> None:
    ids = await _insert_user_graph(connection)

    await connection.execute(
        text(
            "UPDATE captures SET content_format = :content_format, capture_type = :capture_type "
            "WHERE id = :id"
        ),
        {"id": ids["capture"], "content_format": content_format, "capture_type": capture_type},
    )
