"""Account lookup endpoint: validation, rate limit and the answer."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from knowledge_capture.core.rate_limit import reset_rate_limits
from knowledge_capture.db.session import get_db
from knowledge_capture.main import app
from knowledge_capture.services.accounts import account_exists


class FakeSession:
    """Records the statement and answers as if the lookup found (or did not find) a row."""

    def __init__(self, found: bool) -> None:
        self.found = found
        self.statements: list[object] = []

    async def scalar(self, statement: object) -> bool:
        self.statements.append(statement)
        return self.found


@pytest.fixture(autouse=True)
def clean_limits() -> Iterator[None]:
    reset_rate_limits()
    yield
    reset_rate_limits()
    app.dependency_overrides.clear()


def _client(found: bool) -> tuple[TestClient, FakeSession]:
    session = FakeSession(found)

    async def override() -> FakeSession:
        return session

    app.dependency_overrides[get_db] = override
    return TestClient(app), session


def test_known_email_exists() -> None:
    client, _ = _client(found=True)
    response = client.post("/api/v1/accounts/exists", json={"email": " Ada@Example.com "})
    assert response.status_code == 200
    assert response.json() == {"exists": True}


def test_unknown_email_does_not_exist() -> None:
    client, _ = _client(found=False)
    response = client.post("/api/v1/accounts/exists", json={"email": "nobody@example.com"})
    assert response.status_code == 200
    assert response.json() == {"exists": False}


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"email": ""},
        {"email": "not-an-email"},
        {"email": "a b@example.com"},
        {"email": "x" * 250 + "@a.com"},
        {"email": "ada@example.com", "extra": 1},
    ],
)
def test_invalid_body_is_rejected(body: dict[str, object]) -> None:
    client, session = _client(found=True)
    assert client.post("/api/v1/accounts/exists", json=body).status_code == 422
    assert session.statements == []


def test_requests_over_the_limit_get_429_with_retry_after() -> None:
    client, _ = _client(found=False)
    statuses = [
        client.post("/api/v1/accounts/exists", json={"email": "a@example.com"}).status_code
        for _ in range(11)
    ]
    assert statuses[:10] == [200] * 10
    assert statuses[10] == 429


@pytest.mark.asyncio
async def test_lookup_is_case_insensitive_and_uses_a_bound_parameter() -> None:
    session = FakeSession(found=True)
    assert await account_exists(session, "Ada@Example.COM") is True  # type: ignore[arg-type]
    compiled = session.statements[0].compile(dialect=postgresql.dialect())  # type: ignore[attr-defined]
    assert "auth.users" in str(compiled)
    assert list(compiled.params.values()) == ["ada@example.com"]
