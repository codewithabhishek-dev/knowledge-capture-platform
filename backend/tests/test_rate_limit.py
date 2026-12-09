"""Rate limiting: the limiter itself, then the real extension endpoints."""

import asyncio
from collections.abc import AsyncIterator
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from knowledge_capture.core.rate_limit import MAX_TRACKED_KEYS, SlidingWindowLimiter
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_requests_within_the_limit_pass_and_the_next_is_refused_with_a_retry_time() -> None:
    clock = Clock()
    limiter = SlidingWindowLimiter(3, 60, clock)
    for _ in range(3):
        assert limiter.check("a") is None
        clock.now += 1
    assert limiter.check("a") == pytest.approx(57)  # the first request leaves the window at +60


def test_a_client_is_free_again_when_the_window_slides_and_refusals_cost_nothing() -> None:
    clock = Clock()
    limiter = SlidingWindowLimiter(2, 60, clock)
    limiter.check("a")
    limiter.check("a")
    for _ in range(50):  # hammering while limited must not extend the penalty
        assert limiter.check("a") is not None
        clock.now += 1
    assert limiter.check("a") is not None  # still inside the original window at +50s
    clock.now += 10  # +60s: the two original requests have left the window
    assert limiter.check("a") is None
    assert limiter.check("a") is None
    assert limiter.check("a") is not None


def test_clients_are_limited_independently() -> None:
    limiter = SlidingWindowLimiter(1, 60, Clock())
    assert limiter.check("a") is None
    assert limiter.check("b") is None
    assert limiter.check("a") is not None


def test_memory_stays_bounded_with_many_clients() -> None:
    clock = Clock()
    limiter = SlidingWindowLimiter(1, 60, clock)
    for i in range(MAX_TRACKED_KEYS + 50):
        limiter.check(str(i))
    assert len(limiter._hits) <= MAX_TRACKED_KEYS


class _NoDatabase:
    """A database stand-in that finds nothing, so every credential here is unknown (400)."""

    def begin(self) -> "_NoDatabase":
        return self

    async def __aenter__(self) -> "_NoDatabase":
        return self

    async def __aexit__(self, *_exc: object) -> None:
        return None

    async def scalar(self, _statement: object) -> None:
        return None


def _client(host: str) -> AsyncClient:
    return AsyncClient(
        transport=ASGITransport(app=app, client=(host, 5000)), base_url="http://test"
    )


@pytest.fixture(autouse=True)
async def _no_db() -> AsyncIterator[None]:
    async def fake() -> AsyncIterator[_NoDatabase]:
        yield _NoDatabase()

    app.dependency_overrides[get_db] = fake
    yield
    app.dependency_overrides.pop(get_db, None)
    app.dependency_overrides.pop(get_current_user, None)


def _bad_exchange(code_char: str = "a") -> dict[str, str]:
    # Well-formed but unknown; the request is refused by validation or the unregistered client
    # before any database work, which is all the limiter test needs.
    return {
        "grant_type": "authorization_code",
        "code": code_char * 43,
        "code_verifier": "v" * 43,
        "client_id": "a" * 32,
        "redirect_uri": "https://" + "a" * 32 + ".chromiumapp.org/",
    }


async def test_the_token_endpoint_returns_429_with_retry_after_and_a_generic_body() -> None:
    async with _client("10.0.0.1") as client:
        statuses = [
            (await client.post("/api/v1/extension/token", json=_bad_exchange())).status_code
            for _ in range(10)
        ]
        limited = await client.post("/api/v1/extension/token", json=_bad_exchange("b"))

    assert 429 not in statuses
    assert limited.status_code == 429
    assert 1 <= int(limited.headers["Retry-After"]) <= 60
    assert limited.json() == {"detail": "Too many requests. Try again later."}
    assert "b" * 43 not in limited.text


async def test_another_address_is_not_affected() -> None:
    async with _client("10.0.0.1") as noisy, _client("10.0.0.2") as quiet:
        for _ in range(11):
            await noisy.post("/api/v1/extension/token", json=_bad_exchange())
        assert (
            await noisy.post("/api/v1/extension/token", json=_bad_exchange())
        ).status_code == 429
        assert (
            await quiet.post("/api/v1/extension/token", json=_bad_exchange())
        ).status_code != 429


async def test_endpoints_have_separate_limits() -> None:
    async with _client("10.0.0.3") as client:
        for _ in range(11):
            await client.post("/api/v1/extension/token", json=_bad_exchange())
        refresh = await client.post(
            "/api/v1/extension/refresh",
            json={"grant_type": "refresh_token", "refresh_token": "r" * 43, "client_id": "a" * 32},
        )
    assert refresh.status_code != 429


async def test_concurrent_requests_cannot_exceed_the_limit() -> None:
    async with _client("10.0.0.4") as client:
        responses = await asyncio.gather(
            *(client.post("/api/v1/extension/token", json=_bad_exchange()) for _ in range(40))
        )
    assert sum(r.status_code == 429 for r in responses) == 30  # exactly 10 got through


async def test_logout_and_refresh_are_limited_too() -> None:
    logout = {"refresh_token": "r" * 43, "client_id": "a" * 32}
    refresh = {"grant_type": "refresh_token", **logout}
    async with _client("10.0.0.5") as client:
        out = [
            (await client.post("/api/v1/extension/logout", json=logout)).status_code
            for _ in range(11)
        ]
        assert out[-1] == 429 and 429 not in out[:-1]
        for _ in range(30):
            assert (await client.post("/api/v1/extension/refresh", json=refresh)).status_code != 429
        assert (await client.post("/api/v1/extension/refresh", json=refresh)).status_code == 429


async def test_authorize_is_limited_per_signed_in_user_not_per_address() -> None:
    body = {
        "client_id": "a" * 32,
        "redirect_uri": "https://evil.example/",  # refused as unregistered: no database needed
        "response_type": "code",
        "code_challenge": "c" * 43,
        "code_challenge_method": "S256",
        "state": "s" * 43,
    }
    first, second = str(uuid4()), str(uuid4())
    current = {"id": first}
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=current["id"], email=None
    )
    async with _client("10.0.0.6") as client:
        codes = [
            (await client.post("/api/v1/extension/authorize", json=body)).status_code
            for _ in range(11)
        ]
        assert codes[:10] == [400] * 10 and codes[10] == 429
        current["id"] = second  # a different user from the same address is still served
        assert (await client.post("/api/v1/extension/authorize", json=body)).status_code == 400
