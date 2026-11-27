"""Capture model for knowledge capture platform."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Computed,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from knowledge_capture.db.session import Base


class Capture(Base):
    __tablename__ = "captures"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )

    workspace_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=False,
    )

    extension_session_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )

    client_capture_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
    )

    title: Mapped[str] = mapped_column(Text, nullable=False)

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    content_format: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        server_default="text",
    )

    capture_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        server_default="page",
    )

    source_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    source_url_normalized: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    source_domain: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    source_title: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    search_vector: Mapped[TSVECTOR] = mapped_column(
        TSVECTOR,
        Computed(
            "setweight(to_tsvector('english', coalesce(title, '')), 'A') || "
            "setweight(to_tsvector('english', coalesce(content, '')), 'B')",
            persisted=True,
        ),
    )

    captured_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    __table_args__ = (
        # Composite foreign keys
        ForeignKeyConstraint(
            ["workspace_id", "user_id"],
            ["workspaces.id", "workspaces.owner_user_id"],
            name="fk_captures_workspace_owner",
        ),
        ForeignKeyConstraint(
            ["extension_session_id", "user_id"],
            ["extension_sessions.id", "extension_sessions.user_id"],
            name="fk_captures_extension_session_owner",
        ),
        # Unique indexes
        Index(
            "uq_captures_id_user",
            "id",
            "user_id",
            unique=True,
        ),
        Index(
            "uq_captures_user_client_id",
            "user_id",
            "client_capture_id",
            unique=True,
        ),
        # Partial indexes
        Index(
            "idx_captures_workspace_created",
            "workspace_id",
            "created_at",
            "id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_captures_user_url",
            "user_id",
            "source_url_normalized",
            postgresql_where=text("deleted_at IS NULL AND source_url_normalized IS NOT NULL"),
        ),
        Index(
            "idx_captures_search",
            "search_vector",
            postgresql_using="gin",
        ),
        Index(
            "idx_captures_session",
            "extension_session_id",
            postgresql_where="extension_session_id IS NOT NULL",
        ),
    )
