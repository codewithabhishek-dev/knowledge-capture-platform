from collections.abc import AsyncIterator
from functools import lru_cache

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from knowledge_capture.core.config import settings


@lru_cache  # This is to ensure that the engine is only created once and reused across the application
def get_engine() -> AsyncEngine:
    if not settings.DATABASE_URL:
        raise RuntimeError("DATABASE_URL must be configured before using the database")
    return create_async_engine(
        settings.DATABASE_URL,
        # Statement logging is off: with RELOAD on (the default) it wrote every query to the
        # console and slowed each request.
        echo=False,
        pool_pre_ping=True,
        # A page load sends about 10 parallel requests; the default pool (5 + 10) made them queue.
        pool_size=10,
        max_overflow=10,
    )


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
