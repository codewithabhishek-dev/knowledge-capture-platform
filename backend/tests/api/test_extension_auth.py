"""Extension access-token authorization tests."""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from knowledge_capture.api.dependencies import get_extension_principal
from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_tokens import create_access_token
from knowledge_capture.models.extension_session import ExtensionSession


class FakeSession:
    def __init__(self, extension_session: ExtensionSession) -> None:
        self.extension_session = extension_session

    async def scalar(self, _statement: object) -> ExtensionSession:
        return self.extension_session


@pytest.fixture(autouse=True)
def configure_extension_signing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "SECRET_KEY", "test-extension-secret-key-over-32-bytes-long")


@pytest.mark.asyncio
async def test_valid_access_token_identifies_active_session() -> None:
    user_id = UUID("8f352481-eb7c-4eb7-9c64-cf4c4af7b701")
    session_id = uuid4()
    client_id = "a" * 32
    now = datetime.now(UTC)
    session = ExtensionSession(
        id=session_id,
        user_id=user_id,
        client_id=client_id,
        scope="capture:read",
        expires_at=now + timedelta(days=1),
    )
    token, _ = create_access_token(user_id, session_id, client_id, "capture:read", now)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    principal = await get_extension_principal(credentials, FakeSession(session))  # type: ignore[arg-type]

    assert principal.user_id == user_id
    assert principal.session_id == session_id
    assert principal.client_id == client_id
    assert principal.scope == "capture:read"


@pytest.mark.asyncio
async def test_revoked_session_rejects_access_token() -> None:
    now = datetime.now(UTC)
    session = ExtensionSession(
        id=uuid4(),
        user_id=UUID("8f352481-eb7c-4eb7-9c64-cf4c4af7b701"),
        client_id="a" * 32,
        scope="capture:read",
        expires_at=now + timedelta(days=1),
        revoked_at=now,
    )
    token, _ = create_access_token(
        session.user_id,
        session.id,
        session.client_id,
        session.scope,
        now,
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with pytest.raises(HTTPException) as exc_info:
        await get_extension_principal(credentials, FakeSession(session))  # type: ignore[arg-type]

    assert exc_info.value.status_code == 401


@pytest.mark.asyncio
async def test_expired_access_token_is_rejected() -> None:
    now = datetime.now(UTC)
    session = ExtensionSession(
        id=uuid4(),
        user_id=UUID("8f352481-eb7c-4eb7-9c64-cf4c4af7b701"),
        client_id="a" * 32,
        scope="capture:read",
        expires_at=now + timedelta(days=1),
    )
    token, _ = create_access_token(
        session.user_id,
        session.id,
        session.client_id,
        session.scope,
        now - timedelta(hours=1),
    )
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    with pytest.raises(HTTPException) as exc_info:
        await get_extension_principal(credentials, FakeSession(session))  # type: ignore[arg-type]

    assert exc_info.value.status_code == 401


def test_connection_state_requires_a_website_token() -> None:
    from fastapi.testclient import TestClient

    from knowledge_capture.main import app

    response = TestClient(app).get("/api/v1/extension/connection")

    assert response.status_code == 401
