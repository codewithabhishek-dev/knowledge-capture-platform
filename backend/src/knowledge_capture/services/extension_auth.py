"""Business rules and database operations for extension authorization."""

import base64
import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode, urlsplit, urlunsplit

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_clients import redirect_host_matches_client
from knowledge_capture.core.extension_tokens import (
    SESSION_LIFETIME,
    create_access_token,
    create_opaque_token,
    hash_token,
)
from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.extension_authorization_code import ExtensionAuthorizationCode
from knowledge_capture.models.extension_refresh_token import ExtensionRefreshToken
from knowledge_capture.models.extension_session import ExtensionSession
from knowledge_capture.schemas.extension_auth import (
    ExtensionAuthorizeRequest,
    ExtensionAuthorizeResponse,
    ExtensionDenyRequest,
    ExtensionTokenRequest,
    ExtensionTokenResponse,
)
from knowledge_capture.services.users import authenticated_user_id, ensure_user_row

AUTHORIZATION_CODE_LIFETIME = timedelta(seconds=120)
SUPPORTED_SCOPES = ("capture:read", "capture:write")


async def create_authorization(
    db: AsyncSession,
    user: AuthenticatedUser,
    request: ExtensionAuthorizeRequest,
) -> ExtensionAuthorizeResponse:
    user_id = authenticated_user_id(user)
    _validate_client(request.client_id, request.redirect_uri)
    scope = _validated_scope(request.scope)
    now = datetime.now(UTC)
    code = create_opaque_token()

    async with db.begin():
        await ensure_user_row(db, user_id)
        db.add(
            ExtensionAuthorizationCode(
                user_id=user_id,
                code_hash=hash_token(code),
                client_id=request.client_id,
                redirect_uri=request.redirect_uri,
                code_challenge=request.code_challenge,
                code_challenge_method=request.code_challenge_method,
                scope=scope,
                created_at=now,
                expires_at=now + AUTHORIZATION_CODE_LIFETIME,
            )
        )
        await db.flush()

    return ExtensionAuthorizeResponse(
        authorization_code=code,
        redirect_url=_callback_url(
            request.redirect_uri,
            {"code": code, "state": request.state},
        ),
    )


def deny_authorization(request: ExtensionDenyRequest) -> str:
    _validate_client(request.client_id, request.redirect_uri)
    return _callback_url(
        request.redirect_uri,
        {"error": "access_denied", "state": request.state},
    )


async def exchange_authorization_code(
    db: AsyncSession,
    request: ExtensionTokenRequest,
) -> ExtensionTokenResponse:
    _validate_client(request.client_id, request.redirect_uri)
    now = datetime.now(UTC)
    token_pair: ExtensionTokenResponse | None = None

    async with db.begin():
        authorization_code = await db.scalar(
            select(ExtensionAuthorizationCode)
            .where(ExtensionAuthorizationCode.code_hash == hash_token(request.code))
            .with_for_update()
        )
        if (
            authorization_code is None
            or authorization_code.client_id != request.client_id
            or authorization_code.redirect_uri != request.redirect_uri
            or authorization_code.code_challenge_method != "S256"
            or authorization_code.consumed_at is not None
            or authorization_code.expires_at <= now
        ):
            raise _invalid_grant()

        submitted_challenge = _pkce_challenge(request.code_verifier)
        if not hmac.compare_digest(authorization_code.code_challenge, submitted_challenge):
            raise _invalid_grant()

        authorization_code.consumed_at = now
        extension_session = ExtensionSession(
            user_id=authorization_code.user_id,
            client_id=authorization_code.client_id,
            scope=authorization_code.scope,
            expires_at=now + SESSION_LIFETIME,
        )
        db.add(extension_session)
        await db.flush()

        refresh_token = create_opaque_token()
        db.add(
            ExtensionRefreshToken(
                session_id=extension_session.id,
                token_hash=hash_token(refresh_token),
                expires_at=extension_session.expires_at,
            )
        )
        access_token, access_expires_in = create_access_token(
            user_id=extension_session.user_id,
            session_id=extension_session.id,
            client_id=extension_session.client_id,
            scope=extension_session.scope,
            now=now,
        )
        await db.flush()
        token_pair = ExtensionTokenResponse(
            access_token=access_token,
            expires_in=access_expires_in,
            refresh_token=refresh_token,
            refresh_expires_in=int(SESSION_LIFETIME.total_seconds()),
        )

    if token_pair is None:
        raise _invalid_grant()
    return token_pair


