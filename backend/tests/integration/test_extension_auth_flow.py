"""The extension authorization lifecycle against real PostgreSQL (no fakes).

Requires TEST_DATABASE_URL pointing at a disposable database prepared like CI and migrated to
head. Never point this at Supabase. Only the website user lookup (Supabase) is replaced: the
code exchange, PKCE check, rotation, replay detection, revocation and session checks all run
real SQL (`FOR UPDATE`, unique hashes) and real token signing.
"""

import base64
import hashlib
import os
import secrets
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession, create_async_engine

from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_tokens import create_access_token
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app

CLIENT_ID = "b" * 32
REDIRECT_URI = f"https://{CLIENT_ID}.chromiumapp.org/"
API = "/api/v1/extension"


@pytest.fixture(autouse=True)
def extension_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "SECRET_KEY", "integration-test-signing-key-32-bytes-min")
    monkeypatch.setattr(settings, "EXTENSION_CLIENTS", {CLIENT_ID: REDIRECT_URI})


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
async def user_id(connection: AsyncConnection) -> UUID:
    new_id = uuid4()
    await connection.execute(text("INSERT INTO auth.users (id) VALUES (:id)"), {"id": new_id})
    return new_id


@pytest.fixture
async def client(connection: AsyncConnection, user_id: UUID) -> AsyncIterator[AsyncClient]:
    async def test_db() -> AsyncIterator[AsyncSession]:
        async with AsyncSession(
            bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
        ) as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    # The website sign-in (Supabase) is the only thing stood in for.
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=str(user_id), email=None
    )
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def _pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(32)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return verifier, base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


async def _authorize(client: AsyncClient, challenge: str, state: str | None = None) -> Response:
    return await client.post(
        f"{API}/authorize",
        json={
            "client_id": CLIENT_ID,
            "redirect_uri": REDIRECT_URI,
            "response_type": "code",
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": state or secrets.token_urlsafe(32),
        },
    )


def _token_request(code: str, verifier: str, **overrides: str) -> dict[str, str]:
    return {
        "grant_type": "authorization_code",
        "code": code,
        "code_verifier": verifier,
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        **overrides,
    }


async def _connect(client: AsyncClient) -> dict[str, object]:
    verifier, challenge = _pkce()
    code = (await _authorize(client, challenge)).json()["authorization_code"]
    response = await client.post(f"{API}/token", json=_token_request(code, verifier))
    assert response.status_code == 200, response.text
    return response.json()


def _bearer(tokens: dict[str, object]) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


async def _refresh(client: AsyncClient, tokens: dict[str, object]) -> Response:
    return await client.post(
        f"{API}/refresh",
        json={
            "grant_type": "refresh_token",
            "refresh_token": tokens["refresh_token"],
            "client_id": CLIENT_ID,
        },
    )


