"""Sliding-window rate limits for the extension authentication endpoints.

State is **per process** (a dict in memory): the project has no Redis or other shared store,
and the supported deployment is one API container. With N API instances the effective limit is
N times the numbers below; strict global limits then need a shared store or the reverse proxy.
Limits are temporary: a rejected request is not recorded, so a client is free again as soon as
its oldest request leaves the window (no permanent lockout, no extended penalty for retrying).

Nothing here sees or stores tokens, codes or verifiers; keys are a client address or user id.
"""

import time
from collections import deque
from collections.abc import Callable
from math import ceil
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status

from knowledge_capture.core.security import AuthenticatedUser, get_current_user

# Bounds memory when many distinct addresses show up; expired keys are dropped first.
MAX_TRACKED_KEYS = 10_000


class SlidingWindowLimiter:
    def __init__(
        self,
        limit: int,
        window_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}

    def check(self, key: str) -> float | None:
        """Record a request and return None, or return the seconds until one would be allowed.

        There is no await between the check and the record, so concurrent requests on the event
        loop cannot both take the last slot.
        """
        now = self._clock()
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - self.window_seconds:
            hits.popleft()
        if len(hits) >= self.limit:
            return hits[0] + self.window_seconds - now
        hits.append(now)
        if len(self._hits) > MAX_TRACKED_KEYS:
            self._drop_stale(now)
        return None

    def reset(self) -> None:
        self._hits.clear()

    def _drop_stale(self, now: float) -> None:
        stale = [k for k, h in self._hits.items() if not h or h[-1] <= now - self.window_seconds]
        for key in stale:
            del self._hits[key]
        while len(self._hits) > MAX_TRACKED_KEYS:  # still full of live keys: forget the oldest
            del self._hits[next(iter(self._hits))]


_limiters: list[SlidingWindowLimiter] = []


def _new_limiter(limit: int, window_seconds: float) -> SlidingWindowLimiter:
    limiter = SlidingWindowLimiter(limit, window_seconds)
    _limiters.append(limiter)
    return limiter


def reset_rate_limits() -> None:
    """Forget all recorded requests (used by tests)."""
    for limiter in _limiters:
        limiter.reset()


def _enforce(limiter: SlidingWindowLimiter, key: str) -> None:
    retry_after = limiter.check(key)
    if retry_after is not None:
        # Generic on purpose: nothing about the request or the credential is echoed back.
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Try again later.",
            headers={"Retry-After": str(max(1, ceil(retry_after)))},
        )


def limit_by_client_address(limit: int, window_seconds: float = 60) -> Callable[..., None]:
    """Dependency for unauthenticated endpoints, keyed by the caller's address.

    Behind a reverse proxy the address is only correct if uvicorn trusts the proxy
    (`FORWARDED_ALLOW_IPS`); otherwise every caller shares the proxy's address and its limit.
    """
    limiter = _new_limiter(limit, window_seconds)

    def dependency(request: Request) -> None:
        _enforce(limiter, request.client.host if request.client else "unknown")

    return dependency


def limit_by_user(limit: int, window_seconds: float = 60) -> Callable[..., None]:
    """Dependency for endpoints behind website sign-in, keyed by the signed-in user."""
    limiter = _new_limiter(limit, window_seconds)

    def dependency(user: Annotated[AuthenticatedUser, Depends(get_current_user)]) -> None:
        _enforce(limiter, user.id)

    return dependency
