"""Backend test configuration."""

import os

# `settings` is built once when the application is first imported, so the test values must be
# in the process environment before that import. Environment variables take priority over
# backend/.env, which keeps real credentials out of the test run.
TEST_ENVIRONMENT = {
    "DATABASE_URL": "postgresql+psycopg://postgres:postgres@localhost:5432/knowledge_capture_test",
    "SECRET_KEY": "test-secret-key",
    "RELOAD": "false",
    "SUPABASE_URL": "",
    "SUPABASE_PUBLISHABLE_KEY": "",
    "SUPABASE_SERVICE_ROLE_KEY": "",
    "EXTENSION_CLIENTS": "{}",
    "ALLOWED_HOSTS": '["http://localhost:3000", "http://localhost:3001"]',
}
os.environ.update(TEST_ENVIRONMENT)

import pytest  # noqa: E402 - must follow the environment setup above
from httpx import ASGITransport, AsyncClient  # noqa: E402

from knowledge_capture.core.rate_limit import reset_rate_limits  # noqa: E402
from knowledge_capture.core.security import clear_auth_cache  # noqa: E402
from knowledge_capture.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def _clear_auth_cache() -> None:
    # Tests reuse the same fake token with different fake Supabase answers.
    clear_auth_cache()


@pytest.fixture
async def async_client() -> AsyncClient:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


@pytest.fixture(autouse=True)
def setup_test_env(monkeypatch: pytest.MonkeyPatch) -> None:
    # Kept for code that reads os.environ directly; `settings` itself is patched per test.
    for name, value in TEST_ENVIRONMENT.items():
        monkeypatch.setenv(name, value)


@pytest.fixture(autouse=True)
def fresh_rate_limits() -> None:
    """Limits are process-wide state; each test starts with none recorded."""
    reset_rate_limits()
