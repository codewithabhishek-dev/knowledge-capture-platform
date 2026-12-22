import asyncio
import logging
from collections.abc import AsyncIterator
from functools import lru_cache

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from knowledge_capture.core.config import settings

logger = logging.getLogger(__name__)

# Connections opened at startup. Opening one costs seconds on a remote database, and a dashboard
# load needs about this many at once; more would hold idle connections on the pooler for nothing.
WARM_POOL_CONNECTIONS = 4


@lru_cache  # This is to ensure that the engine is only created once and reused across the application
def get_engine() -> AsyncEngine:
    if not settings.DATABASE_URL:
        raise RuntimeError("DATABASE_URL must be configured before using the database")
    return create_async_engine(
        settings.DATABASE_URL,
        # Statement logging is off: with RELOAD on (the default) it wrote every query to the
        # console and slowed each request.
        echo=False,
        # No pre-ping: it added a round trip to every checkout. Recycling before the pooler's idle
        # timeout replaces stale connections instead (5 min is below typical pooler idle limits).
        pool_recycle=300,
        # A page load sends about 10 parallel requests; the default pool (5 + 10) made them queue.
        pool_size=10,
        max_overflow=10,
    )


async def warm_pool() -> None:
    """Open a few connections now so the first user request does not pay the connect cost.

    Best effort: a failure is logged and requests connect on demand as before.
    """

    async def open_one() -> None:
        async with get_engine().connect() as connection:
            await connection.execute(text("SELECT 1"))

    try:
        await asyncio.gather(*(open_one() for _ in range(WARM_POOL_CONNECTIONS)))
    except Exception:
        logger.warning("Database pool warm-up failed; connections open on demand", exc_info=True)


async def get_db() -> AsyncIterator[AsyncSession]:
    session_factory = async_sessionmaker(
        get_engine(),
        class_=AsyncSession,
        expire_on_commit=False,
    )
    async with session_factory() as session:
        yield session


class Base(DeclarativeBase):
    pass
