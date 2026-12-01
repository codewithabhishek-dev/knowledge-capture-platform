from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base

if TYPE_CHECKING:
    from knowledge_capture.models.captures import Capture


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )

    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    name: Mapped[str] = mapped_column(String(150), nullable=False)

    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    is_default: Mapped[bool] = mapped_column(Boolean, server_default="false", nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Only workspace_id is marked foreign: user_id is written once, by User.captures, and
    # the composite FK fk_captures_workspace_owner enforces that both owners match.
    captures: Mapped[list["Capture"]] = relationship(
        primaryjoin=(
            "and_(Workspace.id == foreign(Capture.workspace_id), "
            "Workspace.owner_user_id == Capture.user_id)"
        ),
        lazy="raise",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("uq_workspaces_id_owner", "id", "owner_user_id", unique=True),
        Index("uq_workspaces_owner_name_ci", "owner_user_id", text("lower(name)"), unique=True),
        Index(
            "uq_workspaces_one_default",
            "owner_user_id",
            unique=True,
            postgresql_where=is_default.is_(True),
        ),
    )
