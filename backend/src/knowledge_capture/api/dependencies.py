"""Reusable API authentication dependencies."""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.extension_tokens import decode_access_token
from knowledge_capture.db.session import get_db
from knowledge_capture.models.extension_session import ExtensionSession

extension_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)  # frozen=True makes the dataclass immutable
class ExtensionPrincipal:
    user_id: UUID
    session_id: UUID
    client_id: str
    scope: str


async def get_extension_principal(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(extension_bearer),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionPrincipal:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()

    try:
        claims = decode_access_token(credentials.credentials)
    except (jwt.PyJWTError, ValueError) as exc:
        raise _unauthorized() from exc

    extension_session = await db.scalar(
        select(ExtensionSession).where(
            ExtensionSession.id == claims.session_id,
            ExtensionSession.user_id == claims.user_id,
            ExtensionSession.client_id == claims.client_id,
        )
    )
    if (
        extension_session is None
        or extension_session.revoked_at is not None
        or extension_session.expires_at <= datetime.now(UTC)
    ):
        raise _unauthorized()

    return ExtensionPrincipal(
        user_id=claims.user_id,
        session_id=claims.session_id,
        client_id=claims.client_id,
        scope=claims.scope,
    )


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Missing or invalid extension access token",
        headers={"WWW-Authenticate": "Bearer"},
    )
