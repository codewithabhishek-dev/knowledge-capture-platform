import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client
from supabase_auth.errors import AuthApiError, AuthError, AuthRetryableError

from knowledge_capture.core.config import settings

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str | None
    # Set only when the request used an extension token: the session that made it (audit trail).
    extension_session_id: UUID | None = None


@lru_cache
def get_supabase_client() -> Client | None:
    if not settings.SUPABASE_URL or not settings.SUPABASE_PUBLISHABLE_KEY:
        return None
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_PUBLISHABLE_KEY)


def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    supabase_client: Annotated[Client | None, Depends(get_supabase_client)],
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()
    if supabase_client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured",
        )

    try:
        response = supabase_client.auth.get_user(credentials.credentials)
    except AuthApiError as exc:
        if exc.status is not None and exc.status >= status.HTTP_500_INTERNAL_SERVER_ERROR:
            logger.warning("Supabase Auth returned a server error (status=%s)", exc.status)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase Auth is unavailable",
            ) from exc
        raise _unauthorized() from exc
    except AuthRetryableError as exc:
        logger.warning("Supabase Auth request failed transiently (status=%s)", exc.status)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is unavailable",
        ) from exc
    except AuthError as exc:
        raise _unauthorized() from exc
    except httpx.HTTPError as exc:
        logger.warning("Supabase Auth transport failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is unavailable",
        ) from exc

    if response is None or response.user is None:
        raise _unauthorized()

    return AuthenticatedUser(id=response.user.id, email=response.user.email)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Missing or invalid access token",
        headers={"WWW-Authenticate": "Bearer"},
    )
