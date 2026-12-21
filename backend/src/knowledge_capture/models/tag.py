from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base

if TYPE_CHECKING:
    from knowledge_capture.models.captures import Capture


class Tag(Base):
    __tablename__ = "tags"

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

    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    # Starred by the user; favourites are pinned in the website's tag lists.
    is_favorite: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # Read-only for the same reason as Capture.tags.
    captures: Mapped[list["Capture"]] = relationship(
        secondary="capture_tags",
        primaryjoin="Tag.id == foreign(CaptureTag.tag_id)",
        secondaryjoin="Capture.id == foreign(CaptureTag.capture_id)",
        viewonly=True,
        lazy="raise",
    )

    __table_args__ = (
        Index(
            "uq_tags_id_user",
            "id",
            "user_id",
            unique=True,
        ),
        Index(
            "uq_tags_user_name_ci",
            "user_id",
            text("lower(name)"),
            unique=True,
        ),
    )
