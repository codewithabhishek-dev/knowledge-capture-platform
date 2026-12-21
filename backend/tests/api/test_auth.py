"""Supabase access-token authentication tests."""

from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from fastapi import HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from supabase_auth.errors import AuthApiError, AuthRetryableError

from knowledge_capture.core import security
from knowledge_capture.core.security import (
    AuthenticatedUser,
    get_current_user,
)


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
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="valid-token")

    user = get_current_user(credentials, supabase_client)

    assert user == AuthenticatedUser(id="user-id", email="user@example.com")
    supabase_client.auth.get_user.assert_called_once_with("valid-token")


def test_invalid_token_returns_unauthorized(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Invalid token", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="invalid-token")

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED


def test_expired_token_returns_unauthorized(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Token expired", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="expired-token")

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED


def test_supabase_outage_returns_service_unavailable(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = AuthRetryableError("Temporary outage", 503)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="sensitive-token")

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "status=503" in caplog.text
    assert "sensitive-token" not in caplog.text


def test_supabase_server_error_logs_status_without_token(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Upstream failure", 502, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="sensitive-token")

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "status=502" in caplog.text
    assert "sensitive-token" not in caplog.text


def test_supabase_transport_error_logs_type_without_details(supabase_client: Mock, caplog) -> None:
    supabase_client.auth.get_user.side_effect = httpx.ConnectError(
        "request included sensitive data"
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="sensitive-token")

    with pytest.raises(HTTPException) as exc_info:
        get_current_user(credentials, supabase_client)

    assert exc_info.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "ConnectError" in caplog.text
    assert "sensitive-token" not in caplog.text
    assert "request included sensitive data" not in caplog.text


def test_missing_token_returns_unauthorized() -> None:
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(None, None)

    assert exc_info.value.status_code == status.HTTP_401_UNAUTHORIZED
    assert exc_info.value.headers == {"WWW-Authenticate": "Bearer"}


def test_a_verified_token_is_not_sent_to_supabase_again(supabase_client: Mock) -> None:
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="valid-token")

    first = get_current_user(credentials, supabase_client)
    second = get_current_user(credentials, supabase_client)

    assert first == second
    supabase_client.auth.get_user.assert_called_once_with("valid-token")


def test_a_rejected_token_is_never_cached(supabase_client: Mock) -> None:
    supabase_client.auth.get_user.side_effect = AuthApiError("Invalid token", 401, None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="bad-token")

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
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="shared-token")

    with ThreadPoolExecutor(max_workers=8) as pool:
        users = list(pool.map(lambda _: get_current_user(credentials, supabase_client), range(8)))

    assert {user.id for user in users} == {"user-id"}
    assert supabase_client.auth.get_user.call_count == 1
