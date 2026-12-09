"""Reusable API authentication dependencies."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from supabase import Client

from knowledge_capture.core.extension_tokens import ExtensionAccessClaims, decode_access_token
from knowledge_capture.core.security import (
    AuthenticatedUser,
    bearer_scheme,
    get_current_user,
    get_supabase_client,
)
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

    return await _active_principal(db, claims)


async def _active_principal(db: AsyncSession, claims: ExtensionAccessClaims) -> ExtensionPrincipal:
    """Check the token's session is still active, so revocation takes effect immediately."""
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


def scoped_user(scope: str) -> Callable[..., Awaitable[AuthenticatedUser]]:
    """Build a dependency for endpoints shared by the website and the extension.

    A Supabase website token has full access. An extension access token is accepted only if
    its session is active and its scope includes `scope`, so each endpoint states the least
    privilege it needs. Endpoints that the extension must not call keep `get_current_user`.
    """

    async def authenticate(
        credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
        db: Annotated[AsyncSession, Depends(get_db)],
        supabase_client: Annotated[Client | None, Depends(get_supabase_client)],
    ) -> AuthenticatedUser:
        if credentials is None or credentials.scheme.lower() != "bearer":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing or invalid access token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        try:
            claims = decode_access_token(credentials.credentials)
        except (jwt.PyJWTError, ValueError, HTTPException):
            # Not an extension token (a website token fails the signature and audience checks),
            # or extension signing is not configured (503), which must not break website users.
            # get_current_user blocks on a network call, so keep it off the event loop.
            return await run_in_threadpool(get_current_user, credentials, supabase_client)

        principal = await _active_principal(db, claims)
        # The lookup above opened a transaction on the request's shared session. End it now:
        # services own their write transactions (`db.begin()`), which fails on an open one.
        await db.rollback()
        if scope not in principal.scope.split():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient scope")
        return AuthenticatedUser(
            id=str(principal.user_id),
            email=None,
            extension_session_id=principal.session_id,
        )

    return authenticate


# Defined once so every endpoint shares them (and tests can override them).
read_access = scoped_user("capture:read")
write_access = scoped_user("capture:write")


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Missing or invalid extension access token",
        headers={"WWW-Authenticate": "Bearer"},
    )
