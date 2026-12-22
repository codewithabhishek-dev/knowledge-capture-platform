"""Supabase access-token authentication tests."""

import time
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import httpx
import jwt
import pytest
from fastapi import HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from supabase_auth.errors import AuthApiError, AuthRetryableError

from knowledge_capture.api.dependencies import scoped_user
from knowledge_capture.core import security
from knowledge_capture.core.extension_tokens import create_access_token
from knowledge_capture.core.security import (
    AuthenticatedUser,
    get_current_user,
)


def make_token(label: str, **claims: object) -> str:
    """A JWT-shaped string (the real check is mocked); `label` makes each token distinct."""
    return jwt.encode({"label": label, **claims}, "test-signing-key-over-32-bytes-long!!", "HS256")


VALID_TOKEN = make_token("valid")
INVALID_TOKEN = make_token("invalid")
EXPIRED_TOKEN = make_token("expired", exp=int(time.time()) - 60)
SENSITIVE_TOKEN = make_token("sensitive")
BAD_TOKEN = make_token("bad")
SHARED_TOKEN = make_token("shared")


@pytest.fixture
def supabase_client() -> Mock:
    client = Mock()
    client.auth.get_user.return_value = SimpleNamespace(
        user=SimpleNamespace(id="user-id", email="user@example.com")
    )
    return client


def test_supabase_client_uses_publishable_key_not_service_role(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    supabase_url = "https://example.supabase.co"
    publishable_key = "test-publishable-key"
    expected_client = Mock()
    create_client = Mock(return_value=expected_client)
    monkeypatch.setattr(security.settings, "SUPABASE_URL", supabase_url)
    monkeypatch.setattr(security.settings, "SUPABASE_PUBLISHABLE_KEY", publishable_key)
    monkeypatch.setattr(security.settings, "SUPABASE_SERVICE_ROLE_KEY", "must-not-be-used")
    monkeypatch.setattr(security, "create_client", create_client)
    security.get_supabase_client.cache_clear()

    try:
        assert security.get_supabase_client() is expected_client
    finally:
        security.get_supabase_client.cache_clear()

    args, kwargs = create_client.call_args
    assert args == (supabase_url, publishable_key)
    assert kwargs["options"].httpx_client.timeout.read == security.SUPABASE_AUTH_TIMEOUT_SECONDS


def test_valid_token_returns_user_identity(supabase_client: Mock) -> None:
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=VALID_TOKEN)

    user = get_current_user(credentials, supabase_client)

    assert user == AuthenticatedUser(id="user-id", email="user@example.com")
    supabase_client.auth.get_user.assert_called_once_with(VALID_TOKEN)


def test_invalid_token_returns_unauthorized(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Invalid token", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=INVALID_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED


def test_expired_token_returns_unauthorized(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Token expired", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=EXPIRED_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.parametrize(
    ("upstream_status", "code"),
    [
        (400, "bad_jwt"),
        (401, None),
        (403, "bad_jwt"),
        (403, "session_not_found"),
        (404, "user_not_found"),
    ],
)
def test_token_rejections_return_unauthorized_and_log_the_code(
    supabase_client: Mock, caplog, upstream_status: int, code: str | None
) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("nope", upstream_status, code)  # type: ignore[arg-type]
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SENSITIVE_TOKEN)

    with caplog.at_level("INFO"), pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    assert f"status={upstream_status}" in caplog.text
    assert SENSITIVE_TOKEN not in caplog.text


