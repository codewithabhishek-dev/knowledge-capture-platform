"""Capture search, filtering, sorting and pagination against a migrated PostgreSQL database.

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI (stub
`auth.users`) and migrated to head. Never point this at Supabase.

Same harness as the capture API tests: each request gets a fresh AsyncSession bound to one
outer transaction that is rolled back after the test. Concurrency tests need real commits and
use their own engine.
"""

import os
from collections.abc import AsyncIterator, Callable
from datetime import datetime
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession, create_async_engine

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app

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


async def _workspace(client: AsyncClient, name: str) -> str:
    response = await client.post("/api/v1/workspaces", json={"name": name})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _tag(client: AsyncClient, name: str) -> str:
    response = await client.post("/api/v1/tags", json={"name": name})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _capture(
    client: AsyncClient, workspace_id: str, title: str, content: str = "body", **fields: object
) -> str:
    body = {
        "workspace_id": workspace_id,
        "title": title,
        "content": content,
        "capture_type": "note",
        **fields,
    }
    response = await client.post("/api/v1/captures", json=body)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _tag_capture(client: AsyncClient, capture_id: str, *tag_ids: str) -> None:
    response = await client.put(f"/api/v1/captures/{capture_id}/tags", json={"tag_ids": tag_ids})
    assert response.status_code == 200, response.text


async def _set_times(
    connection: AsyncConnection, capture_id: str, created: str, updated: str | None = None
) -> None:
    await connection.execute(
        text("UPDATE captures SET created_at = :c, updated_at = :u WHERE id = :id"),
        {
            "c": datetime.fromisoformat(created),
            "u": datetime.fromisoformat(updated or created),
            "id": UUID(capture_id),
        },
    )


async def _search(client: AsyncClient, query: str = "", expect: int = 200) -> list[str]:
    """Titles of the matching captures, in response order."""
    response = await client.get(f"/api/v1/captures?{query}")
    assert response.status_code == expect, response.text
    if expect != 200:
        return []
    return [str(c["title"]) for c in response.json()]


# Search


async def test_search_matches_title_and_content_case_insensitively_with_stemming(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "FastAPI routing", "plain")
    await _capture(client, ws, "Other", "Notes about Running servers")
    await _capture(client, ws, "Unrelated", "nothing here")

    assert await _search(client, "q=fastapi") == ["FastAPI routing"]
    assert await _search(client, "q=FASTAPI") == ["FastAPI routing"]
    # English stemming: "run" finds "Running".
    assert await _search(client, "q=run") == ["Other"]
    assert await _search(client, "q=nonexistentterm") == []


