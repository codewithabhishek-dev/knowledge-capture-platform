import hashlib
import logging
import re
import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, ClientOptions, create_client
from supabase_auth.errors import AuthApiError, AuthError, AuthRetryableError

from knowledge_capture.core.config import settings
from knowledge_capture.core.extension_tokens import is_extension_token

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

# Supabase validation is a network round trip, and one page load sends many parallel requests
# with the same token. A verified token is remembered for a short time. 30 s keeps the cost of
# a revoked or signed-out token being accepted briefly small while removing most Auth calls.
AUTH_CACHE_TTL_SECONDS = 30
# Bounds memory; one entry per distinct token seen within the TTL.
AUTH_CACHE_MAX_ENTRIES = 1000
_auth_cache: dict[str, tuple[float, "AuthenticatedUser"]] = {}
_auth_cache_lock = threading.Lock()  # get_current_user runs in the thread pool
# A first page load sends ~10 parallel requests with one token. Without this, each one misses the
# cache and calls Supabase Auth; with it, one call is made and the others wait for its result.
_verify_locks: dict[str, threading.Lock] = {}
# Upper bound for one Supabase Auth call, so a stalled upstream becomes a 503 (which the web
# application shows with a Retry action) instead of a request that never answers.
SUPABASE_AUTH_TIMEOUT_SECONDS = 10
# Statuses Supabase uses to say "this token is not acceptable": malformed or expired JWT (400/403
# `bad_jwt`), the session or user no longer exists (403 `session_not_found`, 404 `user_not_found`).
# Only these mean the user must sign in again. Anything else (429 rate limit, 408, 5xx, ...) says
# nothing about the token, so it must not be reported as an expired session.
TOKEN_REJECTED_STATUSES = frozenset({400, 401, 403, 404, 422})
# Three non-empty base64url segments. Anything else cannot be a JWT, so Supabase is not asked.
_JWT_SHAPE = re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")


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
    return create_client(
        settings.SUPABASE_URL,
        settings.SUPABASE_PUBLISHABLE_KEY,
        options=ClientOptions(httpx_client=httpx.Client(timeout=SUPABASE_AUTH_TIMEOUT_SECONDS)),
    )


def clear_auth_cache() -> None:
    with _auth_cache_lock:
        _auth_cache.clear()
        _verify_locks.clear()


def _verify_lock(key: str) -> threading.Lock:
    with _auth_cache_lock:
        return _verify_locks.setdefault(key, threading.Lock())


def _release_verify_lock(key: str) -> None:
    with _auth_cache_lock:
        _verify_locks.pop(key, None)


def _cache_key(token: str) -> str:
    # Hashed so raw tokens are never kept as dictionary keys.
    return hashlib.sha256(token.encode()).hexdigest()


def _cached_user(key: str) -> "AuthenticatedUser | None":
    with _auth_cache_lock:
        entry = _auth_cache.get(key)
        if entry is None:
            return None
        if entry[0] <= time.monotonic():
            del _auth_cache[key]
            return None
        return entry[1]


def _remember_user(key: str, user: "AuthenticatedUser") -> None:
    now = time.monotonic()
    with _auth_cache_lock:
        if len(_auth_cache) >= AUTH_CACHE_MAX_ENTRIES:
            for stale in [k for k, (expires, _) in _auth_cache.items() if expires <= now]:
                del _auth_cache[stale]
            if len(_auth_cache) >= AUTH_CACHE_MAX_ENTRIES:
                del _auth_cache[next(iter(_auth_cache))]  # oldest entry
        _auth_cache[key] = (now + AUTH_CACHE_TTL_SECONDS, user)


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

    # Tokens Supabase cannot have issued are refused here: asking it would only add a failing call
    # (a `bad_jwt` in its logs) that looks like a sign-in problem.
    if not _JWT_SHAPE.fullmatch(credentials.credentials):
        logger.info("Token refused without asking Supabase Auth (reason=malformed)")
        raise _unauthorized()
    if is_extension_token(credentials.credentials):
        logger.info("Token refused without asking Supabase Auth (reason=extension_token)")
        raise _unauthorized()

    cache_key = _cache_key(credentials.credentials)
    if (cached := _cached_user(cache_key)) is not None:
        return cached

    # Parallel requests with the same token take turns: the first verifies, the rest then find
    # the cached user. A failed verification caches nothing, so the next one tries again.
    lock = _verify_lock(cache_key)
    try:
        with lock:
            if (cached := _cached_user(cache_key)) is not None:
                return cached
            return _verify_with_supabase(credentials.credentials, cache_key, supabase_client)
    finally:
        _release_verify_lock(cache_key)


def _verify_with_supabase(token: str, cache_key: str, supabase_client: Client) -> AuthenticatedUser:
    try:
        response = supabase_client.auth.get_user(token)
    except AuthApiError as exc:
        # Only a reason, status and code are logged: never the token or Supabase's message.
        if exc.status in TOKEN_REJECTED_STATUSES:
            logger.info(
                "Supabase Auth rejected a token (reason=%s, status=%s, code=%s)",
                _rejection_reason(token, exc),
                exc.status,
                exc.code,
            )
            raise _unauthorized() from exc
        logger.warning(
            "Supabase Auth could not check a token (status=%s, code=%s)", exc.status, exc.code
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is unavailable",
        ) from exc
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

    user = AuthenticatedUser(id=response.user.id, email=response.user.email)
    _remember_user(cache_key, user)
    return user


def _rejection_reason(token: str, exc: AuthApiError) -> str:
    """Why Supabase refused a token, for the log. `bad_jwt` covers both expired and malformed
    tokens, so the expiry is read from the token itself (unverified: it is only used for the label).
    """
    if exc.code in ("session_not_found", "user_not_found"):
        return str(exc.code)  # the account or its session is gone although the token looks fine
    try:
        claims = jwt.decode(token, options={"verify_signature": False})
    except jwt.PyJWTError:
        return "malformed"
    expires_at = claims.get("exp")
    if isinstance(expires_at, int | float) and expires_at <= time.time():
        return "expired"
    return str(exc.code or "rejected")


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Missing or invalid access token",
        headers={"WWW-Authenticate": "Bearer"},
    )
