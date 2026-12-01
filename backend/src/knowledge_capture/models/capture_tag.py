"""CaptureTag model for associating tags with captures."""

from uuid import UUID

from sqlalchemy import ForeignKeyConstraint, Index, PrimaryKeyConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from knowledge_capture.db.session import Base


class CaptureTag(Base):
    __tablename__ = "capture_tags"

    capture_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=False,
    )

    tag_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=False,
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=False,
    )

    __table_args__ = (
        # Composite primary key: (capture_id, tag_id) is the primary key
        PrimaryKeyConstraint("capture_id", "tag_id"),
        # Composite foreign key: capture ownership
        # Local columns: capture_id, user_id
        # Referenced columns: captures.id, captures.user_id
        # Constraint name: fk_capture_tags_capture_owner
        ForeignKeyConstraint(
            ["capture_id", "user_id"],
            ["captures.id", "captures.user_id"],
            name="fk_capture_tags_capture_owner",
            ondelete="CASCADE",
        ),
        # Composite foreign key: tag ownership
        # Local columns: tag_id, user_id
        # Referenced columns: tags.id, tags.user_id
        # Constraint name: fk_capture_tags_tag_owner
        ForeignKeyConstraint(
            ["tag_id", "user_id"],
            ["tags.id", "tags.user_id"],
            name="fk_capture_tags_tag_owner",
            ondelete="CASCADE",
        ),
        # Additional index for retrieving captures associated with a particular tag
        # Name: idx_capture_tags_tag_capture
        # Columns: tag_id, capture_id
        Index(
            "idx_capture_tags_tag_capture",
            "tag_id",
            "capture_id",
        ),
    )