@pytest.mark.parametrize("upstream_status", [408, 429, 500, 502])
def test_other_supabase_errors_are_not_reported_as_an_expired_session(
    supabase_client: Mock, caplog, upstream_status: int
) -> None:
    """A rate limit or timeout says nothing about the token, so the user must not be signed out."""
    supabase_client.auth.get_user.side_effect = AuthApiError(
        "rate limited", upstream_status, "over_request_rate_limit"
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SENSITIVE_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert f"status={upstream_status}" in caplog.text
    assert "over_request_rate_limit" in caplog.text
    assert SENSITIVE_TOKEN not in caplog.text
    assert security._cached_user(security._cache_key(SENSITIVE_TOKEN)) is None


def test_supabase_outage_returns_service_unavailable(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = AuthRetryableError("Temporary outage", 503)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SENSITIVE_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "status=503" in caplog.text
    assert SENSITIVE_TOKEN not in caplog.text


def test_supabase_server_error_logs_status_without_token(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Upstream failure", 502, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SENSITIVE_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "status=502" in caplog.text
    assert SENSITIVE_TOKEN not in caplog.text


def test_supabase_transport_error_logs_type_without_details(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = httpx.ConnectError(
        "request included sensitive data"
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SENSITIVE_TOKEN)

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "ConnectError" in caplog.text
    assert SENSITIVE_TOKEN not in caplog.text
    assert "request included sensitive data" not in caplog.text


def test_missing_token_returns_unauthorized() -> None:
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(None, None)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    assert exc_info.value.headers == {"WWW-Authenticate": "Bearer"}


def test_a_verified_token_is_not_sent_to_supabase_again(supabase_client: Mock) -> None:
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=VALID_TOKEN)

    first = get_current_user(credentials, supabase_client)
    second = get_current_user(credentials, supabase_client)

    assert first == second
    supabase_client.auth.get_user.assert_called_once_with(VALID_TOKEN)


def test_a_rejected_token_is_never_cached(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Invalid token", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=BAD_TOKEN)

    for _ in range(2):
        with pytest.raises(HTTPException):
            get_current_user(credentials, supabase_client)

    assert supabase_client.auth.get_user.call_count == 2


def test_parallel_requests_with_one_token_verify_once(supabase_client: Mock) -> None:
    """A page load sends many requests with one token; only one may call Supabase Auth."""
    import time
    from concurrent.futures import ThreadPoolExecutor

    def slow_get_user(_token: str) -> SimpleNamespace:
        time.sleep(0.05)  # lets the other threads reach the lock while the first verifies
        return SimpleNamespace(user=SimpleNamespace(id="user-id", email="user@example.com"))

    supabase_client.auth.get_user.side_effect = slow_get_user
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=SHARED_TOKEN)

    with ThreadPoolExecutor(max_workers=8) as pool:
        users = list(pool.map(lambda _: get_current_user(credentials, supabase_client), range(8)))

    assert {user.id for user in users} == {"user-id"}
    assert supabase_client.auth.get_user.call_count == 1


@pytest.mark.parametrize(
    ("token", "upstream_code", "expected_reason"),
    [
        (EXPIRED_TOKEN, "bad_jwt", "reason=expired"),  # Supabase says bad_jwt for expired too
        (INVALID_TOKEN, "bad_jwt", "reason=bad_jwt"),  # not expired, so the code is all we know
        (INVALID_TOKEN, "session_not_found", "reason=session_not_found"),  # revoked session
        (INVALID_TOKEN, "user_not_found", "reason=user_not_found"),
        ("aaaa.bbbb.cccc", "bad_jwt", "reason=malformed"),  # JWT-shaped but not decodable
    ],
)
def test_rejections_are_logged_with_a_reason_and_never_the_token(
    supabase_client: Mock, caplog, token: str, upstream_code: str, expected_reason: str
) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("nope", 403, upstream_code)  # type: ignore[arg-type]
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with caplog.at_level("INFO"), pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    assert expected_reason in caplog.text
    assert token not in caplog.text
    assert token.split(".")[1] not in caplog.text


@pytest.mark.parametrize(
    "token",
    ["", "undefined", "null", "a.b", "a.b.c.d", "has space.b.c", "a..c", "a.b.c\n", "a.b.c\r\n"],
)
def test_tokens_that_cannot_be_a_jwt_never_reach_supabase(
    supabase_client: Mock, caplog, token: str
) -> None:
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with caplog.at_level("INFO"), pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    supabase_client.auth.get_user.assert_not_called()
    assert "reason=malformed" in caplog.text


@pytest.mark.parametrize("expired", [False, True])
def test_extension_tokens_never_reach_supabase(
    supabase_client: Mock, monkeypatch: pytest.MonkeyPatch, caplog, expired: bool
) -> None:
    """Tokens we issued fail at Supabase with bad_jwt, which looks like a sign-in problem."""
    monkeypatch.setattr(
        security.settings, "SECRET_KEY", "test-extension-secret-key-over-32-bytes-long"
    )
    issued_at = datetime.now(UTC) - (timedelta(hours=1) if expired else timedelta())
    token, _ = create_access_token(uuid4(), uuid4(), "a" * 32, "capture:read", issued_at)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with caplog.at_level("INFO"), pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    supabase_client.auth.get_user.assert_not_called()
    assert "reason=extension_token" in caplog.text
    assert token not in caplog.text


@pytest.mark.asyncio
async def test_an_expired_extension_token_on_a_shared_endpoint_is_refused_without_supabase(
    supabase_client: Mock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        security.settings, "SECRET_KEY", "test-extension-secret-key-over-32-bytes-long"
    )
    token, _ = create_access_token(
        uuid4(), uuid4(), "a" * 32, "capture:read", datetime.now(UTC) - timedelta(hours=1)
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with pytest.raises(HTTPException) as exc_info:
        await scoped_user("capture:read")(credentials, Mock(), supabase_client)  # type: ignore[call-arg]

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    supabase_client.auth.get_user.assert_not_called()
