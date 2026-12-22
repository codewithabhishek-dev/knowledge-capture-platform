"""Cryptographic helpers for extension session tokens."""

import hashlib
import logging
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import jwt
from fastapi import HTTPException, status

from knowledge_capture.core.config import settings

logger = logging.getLogger(__name__)

ACCESS_TOKEN_LIFETIME = timedelta(minutes=15)
SESSION_LIFETIME = timedelta(days=30)
EXTENSION_TOKEN_AUDIENCE = "knowledge-capture-extension"


@dataclass(frozen=True)
class ExtensionAccessClaims:
    user_id: UUID
    session_id: UUID
    client_id: str
    scope: str


def create_opaque_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(
    user_id: UUID,
    session_id: UUID,
    client_id: str,
    scope: str,
    now: datetime | None = None,
) -> tuple[str, int]:
    issued_at = now or datetime.now(UTC)
    expires_at = issued_at + ACCESS_TOKEN_LIFETIME
    payload = {
        "sub": str(user_id),
        "sid": str(session_id),
        "client_id": client_id,
        "scope": scope,
        "typ": "extension_access",
        "aud": EXTENSION_TOKEN_AUDIENCE,
        "jti": secrets.token_urlsafe(16),
        "iat": issued_at,
        "exp": expires_at,
    }
    return _encode(payload), int(ACCESS_TOKEN_LIFETIME.total_seconds())


def is_extension_token(token: str) -> bool:
    """True if the token says it was issued for the extension (its audience), without trusting it.

    The signature is deliberately not checked: this only decides where a bad token is sent. A token
    that claims our audience is never valid at Supabase, so asking Supabase about it can only fail.
    """
    try:
        claims = jwt.decode(token, options={"verify_signature": False})
    except jwt.PyJWTError:
        return False
    audience = claims.get("aud")
    return audience == EXTENSION_TOKEN_AUDIENCE or (
        isinstance(audience, list) and EXTENSION_TOKEN_AUDIENCE in audience
    )


def decode_access_token(token: str) -> ExtensionAccessClaims:
    payload = jwt.decode(
        token,
        _secret_key(),
        algorithms=[settings.ALGORITHM],
        audience=EXTENSION_TOKEN_AUDIENCE,
        options={"require": ["sub", "sid", "client_id", "scope", "typ", "exp", "iat"]},
    )
    if payload.get("typ") != "extension_access":
        raise ValueError("Invalid token type")

    return ExtensionAccessClaims(
        user_id=UUID(_required_string(payload, "sub")),
        session_id=UUID(_required_string(payload, "sid")),
        client_id=_required_string(payload, "client_id"),
        scope=_required_string(payload, "scope"),
    )


def _encode(payload: dict[str, Any]) -> str:
    return jwt.encode(payload, _secret_key(), algorithm=settings.ALGORITHM)


def _secret_key() -> str:
    if not settings.SECRET_KEY or len(settings.SECRET_KEY.encode("utf-8")) < 32:
        # Names the variable only, never its value. A misspelled name is ignored by Settings,
        # so without this line the 503 gives no hint that the signing key was never loaded.
        logger.error(
            "SECRET_KEY is unset or shorter than 32 bytes; extension tokens cannot be signed"
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Extension authentication requires a signing key of at least 32 bytes",
        )
    return settings.SECRET_KEY


def _required_string(payload: dict[str, Any], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str) or not value:
        raise ValueError(f"Invalid {key} claim")
    return value
