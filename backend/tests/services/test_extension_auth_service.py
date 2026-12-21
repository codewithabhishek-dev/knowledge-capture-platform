"""Tests for extension authorization-code and token lifecycle rules."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_tokens import hash_token
from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.extension_authorization_code import ExtensionAuthorizationCode
from knowledge_capture.models.extension_refresh_token import ExtensionRefreshToken
from knowledge_capture.models.extension_session import ExtensionSession
from knowledge_capture.schemas.extension_auth import (
    ExtensionAuthorizeRequest,
    ExtensionDenyRequest,
    ExtensionTokenRequest,
)
from knowledge_capture.services import extension_auth

CLIENT_ID = "a" * 32
REDIRECT_URI = f"https://{CLIENT_ID}.chromiumapp.org/"
STATE = "S" * 43
VERIFIER = "v" * 43
USER_ID = UUID("8f352481-eb7c-4eb7-9c64-cf4c4af7b701")


class FakeAsyncSession:
    def __init__(self, *scalar_results: Any) -> None:
        self.scalar_results = list(scalar_results)
        self.added: list[Any] = []
        self.statements: list[Any] = []

    def begin(self) -> FakeAsyncSession:
        return self

    async def __aenter__(self) -> FakeAsyncSession:
        return self

    async def __aexit__(self, *args: object) -> bool:
        return False

    async def execute(self, statement: Any) -> None:
        self.statements.append(statement)

    async def scalar(self, statement: Any) -> Any:
        self.statements.append(statement)
        if not self.scalar_results:
            return None
        return self.scalar_results.pop(0)

    def add(self, instance: Any) -> None:
        self.added.append(instance)

    async def flush(self, instances: list[Any] | None = None) -> None:
        targets = instances if instances is not None else self.added
        for instance in targets:
            if getattr(instance, "id", None) is None:
                instance.id = uuid4()


@pytest.fixture(autouse=True)
def register_development_extension(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "EXTENSION_CLIENTS", {CLIENT_ID: REDIRECT_URI})
    monkeypatch.setattr(settings, "SECRET_KEY", "test-extension-secret-key-over-32-bytes-long")


def authorization_request(**changes: str) -> ExtensionAuthorizeRequest:
    values = {
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "code_challenge": extension_auth._pkce_challenge(VERIFIER),
        "code_challenge_method": "S256",
        "state": STATE,
        "scope": "capture:read capture:write",
    }
    values.update(changes)
    return ExtensionAuthorizeRequest.model_validate(values)


def test_authorization_rejects_unknown_client_and_redirect() -> None:
    with pytest.raises(HTTPException) as unknown_client:
        extension_auth.deny_authorization(
            ExtensionDenyRequest(
                client_id="b" * 32,
                redirect_uri=f"https://{'b' * 32}.chromiumapp.org/",
                state=STATE,
            )
        )
    assert unknown_client.value.status_code == 400

    with pytest.raises(HTTPException) as invalid_redirect:
        extension_auth.deny_authorization(
            ExtensionDenyRequest(
                client_id=CLIENT_ID,
                redirect_uri="https://attacker.example/callback",
                state=STATE,
            )
        )
    assert invalid_redirect.value.status_code == 400


FIREFOX_ID = "knowledge-capture-dev@example.invalid"
FIREFOX_REDIRECT = f"https://{'0123456789abcdef' * 2}01234567.extensions.allizom.org/"


def _register_firefox(monkeypatch: pytest.MonkeyPatch, redirect: str = FIREFOX_REDIRECT) -> None:
    monkeypatch.setattr(
        settings, "EXTENSION_CLIENTS", {CLIENT_ID: REDIRECT_URI, FIREFOX_ID: redirect}
    )


def test_firefox_client_is_accepted_only_with_its_registered_redirect(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _register_firefox(monkeypatch)

    callback = extension_auth.deny_authorization(
        ExtensionDenyRequest(client_id=FIREFOX_ID, redirect_uri=FIREFOX_REDIRECT, state=STATE)
    )

    assert callback == f"{FIREFOX_REDIRECT}?error=access_denied&state={STATE}"


@pytest.mark.parametrize(
    ("allow_list", "client_id", "redirect_uri"),
    [
        # Valid shape and host, but the client is not in the allow-list.
        ({FIREFOX_ID: FIREFOX_REDIRECT}, "other@example.invalid", FIREFOX_REDIRECT),
        # Registered client, but a redirect that is not the registered one.
        ({FIREFOX_ID: FIREFOX_REDIRECT}, FIREFOX_ID, "https://attacker.example/"),
        # Registered by mistake with a foreign host: the host rules still reject it.
        ({FIREFOX_ID: "https://attacker.example/"}, FIREFOX_ID, "https://attacker.example/"),
        (
            {FIREFOX_ID: "https://abc.extensions.allizom.org.attacker.example/"},
            FIREFOX_ID,
            "https://abc.extensions.allizom.org.attacker.example/",
        ),
        (
            {FIREFOX_ID: "https://a.b.extensions.allizom.org/"},
            FIREFOX_ID,
            "https://a.b.extensions.allizom.org/",
        ),
        # A Chrome host is not valid for a Firefox client, and vice versa.
        (
            {FIREFOX_ID: f"https://{CLIENT_ID}.chromiumapp.org/"},
            FIREFOX_ID,
            f"https://{CLIENT_ID}.chromiumapp.org/",
        ),
        ({CLIENT_ID: FIREFOX_REDIRECT}, CLIENT_ID, FIREFOX_REDIRECT),
    ],
)
def test_firefox_authorization_rejects_unregistered_or_mismatched_redirects(
    monkeypatch: pytest.MonkeyPatch,
    allow_list: dict[str, str],
    client_id: str,
    redirect_uri: str,
) -> None:
    monkeypatch.setattr(settings, "EXTENSION_CLIENTS", allow_list)

    with pytest.raises(HTTPException) as rejected:
        extension_auth.deny_authorization(
            ExtensionDenyRequest(client_id=client_id, redirect_uri=redirect_uri, state=STATE)
        )
    assert rejected.value.status_code == 400


def test_firefox_client_with_a_non_https_or_decorated_redirect_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for redirect in (
        FIREFOX_REDIRECT.replace("https", "http"),
        f"{FIREFOX_REDIRECT}?x=1",
        f"{FIREFOX_REDIRECT}path",
        FIREFOX_REDIRECT.replace("https://", "https://user:pw@"),
    ):
        _register_firefox(monkeypatch, redirect)
        with pytest.raises(HTTPException) as rejected:
            extension_auth.deny_authorization(
                ExtensionDenyRequest(client_id=FIREFOX_ID, redirect_uri=redirect, state=STATE)
            )
        assert rejected.value.status_code == 400


def test_a_client_id_of_neither_browser_shape_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    redirect = "https://abc.extensions.allizom.org/"
    monkeypatch.setattr(settings, "EXTENSION_CLIENTS", {"not a valid id!": redirect})

    with pytest.raises(HTTPException) as rejected:
        extension_auth.deny_authorization(
            ExtensionDenyRequest(client_id="not a valid id!", redirect_uri=redirect, state=STATE)
        )
    assert rejected.value.status_code == 400


def test_denial_callback_preserves_state_on_registered_callback() -> None:
    callback = extension_auth.deny_authorization(
        ExtensionDenyRequest(client_id=CLIENT_ID, redirect_uri=REDIRECT_URI, state=STATE)
    )

    assert callback == f"{REDIRECT_URI}?error=access_denied&state={STATE}"


def test_authorization_request_rejects_invalid_pkce_method_and_challenge() -> None:
    with pytest.raises(ValidationError):
        authorization_request(code_challenge_method="plain")
    with pytest.raises(ValidationError):
        authorization_request(code_challenge="too-short")


def test_authorization_rejects_unsupported_scope() -> None:
    with pytest.raises(HTTPException) as exc_info:
        extension_auth._validated_scope("capture:read account:admin")

    assert exc_info.value.status_code == 400


@pytest.mark.asyncio
async def test_authorization_provisions_user_and_stores_only_code_hash() -> None:
    db = FakeAsyncSession()
    user = AuthenticatedUser(id=str(USER_ID), email="user@example.com")

    result = await extension_auth.create_authorization(db, user, authorization_request())

    code_record = next(row for row in db.added if isinstance(row, ExtensionAuthorizationCode))
    assert result.authorization_code
    assert code_record.code_hash == hash_token(result.authorization_code)
    assert result.authorization_code not in code_record.code_hash
    assert code_record.user_id == USER_ID
    assert code_record.expires_at > code_record.created_at
    assert code_record.expires_at - code_record.created_at == timedelta(seconds=120)
    assert "code=" + result.authorization_code in result.redirect_url
    assert f"state={STATE}" in result.redirect_url
    assert len(db.statements) == 1
    assert "ON CONFLICT" in str(db.statements[0]).upper()


@pytest.mark.asyncio
async def test_code_exchange_consumes_code_and_issues_hashed_refresh_token() -> None:
    now = datetime.now(UTC)
    code = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read capture:write",
        created_at=now,
        expires_at=now + timedelta(minutes=2),
    )
    db = FakeAsyncSession(code)
    request = ExtensionTokenRequest(
        grant_type="authorization_code",
        code="K" * 43,
        code_verifier=VERIFIER,
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
    )

    result = await extension_auth.exchange_authorization_code(db, request)

    session = next(row for row in db.added if isinstance(row, ExtensionSession))
    refresh_token = next(row for row in db.added if isinstance(row, ExtensionRefreshToken))
    assert code.consumed_at is not None
    assert result.access_token
    assert result.refresh_token
    assert refresh_token.token_hash == hash_token(result.refresh_token)
    assert result.refresh_token not in refresh_token.token_hash
    assert refresh_token.session_id == session.id
    assert db.statements[0]._for_update_arg is not None


@pytest.mark.asyncio
@pytest.mark.parametrize("signing_key", [None, "", "too-short"])
async def test_exchange_without_usable_signing_key_returns_503_and_logs_the_variable_name(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    signing_key: str | None,
) -> None:
    # Regression: the container had EXTENSION_JWT_SECRET but no SECRET_KEY, so every token
    # exchange failed with an unexplained 503 after the session row was inserted.
    monkeypatch.setattr(settings, "SECRET_KEY", signing_key)
    now = datetime.now(UTC)
    code = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read capture:write",
        created_at=now,
        expires_at=now + timedelta(minutes=2),
    )
    request = ExtensionTokenRequest(
        grant_type="authorization_code",
        code="K" * 43,
        code_verifier=VERIFIER,
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
    )

    with caplog.at_level("ERROR"), pytest.raises(HTTPException) as error:
        await extension_auth.exchange_authorization_code(FakeAsyncSession(code), request)

    assert error.value.status_code == 503
    assert "SECRET_KEY" in caplog.text
    assert "too-short" not in caplog.text


@pytest.mark.asyncio
async def test_parallel_exchange_requests_return_only_one_token_pair() -> None:
    now = datetime.now(UTC)
    code = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read capture:write",
        created_at=now,
        expires_at=now + timedelta(minutes=2),
    )
    db = FakeAsyncSession(code)
    request = ExtensionTokenRequest(
        grant_type="authorization_code",
        code="K" * 43,
        code_verifier=VERIFIER,
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
    )

    async def exchange_once() -> object | None:
        try:
            return await extension_auth.exchange_authorization_code(db, request)
        except HTTPException:
            return None

    results = await asyncio.gather(exchange_once(), exchange_once())

    assert sum(result is not None for result in results) == 1
    assert len([row for row in db.added if isinstance(row, ExtensionSession)]) == 1


@pytest.mark.asyncio
async def test_website_logout_revokes_extension_sessions_and_pending_authorizations() -> None:
    now = datetime.now(UTC)
    extension_session = ExtensionSession(
        id=uuid4(),
        user_id=USER_ID,
        client_id=CLIENT_ID,
        scope="capture:read capture:write",
        expires_at=now + timedelta(days=1),
    )
    authorization = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read capture:write",
        created_at=now,
        expires_at=now + timedelta(minutes=2),
    )

    class Rows:
        def __init__(self, rows: list[Any]) -> None:
            self.rows = rows

        def all(self) -> list[Any]:
            return self.rows

    class RevokeSession:
        def __init__(self) -> None:
            self.results = [Rows([extension_session]), Rows([authorization])]

        def begin(self) -> RevokeSession:
            return self

        async def __aenter__(self) -> RevokeSession:
            return self

        async def __aexit__(self, *args: object) -> bool:
            return False

        async def scalars(self, _statement: Any) -> Rows:
            return self.results.pop(0)

    (
        revoked_sessions,
        cancelled_authorizations,
    ) = await extension_auth.revoke_user_extension_sessions(
        RevokeSession(),  # type: ignore[arg-type]
        AuthenticatedUser(id=str(USER_ID), email=None),
    )

    assert (revoked_sessions, cancelled_authorizations) == (1, 1)
    assert extension_session.revoked_at is not None
    assert extension_session.revoked_reason == "website_logout"
    assert authorization.consumed_at is not None


@pytest.mark.asyncio
async def test_incorrect_pkce_verifier_does_not_consume_code() -> None:
    now = datetime.now(UTC)
    code = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read",
        created_at=now,
        expires_at=now + timedelta(minutes=2),
    )
    db = FakeAsyncSession(code)
    request = ExtensionTokenRequest(
        grant_type="authorization_code",
        code="K" * 43,
        code_verifier="x" * 43,
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
    )

    with pytest.raises(HTTPException) as exc_info:
        await extension_auth.exchange_authorization_code(db, request)

    assert exc_info.value.status_code == 400
    assert code.consumed_at is None
    assert db.added == []


@pytest.mark.asyncio
@pytest.mark.parametrize("expired, consumed", [(True, False), (False, True)])
async def test_expired_or_reused_code_is_rejected(expired: bool, consumed: bool) -> None:
    now = datetime.now(UTC)
    code = ExtensionAuthorizationCode(
        user_id=USER_ID,
        code_hash=hash_token("K" * 43),
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        code_challenge=extension_auth._pkce_challenge(VERIFIER),
        code_challenge_method="S256",
        scope="capture:read",
        created_at=now - timedelta(minutes=3),
        expires_at=now - timedelta(seconds=1) if expired else now + timedelta(minutes=2),
        consumed_at=now if consumed else None,
    )
    db = FakeAsyncSession(code)
    request = ExtensionTokenRequest(
        grant_type="authorization_code",
        code="K" * 43,
        code_verifier=VERIFIER,
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
    )

    with pytest.raises(HTTPException):
        await extension_auth.exchange_authorization_code(db, request)

    assert not any(isinstance(row, ExtensionSession) for row in db.added)


@pytest.mark.asyncio
async def test_refresh_rotation_links_hashes_and_returns_new_token_pair() -> None:
    now = datetime.now(UTC)
    session_id = uuid4()
    stored_token = ExtensionRefreshToken(
        session_id=session_id,
        token_hash=hash_token("R" * 43),
        expires_at=now + timedelta(days=10),
    )
    extension_session = ExtensionSession(
        id=session_id,
        user_id=USER_ID,
        client_id=CLIENT_ID,
        scope="capture:read capture:write",
        expires_at=now + timedelta(days=10),
    )
    db = FakeAsyncSession(stored_token, extension_session)

    result = await extension_auth.rotate_refresh_token(db, "R" * 43, CLIENT_ID)

    replacement = next(row for row in db.added if isinstance(row, ExtensionRefreshToken))
    assert stored_token.used_at is not None
    assert stored_token.replaced_by_id == replacement.id
    assert replacement.token_hash == hash_token(result.refresh_token)
    assert result.refresh_token != "R" * 43
    assert all(statement._for_update_arg is not None for statement in db.statements)


@pytest.mark.asyncio
async def test_unknown_refresh_token_is_rejected() -> None:
    db = FakeAsyncSession(None)

    with pytest.raises(HTTPException) as exc_info:
        await extension_auth.rotate_refresh_token(db, "R" * 43, CLIENT_ID)

    assert exc_info.value.status_code == 400
    assert not any(isinstance(row, ExtensionRefreshToken) for row in db.added)


@pytest.mark.asyncio
async def test_refresh_replay_revokes_session() -> None:
    now = datetime.now(UTC)
    session_id = uuid4()
    stored_token = ExtensionRefreshToken(
        session_id=session_id,
        token_hash=hash_token("R" * 43),
        expires_at=now + timedelta(days=10),
        used_at=now - timedelta(seconds=1),
    )
    extension_session = ExtensionSession(
        id=session_id,
        user_id=USER_ID,
        client_id=CLIENT_ID,
        scope="capture:read",
        expires_at=now + timedelta(days=10),
    )
    db = FakeAsyncSession(stored_token, extension_session)

    with pytest.raises(HTTPException):
        await extension_auth.rotate_refresh_token(db, "R" * 43, CLIENT_ID)

    assert extension_session.revoked_at is not None
    assert extension_session.revoked_reason == "refresh_token_replay"


@pytest.mark.asyncio
async def test_logout_revokes_associated_session() -> None:
    now = datetime.now(UTC)
    session_id = uuid4()
    stored_token = ExtensionRefreshToken(
        session_id=session_id,
        token_hash=hash_token("R" * 43),
        expires_at=now + timedelta(days=10),
    )
    extension_session = ExtensionSession(
        id=session_id,
        user_id=USER_ID,
        client_id=CLIENT_ID,
        scope="capture:read",
        expires_at=now + timedelta(days=10),
    )
    db = FakeAsyncSession(stored_token, extension_session)

    assert await extension_auth.revoke_extension_session(db, "R" * 43, CLIENT_ID)
    assert extension_session.revoked_at is not None
    assert extension_session.revoked_reason == "user_logout"


@pytest.mark.parametrize(("found", "expected"), [(uuid4(), True), (None, False)])
async def test_connection_state_reflects_an_active_session(found: Any, expected: bool) -> None:
    db = FakeAsyncSession(found)
    user = AuthenticatedUser(id=str(USER_ID), email="user@example.com")

    assert await extension_auth.has_active_extension_session(db, user) is expected  # type: ignore[arg-type]

    # Only unrevoked, unexpired sessions of this user may count.
    query = str(db.statements[0])
    assert "revoked_at IS NULL" in query
    assert "expires_at >" in query
    assert "user_id =" in query