async def test_authorization_echoes_state_and_stores_only_a_hash_of_the_code(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    _, challenge = _pkce()
    state = secrets.token_urlsafe(32)
    body = (await _authorize(client, challenge, state)).json()

    assert body["redirect_url"] == f"{REDIRECT_URI}?code={body['authorization_code']}&state={state}"
    stored = (
        await connection.execute(
            text("SELECT code_hash FROM extension_authorization_codes WHERE user_id = :u"),
            {"u": user_id},
        )
    ).all()
    assert [row[0] for row in stored] == [
        hashlib.sha256(body["authorization_code"].encode()).hexdigest()
    ]


async def test_an_authorization_code_works_once(client: AsyncClient) -> None:
    verifier, challenge = _pkce()
    code = (await _authorize(client, challenge)).json()["authorization_code"]

    first = await client.post(f"{API}/token", json=_token_request(code, verifier))
    second = await client.post(f"{API}/token", json=_token_request(code, verifier))

    assert (first.status_code, second.status_code) == (200, 400)


async def test_an_expired_authorization_code_is_rejected(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    verifier, challenge = _pkce()
    code = (await _authorize(client, challenge)).json()["authorization_code"]
    await connection.execute(
        text(
            "UPDATE extension_authorization_codes SET created_at = now() - interval '10 seconds', "
            "expires_at = now() - interval '1 second' WHERE user_id = :u"
        ),
        {"u": user_id},
    )

    response = await client.post(f"{API}/token", json=_token_request(code, verifier))

    assert response.status_code == 400


async def test_a_wrong_pkce_verifier_is_rejected_and_the_session_is_never_created(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    _, challenge = _pkce()
    other_verifier, _ = _pkce()
    code = (await _authorize(client, challenge)).json()["authorization_code"]

    response = await client.post(f"{API}/token", json=_token_request(code, other_verifier))

    assert response.status_code == 400
    assert other_verifier not in response.text and code not in response.text
    assert (
        await connection.scalar(
            text("SELECT count(*) FROM extension_sessions WHERE user_id = :u"), {"u": user_id}
        )
        == 0
    )


async def test_a_code_is_bound_to_its_client_and_redirect(client: AsyncClient) -> None:
    verifier, challenge = _pkce()
    code = (await _authorize(client, challenge)).json()["authorization_code"]

    other_client = "c" * 32
    wrong_client = _token_request(code, verifier, client_id=other_client)
    wrong_redirect = _token_request(code, verifier, redirect_uri="https://evil.example/")

    assert (await client.post(f"{API}/token", json=wrong_client)).status_code == 400
    assert (await client.post(f"{API}/token", json=wrong_redirect)).status_code == 400
    # Rejected attempts did not burn or weaken the code for its rightful owner.
    assert (
        await client.post(f"{API}/token", json=_token_request(code, verifier))
    ).status_code == 200


async def test_unregistered_clients_and_redirects_cannot_start_authorization(
    client: AsyncClient,
) -> None:
    _, challenge = _pkce()
    body = {
        "client_id": CLIENT_ID,
        "redirect_uri": "https://evil.example/",
        "response_type": "code",
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "state": secrets.token_urlsafe(32),
    }
    assert (await client.post(f"{API}/authorize", json=body)).status_code == 400
    assert (
        await client.post(f"{API}/authorize", json={**body, "client_id": "d" * 32})
    ).status_code == 400


async def test_the_access_token_reaches_the_session_endpoint(
    client: AsyncClient, user_id: UUID
) -> None:
    tokens = await _connect(client)

    response = await client.get(f"{API}/session", headers=_bearer(tokens))

    assert response.status_code == 200
    assert response.json()["user_id"] == str(user_id)


async def test_an_expired_access_token_is_rejected_and_a_refresh_issues_a_working_one(
    client: AsyncClient, user_id: UUID
) -> None:
    tokens = await _connect(client)
    session_id = (await client.get(f"{API}/session", headers=_bearer(tokens))).json()["session_id"]
    stale, _ = create_access_token(
        user_id,
        UUID(session_id),
        CLIENT_ID,
        "capture:read capture:write",
        now=datetime.now(UTC) - timedelta(hours=1),
    )
    assert (
        await client.get(f"{API}/session", headers={"Authorization": f"Bearer {stale}"})
    ).status_code == 401

    refreshed = await _refresh(client, tokens)

    assert refreshed.status_code == 200
    assert refreshed.json()["refresh_token"] != tokens["refresh_token"]
    assert (
        await client.get(f"{API}/session", headers=_bearer(refreshed.json()))
    ).status_code == 200


async def test_reusing_a_refresh_token_revokes_the_whole_session(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    tokens = await _connect(client)
    rotated = (await _refresh(client, tokens)).json()

    replay = await _refresh(client, tokens)

    assert replay.status_code == 400
    reason = await connection.scalar(
        text("SELECT revoked_reason FROM extension_sessions WHERE user_id = :u"), {"u": user_id}
    )
    assert reason == "refresh_token_replay"
    # The attacker's and the real client's tokens, old and new, all stop working at once.
    assert (await client.get(f"{API}/session", headers=_bearer(rotated))).status_code == 401
    assert (await _refresh(client, rotated)).status_code == 400


async def test_logout_revokes_the_session_immediately(client: AsyncClient) -> None:
    tokens = await _connect(client)

    logout = await client.post(
        f"{API}/logout", json={"refresh_token": tokens["refresh_token"], "client_id": CLIENT_ID}
    )

    assert logout.json() == {"revoked": True}
    assert (await client.get(f"{API}/session", headers=_bearer(tokens))).status_code == 401
    assert (await _refresh(client, tokens)).status_code == 400


async def test_logout_with_the_wrong_client_does_nothing(client: AsyncClient) -> None:
    tokens = await _connect(client)

    logout = await client.post(
        f"{API}/logout", json={"refresh_token": tokens["refresh_token"], "client_id": "c" * 32}
    )

    assert logout.json() == {"revoked": False}
    assert (await client.get(f"{API}/session", headers=_bearer(tokens))).status_code == 200


async def test_an_expired_session_cannot_be_used_or_refreshed(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    tokens = await _connect(client)
    await connection.execute(
        text(
            "UPDATE extension_sessions SET created_at = now() - interval '10 seconds', "
            "expires_at = now() - interval '1 second' WHERE user_id = :u"
        ),
        {"u": user_id},
    )

    assert (await client.get(f"{API}/session", headers=_bearer(tokens))).status_code == 401
    assert (await _refresh(client, tokens)).status_code == 400


async def test_refresh_tokens_are_stored_only_as_hashes(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    tokens = await _connect(client)

    stored = (
        await connection.execute(
            text(
                "SELECT t.token_hash FROM extension_refresh_tokens t "
                "JOIN extension_sessions s ON s.id = t.session_id WHERE s.user_id = :u"
            ),
            {"u": user_id},
        )
    ).all()

    assert [row[0] for row in stored] == [
        hashlib.sha256(str(tokens["refresh_token"]).encode()).hexdigest()
    ]


async def test_a_website_token_endpoint_does_not_accept_an_extension_token(
    client: AsyncClient,
) -> None:
    tokens = await _connect(client)
    app.dependency_overrides.pop(get_current_user)  # use the real dependency: no Supabase here

    response = await client.post(
        f"{API}/authorize",
        headers=_bearer(tokens),
        json={
            "client_id": CLIENT_ID,
            "redirect_uri": REDIRECT_URI,
            "response_type": "code",
            "code_challenge": _pkce()[1],
            "code_challenge_method": "S256",
            "state": secrets.token_urlsafe(32),
        },
    )

    assert response.status_code in (401, 503)


async def test_the_website_sees_the_real_connection_state(
    client: AsyncClient, connection: AsyncConnection, user_id: UUID
) -> None:
    assert (await client.get(f"{API}/connection")).json() == {"connected": False}

    tokens = await _connect(client)
    assert (await client.get(f"{API}/connection")).json() == {"connected": True}

    await client.post(
        f"{API}/logout", json={"refresh_token": tokens["refresh_token"], "client_id": CLIENT_ID}
    )
    assert (await client.get(f"{API}/connection")).json() == {"connected": False}

    await _connect(client)
    await connection.execute(
        text(
            "UPDATE extension_sessions SET created_at = now() - interval '10 seconds', "
            "expires_at = now() - interval '1 second' WHERE user_id = :u"
        ),
        {"u": user_id},
    )
    assert (await client.get(f"{API}/connection")).json() == {"connected": False}
