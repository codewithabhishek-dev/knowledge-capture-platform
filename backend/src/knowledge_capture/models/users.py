from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import Column, DateTime, ForeignKey, String, Table, func
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base

if TYPE_CHECKING:
    from knowledge_capture.models.captures import Capture
    from knowledge_capture.models.extension_authorization_code import ExtensionAuthorizationCode
    from knowledge_capture.models.extension_session import ExtensionSession
    from knowledge_capture.models.tag import Tag
    from knowledge_capture.models.workspace import Workspace


class User(Base):
    __tablename__ = "users"

    auth_users = Table(
        "users",
        Base.metadata,
        Column("id", PG_UUID(as_uuid=True), primary_key=True),
        schema="auth",
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("auth.users.id", ondelete="CASCADE"),
        primary_key=True,
    )

    display_name: Mapped[str | None] = mapped_column(String(150), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Relationships never lazy-load: implicit IO is not possible on an AsyncSession, so
    # callers load them explicitly (selectinload). passive_deletes leaves ON DELETE to
    # the database instead of loading children to delete or null them.
    workspaces: Mapped[list["Workspace"]] = relationship(lazy="raise", passive_deletes=True)
    captures: Mapped[list["Capture"]] = relationship(lazy="raise", passive_deletes=True)
    tags: Mapped[list["Tag"]] = relationship(lazy="raise", passive_deletes=True)
    extension_sessions: Mapped[list["ExtensionSession"]] = relationship(
        lazy="raise", passive_deletes=True
    )
    extension_authorization_codes: Mapped[list["ExtensionAuthorizationCode"]] = relationship(
        lazy="raise", passive_deletes=True
    )
