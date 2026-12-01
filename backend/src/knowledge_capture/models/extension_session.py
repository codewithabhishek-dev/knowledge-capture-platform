"""Extension session model."""

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base

if TYPE_CHECKING:
    from knowledge_capture.models.captures import Capture
    from knowledge_capture.models.extension_refresh_token import ExtensionRefreshToken


class ExtensionSession(Base):
    __tablename__ = "extension_sessions"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    device_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    scope: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    last_used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    revoked_reason: Mapped[str | None] = mapped_column(String(50), nullable=True)

    refresh_tokens: Mapped[list["ExtensionRefreshToken"]] = relationship(
        lazy="raise", passive_deletes=True
    )
    # Same overlapping-key pattern as Workspace.captures (fk_captures_extension_session_owner).
    captures: Mapped[list["Capture"]] = relationship(
        primaryjoin=(
            "and_(ExtensionSession.id == foreign(Capture.extension_session_id), "
            "ExtensionSession.user_id == Capture.user_id)"
        ),
        lazy="raise",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("uq_ext_sessions_id_user", "id", "user_id", unique=True),
        Index(
            "idx_ext_sessions_user_active",
            "user_id",
            postgresql_where=text("revoked_at IS NULL"),
        ),
        Index("idx_ext_sessions_expires", "expires_at"),
    )
