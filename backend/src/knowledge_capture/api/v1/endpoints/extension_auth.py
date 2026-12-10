"""Extension OAuth authorization and session endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.api.dependencies import ExtensionPrincipal, get_extension_principal
from knowledge_capture.core.rate_limit import limit_by_client_address, limit_by_user
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.extension_auth import (
    ExtensionAuthorizeRequest,
    ExtensionAuthorizeResponse,
    ExtensionConnectionResponse,
    ExtensionDenyRequest,
    ExtensionLogoutRequest,
    ExtensionLogoutResponse,
    ExtensionRefreshRequest,
    ExtensionSessionResponse,
    ExtensionSessionsRevokeResponse,
    ExtensionTokenRequest,
    ExtensionTokenResponse,
)
from knowledge_capture.services.extension_auth import (
    create_authorization,
    deny_authorization,
    exchange_authorization_code,
    has_active_extension_session,
    revoke_extension_session,
    revoke_user_extension_sessions,
    rotate_refresh_token,
)

router = APIRouter()

# Limits are per minute. They sit well above normal use (a connect is a handful of requests, a
# refresh happens about every 15 minutes) and well below what guessing or hammering needs.
# Consent is a human action: 10 per signed-in user. The address limits are generous because
# several people may share one address (an office); they bound unauthenticated floods, and each
# invalid website token costs a Supabase call on /authorize.
authorize_by_address = limit_by_client_address(60)
authorize_by_user = limit_by_user(10)
exchange_by_address = limit_by_client_address(10)  # one exchange per connect, plus retries
refresh_by_address = limit_by_client_address(30)
logout_by_address = limit_by_client_address(10)


@router.post(
    "/authorize",
    response_model=ExtensionAuthorizeResponse,
    # The address check runs first, so a flood of bad tokens is stopped before any Supabase call.
    dependencies=[Depends(authorize_by_address), Depends(authorize_by_user)],
)
async def authorize_extension(
    request: ExtensionAuthorizeRequest,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionAuthorizeResponse:
    return await create_authorization(db, user, request)


@router.post("/deny", dependencies=[Depends(authorize_by_address)])
async def deny_extension(
    request: ExtensionDenyRequest,
    _user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> dict[str, str]:
    return {"redirect_url": deny_authorization(request)}


@router.post(
    "/token",
    response_model=ExtensionTokenResponse,
    dependencies=[Depends(exchange_by_address)],
)
async def exchange_token(
    request: ExtensionTokenRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionTokenResponse:
    return await exchange_authorization_code(db, request)


@router.post(
    "/refresh",
    response_model=ExtensionTokenResponse,
    dependencies=[Depends(refresh_by_address)],
)
async def refresh_token(
    request: ExtensionRefreshRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionTokenResponse:
    return await rotate_refresh_token(db, request.refresh_token, request.client_id)


@router.post(
    "/logout",
    response_model=ExtensionLogoutResponse,
    dependencies=[Depends(logout_by_address)],
)
async def logout_extension(
    request: ExtensionLogoutRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionLogoutResponse:
    revoked = await revoke_extension_session(db, request.refresh_token, request.client_id)
    return ExtensionLogoutResponse(revoked=revoked)


@router.post(
    "/sessions/revoke",
    response_model=ExtensionSessionsRevokeResponse,
    dependencies=[Depends(authorize_by_address), Depends(authorize_by_user)],
)
async def revoke_user_extension_sessions_endpoint(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionSessionsRevokeResponse:
    sessions, authorizations = await revoke_user_extension_sessions(db, user)
    return ExtensionSessionsRevokeResponse(
        revoked_sessions=sessions,
        cancelled_authorizations=authorizations,
    )


@router.get(
    "/connection",
    response_model=ExtensionConnectionResponse,
    dependencies=[Depends(authorize_by_address)],
)
async def get_extension_connection(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ExtensionConnectionResponse:
    return ExtensionConnectionResponse(connected=await has_active_extension_session(db, user))


@router.get("/session", response_model=ExtensionSessionResponse)
async def get_extension_session(
    principal: Annotated[ExtensionPrincipal, Depends(get_extension_principal)],
) -> ExtensionSessionResponse:
    if "capture:read" not in principal.scope.split():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient scope")
    return ExtensionSessionResponse(
        user_id=str(principal.user_id),
        session_id=str(principal.session_id),
        client_id=principal.client_id,
        scope=principal.scope,
    )