async def test_search_matches_web_capture_source_title_and_domain(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(
        client,
        ws,
        "Highlighted passage",
        "unrelated words",
        capture_type="selection",
        source_url="https://docs.example.org/guide",
        source_title="Kubernetes handbook",
    )
    await _capture(client, ws, "Plain note", "nothing")

    assert await _search(client, "q=kubernetes") == ["Highlighted passage"]
    assert await _search(client, "q=docs.example.org") == ["Highlighted passage"]


@pytest.mark.parametrize("q", ["", "   ", "%20%20%20"])
async def test_blank_search_means_no_search(
    client: AsyncClient, sign_in: SignIn, alice: UUID, q: str
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "One")
    await _capture(client, ws, "Two")

    assert sorted(await _search(client, f"q={q}")) == ["One", "Two"]


@pytest.mark.parametrize(
    "q",
    [
        '"unbalanced',
        "it's",
        "a & b",
        "a | b",
        "!x",
        "(x",
        "x:*",
        "back\\slash",
        "100%",
        "--",
        "'",
        "<script>",
    ],
)
async def test_special_characters_never_cause_an_error(
    client: AsyncClient, sign_in: SignIn, alice: UUID, q: str
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "Something")

    response = await client.get("/api/v1/captures", params={"q": q})

    assert response.status_code == 200, response.text


async def test_stop_word_only_search_matches_nothing(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "The and of")

    assert await _search(client, "q=the") == []


async def test_web_search_operators_phrase_exclusion_and_or(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "python fastapi guide")
    await _capture(client, ws, "python django guide")
    await _capture(client, ws, "fastapi python")

    assert sorted(await _search(client, "q=python fastapi")) == [
        "fastapi python",
        "python fastapi guide",
    ]
    assert await _search(client, "q=%22python+fastapi%22") == ["python fastapi guide"]
    assert await _search(client, "q=python+-fastapi") == ["python django guide"]
    assert len(await _search(client, "q=django+or+fastapi")) == 3


@pytest.mark.parametrize("query", ["q=a%00b", f"q={'x' * 201}"])
async def test_invalid_search_text_is_422(
    client: AsyncClient, sign_in: SignIn, alice: UUID, query: str
) -> None:
    sign_in(alice)

    await _search(client, query, expect=422)


# Isolation and soft deletion


async def test_results_never_include_another_users_or_deleted_captures(
    client: AsyncClient, sign_in: SignIn, alice: UUID, bob: UUID
) -> None:
    sign_in(bob)
    bobs_ws = await _workspace(client, "Inbox")
    await _capture(client, bobs_ws, "shared keyword bobs")
    bobs_tag = await _tag(client, "t")
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    mine = await _capture(client, ws, "shared keyword mine")
    gone = await _capture(client, ws, "shared keyword deleted")
    tag = await _tag(client, "t")
    await _tag_capture(client, mine, tag)
    await _tag_capture(client, gone, tag)
    assert (await client.delete(f"/api/v1/captures/{gone}")).status_code == 204

    assert await _search(client, "q=keyword") == ["shared keyword mine"]
    assert await _search(client, f"tag_ids={tag}") == ["shared keyword mine"]
    assert await _search(client, f"workspace_id={ws}") == ["shared keyword mine"]
    # Another user's workspace or tag is a 404 and reveals nothing.
    await _search(client, f"workspace_id={bobs_ws}", expect=404)
    await _search(client, f"tag_ids={bobs_tag}", expect=404)
    await _search(client, f"tag_ids={tag}&tag_ids={bobs_tag}", expect=404)
    await _search(client, f"tag_ids={uuid4()}", expect=404)
    # A client-supplied owner is an unknown parameter.
    await _search(client, f"user_id={bob}", expect=422)


# Filters


async def test_workspace_type_and_format_filters(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    inbox = await _workspace(client, "Inbox")
    other = await _workspace(client, "Other")
    src = {"source_url": "https://example.com/a"}
    await _capture(client, inbox, "note-text")
    await _capture(
        client, inbox, "sel-md", capture_type="selection", content_format="markdown", **src
    )
    await _capture(client, other, "page-html", capture_type="page", content_format="html", **src)

    assert sorted(await _search(client, f"workspace_id={inbox}")) == ["note-text", "sel-md"]
    assert await _search(client, "capture_type=selection") == ["sel-md"]
    assert await _search(client, "content_format=html") == ["page-html"]
    assert await _search(client, f"workspace_id={inbox}&capture_type=page") == []
    await _search(client, "capture_type=video", expect=422)


async def test_multiple_tag_ids_use_and_semantics(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    py, web, ops = [await _tag(client, n) for n in ("python", "web", "ops")]
    both = await _capture(client, ws, "both")
    only_py = await _capture(client, ws, "only-python")
    await _capture(client, ws, "untagged")
    await _tag_capture(client, both, py, web)
    await _tag_capture(client, only_py, py)

    assert sorted(await _search(client, f"tag_ids={py}")) == ["both", "only-python"]
    assert await _search(client, f"tag_ids={py}&tag_ids={web}") == ["both"]
    # Repeating an id does not change the meaning.
    assert await _search(client, f"tag_ids={web}&tag_ids={web}") == ["both"]
    assert await _search(client, f"tag_ids={py}&tag_ids={ops}") == []
    await _search(client, "tag_ids=not-a-uuid", expect=422)
    too_many = "&".join(f"tag_ids={uuid4()}" for _ in range(11))
    await _search(client, too_many, expect=422)


async def test_created_and_updated_ranges_are_inclusive(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    for title, created, updated in [
        ("jan", "2026-01-10T00:00:00+00:00", "2026-03-01T00:00:00+00:00"),
        ("feb", "2026-02-10T00:00:00+00:00", "2026-02-10T00:00:00+00:00"),
        ("mar", "2026-03-10T00:00:00+00:00", "2026-03-10T00:00:00+00:00"),
    ]:
        await _set_times(connection, await _capture(client, ws, title), created, updated)

    async def titles(query: str) -> list[str]:
        return sorted(await _search(client, query))

    assert await titles("created_from=2026-02-10T00:00:00Z") == ["feb", "mar"]
    assert await titles("created_to=2026-02-10T00:00:00Z") == ["feb", "jan"]
    assert await titles("created_from=2026-01-15T00:00:00Z&created_to=2026-03-01T00:00:00Z") == [
        "feb"
    ]
    assert await titles("updated_from=2026-03-01T00:00:00Z") == ["jan", "mar"]
    assert await titles("updated_to=2026-02-28T00:00:00Z") == ["feb"]
    # A non-UTC offset is converted, not read as UTC.
    assert await titles("created_from=2026-02-10T05:30:00%2B05:30") == ["feb", "mar"]


@pytest.mark.parametrize(
    "query",
    [
        "created_from=2026-02-01T00:00:00Z&created_to=2026-01-01T00:00:00Z",
        "updated_from=2026-02-01T00:00:00Z&updated_to=2026-01-01T00:00:00Z",
        "created_from=2026-02-01T00:00:00",  # no timezone
        "created_to=yesterday",
    ],
)
async def test_invalid_date_ranges_are_422(
    client: AsyncClient, sign_in: SignIn, alice: UUID, query: str
) -> None:
    sign_in(alice)

    await _search(client, query, expect=422)


# Sorting and pagination


async def test_sorting_newest_oldest_updated_and_stable_ties(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    times = {
        "a": ("2026-01-01T00:00:00+00:00", "2026-05-01T00:00:00+00:00"),
        "b": ("2026-02-01T00:00:00+00:00", "2026-02-01T00:00:00+00:00"),
        "c": ("2026-03-01T00:00:00+00:00", "2026-04-01T00:00:00+00:00"),
    }
    for title, (created, updated) in times.items():
        await _set_times(connection, await _capture(client, ws, title), created, updated)

    assert await _search(client) == ["c", "b", "a"]
    assert await _search(client, "sort=created_desc") == ["c", "b", "a"]
    assert await _search(client, "sort=created_asc") == ["a", "b", "c"]
    assert await _search(client, "sort=updated_desc") == ["a", "c", "b"]
    await _search(client, "sort=random", expect=422)


async def test_equal_timestamps_are_ordered_by_id_so_pages_never_overlap(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    ids = [await _capture(client, ws, f"t{i}") for i in range(5)]
    for capture_id in ids:
        await _set_times(connection, capture_id, "2026-01-01T00:00:00+00:00")

    for sort in ("created_desc", "created_asc", "updated_desc"):
        pages = [
            (await client.get(f"/api/v1/captures?sort={sort}&limit=2&offset={o}")).json()
            for o in (0, 2, 4)
        ]
        seen = [c["id"] for page in pages for c in page]
        assert len(seen) == len(set(seen)) == 5
        expected = sorted(ids, reverse=sort != "created_asc")
        assert seen == expected


async def test_relevance_ranks_title_matches_above_content_matches(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    content_hit = await _capture(client, ws, "plain title", "talks about fastapi at length")
    title_hit = await _capture(client, ws, "fastapi", "plain body")
    # The content match is newer, so newest-first and relevance disagree.
    await _set_times(connection, title_hit, "2026-01-01T00:00:00+00:00")
    await _set_times(connection, content_hit, "2026-02-01T00:00:00+00:00")

    assert await _search(client, "q=fastapi") == ["plain title", "fastapi"]
    assert await _search(client, "q=fastapi&sort=relevance") == ["fastapi", "plain title"]
    await _search(client, "sort=relevance", expect=422)
    await _search(client, "q=%20&sort=relevance", expect=422)


async def test_pagination_applies_after_search_and_filters(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    for i in range(5):
        await _set_times(
            connection, await _capture(client, ws, f"match {i}"), f"2026-01-0{i + 1}T00:00:00+00:00"
        )
    await _capture(client, ws, "other")

    pages = [await _search(client, f"q=match&limit=2&offset={o}") for o in (0, 2, 4, 6)]

    assert pages == [["match 4", "match 3"], ["match 2", "match 1"], ["match 0"], []]


async def test_search_and_every_filter_combine(
    client: AsyncClient, connection: AsyncConnection, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    backend = await _workspace(client, "Backend Engineering")
    other = await _workspace(client, "Other")
    python, rust = await _tag(client, "Python"), await _tag(client, "Rust")
    src = {"source_url": "https://example.com/a"}

    async def make(title: str, ws: str, tag: str, capture_type: str, created: str) -> None:
        capture_id = await _capture(client, ws, title, capture_type=capture_type, **src)
        await _tag_capture(client, capture_id, tag)
        await _set_times(connection, capture_id, created)

    await make("FastAPI target", backend, python, "selection", "2026-02-15T00:00:00+00:00")
    await make("FastAPI wrong workspace", other, python, "selection", "2026-02-15T00:00:00+00:00")
    await make("FastAPI wrong tag", backend, rust, "selection", "2026-02-15T00:00:00+00:00")
    await make("FastAPI wrong type", backend, python, "page", "2026-02-15T00:00:00+00:00")
    await make("FastAPI too old", backend, python, "selection", "2025-12-31T00:00:00+00:00")
    await make("Django wrong text", backend, python, "selection", "2026-02-15T00:00:00+00:00")

    results = await _search(
        client,
        f"q=FastAPI&workspace_id={backend}&tag_ids={python}&capture_type=selection"
        "&created_from=2026-01-01T00:00:00Z&created_to=2026-03-01T00:00:00Z",
    )

    assert results == ["FastAPI target"]


async def test_search_response_is_the_capture_schema_without_ownership_fields(
    client: AsyncClient, sign_in: SignIn, alice: UUID
) -> None:
    sign_in(alice)
    ws = await _workspace(client, "Inbox")
    await _capture(client, ws, "shape")

    (item,) = (await client.get("/api/v1/captures?q=shape")).json()

    assert {"id", "title", "content", "workspace_id", "created_at", "updated_at"} <= set(item)
    assert {"user_id", "search_vector", "deleted_at", "source_url_normalized"}.isdisjoint(item)