async def rotate_refresh_token(
    db: AsyncSession,
    refresh_token: str,
    client_id: str,
) -> ExtensionTokenResponse:
    now = datetime.now(UTC)
    token_pair: ExtensionTokenResponse | None = None
    replay_detected = False

    async with db.begin():
        stored_token = await db.scalar(
            select(ExtensionRefreshToken)
            .where(ExtensionRefreshToken.token_hash == hash_token(refresh_token))
            .with_for_update()
        )
        if stored_token is None or stored_token.session_id is None:
            raise _invalid_grant()

        extension_session = await db.scalar(
            select(ExtensionSession)
            .where(ExtensionSession.id == stored_token.session_id)
            .with_for_update()
        )
        if extension_session is None or extension_session.client_id != client_id:
            raise _invalid_grant()

        if stored_token.used_at is not None:
            if extension_session.revoked_at is None:
                extension_session.revoked_at = now
                extension_session.revoked_reason = "refresh_token_replay"
            replay_detected = True
        elif (
            stored_token.expires_at <= now
            or extension_session.expires_at <= now
            or extension_session.revoked_at is not None
        ):
            raise _invalid_grant()
        else:
            stored_token.used_at = now
            await db.flush()
            new_refresh_token = create_opaque_token()
            replacement = ExtensionRefreshToken(
                session_id=extension_session.id,
                token_hash=hash_token(new_refresh_token),
                expires_at=extension_session.expires_at,
            )
            db.add(replacement)
            await db.flush()
            stored_token.replaced_by_id = replacement.id

            access_token, access_expires_in = create_access_token(
                user_id=extension_session.user_id,
                session_id=extension_session.id,
                client_id=extension_session.client_id,
                scope=extension_session.scope,
                now=now,
            )
            token_pair = ExtensionTokenResponse(
                access_token=access_token,
                expires_in=access_expires_in,
                refresh_token=new_refresh_token,
                refresh_expires_in=max(
                    0,
                    int((extension_session.expires_at - now).total_seconds()),
                ),
            )

    if replay_detected or token_pair is None:
        raise _invalid_grant()
    return token_pair


async def revoke_extension_session(
    db: AsyncSession,
    refresh_token: str,
    client_id: str,
) -> bool:
    now = datetime.now(UTC)
    async with db.begin():
        stored_token = await db.scalar(
            select(ExtensionRefreshToken)
            .where(ExtensionRefreshToken.token_hash == hash_token(refresh_token))
            .with_for_update()
        )
        if stored_token is None:
            return False

        extension_session = await db.scalar(
            select(ExtensionSession)
            .where(ExtensionSession.id == stored_token.session_id)
            .with_for_update()
        )
        if extension_session is None or extension_session.client_id != client_id:
            return False
        if extension_session.revoked_at is None:
            extension_session.revoked_at = now
            extension_session.revoked_reason = "user_logout"
        return True


async def revoke_user_extension_sessions(
    db: AsyncSession,
    user: AuthenticatedUser,
) -> tuple[int, int]:
    """Revoke this website user's extension sessions and outstanding authorization codes."""
    user_id = authenticated_user_id(user)
    now = datetime.now(UTC)
    async with db.begin():
        sessions = (
            await db.scalars(
                select(ExtensionSession)
                .where(
                    ExtensionSession.user_id == user_id,
                    ExtensionSession.revoked_at.is_(None),
                )
                .with_for_update()
            )
        ).all()
        for extension_session in sessions:
            extension_session.revoked_at = now
            extension_session.revoked_reason = "website_logout"

        authorizations = (
            await db.scalars(
                select(ExtensionAuthorizationCode)
                .where(
                    ExtensionAuthorizationCode.user_id == user_id,
                    ExtensionAuthorizationCode.consumed_at.is_(None),
                    ExtensionAuthorizationCode.expires_at > now,
                )
                .with_for_update()
            )
        ).all()
        for authorization in authorizations:
            authorization.consumed_at = now

    return len(sessions), len(authorizations)


async def has_active_extension_session(db: AsyncSession, user: AuthenticatedUser) -> bool:
    """Whether this website user has an unrevoked, unexpired extension session."""
    user_id = authenticated_user_id(user)
    session_id = await db.scalar(
        select(ExtensionSession.id)
        .where(
            ExtensionSession.user_id == user_id,
            ExtensionSession.revoked_at.is_(None),
            ExtensionSession.expires_at > datetime.now(UTC),
        )
        .limit(1)
    )
    return session_id is not None


def _validate_client(client_id: str, redirect_uri: str) -> None:
    registered_redirect = settings.EXTENSION_CLIENTS.get(client_id)
    try:
        parts = urlsplit(redirect_uri)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unregistered extension client or redirect URI",
        ) from exc
    if (
        registered_redirect is None
        or registered_redirect != redirect_uri
        or parts.scheme != "https"
        or not redirect_host_matches_client(client_id, parts.hostname)
        or parts.path != "/"
        or parts.query
        or parts.username is not None
        or parts.password is not None
        or parts.fragment
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unregistered extension client or redirect URI",
        )


def _validated_scope(scope: str) -> str:
    requested = scope.split()
    if not requested or any(item not in SUPPORTED_SCOPES for item in requested):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported extension scope",
        )
    return " ".join(item for item in SUPPORTED_SCOPES if item in requested)


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _callback_url(redirect_uri: str, params: dict[str, str]) -> str:
    parts = urlsplit(redirect_uri)
    query = urlencode(params)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, query, ""))


def _invalid_grant() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Invalid or expired extension credential",
    )
