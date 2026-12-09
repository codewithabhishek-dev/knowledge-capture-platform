"""Backend test configuration."""

import pytest
from httpx import ASGITransport, AsyncClient

from knowledge_capture.core.rate_limit import reset_rate_limits
from knowledge_capture.main import app


@pytest.fixture
async def async_client() -> AsyncClient:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


@pytest.fixture(autouse=True)
def setup_test_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(
        "DATABASE_URL",
        "postgresql+psycopg://postgres:postgres@localhost:5432/knowledge_capture_test",
    )
    monkeypatch.setenv("SECRET_KEY", "test-secret-key")
    monkeypatch.setenv("RELOAD", "false")


@pytest.fixture(autouse=True)
def fresh_rate_limits() -> None:
    """Limits are process-wide state; each test starts with none recorded."""
    reset_rate_limits()
