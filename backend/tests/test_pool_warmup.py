import logging
from unittest.mock import MagicMock

from knowledge_capture.db import session


class _Connection:
    def __init__(self, counter: list[int], fail: bool) -> None:
        self.counter, self.fail = counter, fail

    async def __aenter__(self) -> "_Connection":
        return self

    async def __aexit__(self, *exc: object) -> None:
        return None

    async def execute(self, _statement: object) -> None:
        if self.fail:
            raise OSError("database unreachable")
        self.counter.append(1)


def _engine(counter: list[int], fail: bool = False) -> MagicMock:
    engine = MagicMock()
    engine.connect.side_effect = lambda: _Connection(counter, fail)
    return engine


async def test_warm_pool_opens_the_configured_number_of_connections(monkeypatch) -> None:
    opened: list[int] = []
    monkeypatch.setattr(session, "get_engine", lambda: _engine(opened))
    await session.warm_pool()
    assert len(opened) == session.WARM_POOL_CONNECTIONS


async def test_warm_pool_logs_and_survives_a_database_failure(monkeypatch, caplog) -> None:
    monkeypatch.setattr(session, "get_engine", lambda: _engine([], fail=True))
    with caplog.at_level(logging.WARNING):
        await session.warm_pool()
    assert "warm-up failed" in caplog.text
