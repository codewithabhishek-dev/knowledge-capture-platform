"""Extension refresh token model."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import (
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base


class ExtensionRefreshToken(Base):
    __tablename__ = "extension_refresh_tokens"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    session_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("extension_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    replaced_by_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )

    # The token issued when this one was rotated. Only replaced_by_id is written; the
    # composite FK fk_refresh_replacement_same_session keeps it in the same session.
    replaced_by: Mapped[Optional["ExtensionRefreshToken"]] = relationship(
        primaryjoin=(
            "and_(remote(ExtensionRefreshToken.id) == foreign(ExtensionRefreshToken.replaced_by_id), "
            "remote(ExtensionRefreshToken.session_id) == ExtensionRefreshToken.session_id)"
        ),
        lazy="raise",
    )

    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_ext_refresh_token_hash"),
        ForeignKeyConstraint(
            ["replaced_by_id", "session_id"],
            ["extension_refresh_tokens.id", "extension_refresh_tokens.session_id"],
            name="fk_refresh_replacement_same_session",
        ),
        Index("uq_refresh_id_session", "id", "session_id", unique=True),
        Index(
            "uq_refresh_one_live_per_session",
            "session_id",
            unique=True,
            postgresql_where=text("used_at IS NULL"),
        ),
        Index("idx_refresh_session", "session_id", "replaced_by_id"),
        Index("idx_refresh_expires", "expires_at"),
    )
