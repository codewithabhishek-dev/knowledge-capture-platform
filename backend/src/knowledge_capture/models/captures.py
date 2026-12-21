"""Capture model for knowledge capture platform."""

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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
from sqlalchemy.orm import Mapped, mapped_column, relationship

from knowledge_capture.db.session import Base

if TYPE_CHECKING:
    from knowledge_capture.models.tag import Tag


class Capture(Base):
    __tablename__ = "captures"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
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

    # The page's declared icon URL as sent by the client. Only stored and linked, never fetched
    # by the server. NULL for notes, older captures, and pages without a usable icon.
    source_favicon_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # Starred by the user; listed on the website's Favorites page.
    is_favorite: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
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

    # Read-only: a capture_tags row also needs user_id, so links are created as explicit
    # CaptureTag rows rather than by appending to this collection.
    tags: Mapped[list["Tag"]] = relationship(
        secondary="capture_tags",
        primaryjoin="Capture.id == foreign(CaptureTag.capture_id)",
        secondaryjoin="Tag.id == foreign(CaptureTag.tag_id)",
        viewonly=True,
        lazy="raise",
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
            # Deleting a session keeps its captures: clear only the session reference,
            # never the NOT NULL user_id that shares this key (PostgreSQL 15+).
            ondelete="SET NULL (extension_session_id)",
        ),
        CheckConstraint(
            "content_format IN ('text', 'markdown', 'html')",
            name="ck_captures_content_format",
        ),
        CheckConstraint(
            "capture_type IN ('page', 'selection', 'note')",
            name="ck_captures_capture_type",
        ),
        CheckConstraint(
            "source_favicon_url IS NULL OR source_favicon_url ~* '^https?://'",
            name="ck_captures_source_favicon_url_http",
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
            "idx_captures_user_created",
            "user_id",
            text("created_at DESC"),
            text("id DESC"),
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
