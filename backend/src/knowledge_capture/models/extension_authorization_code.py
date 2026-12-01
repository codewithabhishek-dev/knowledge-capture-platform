"""Extension authorization code model."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from knowledge_capture.db.session import Base


class ExtensionAuthorizationCode(Base):
    __tablename__ = "extension_authorization_codes"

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
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    redirect_uri: Mapped[str] = mapped_column(Text, nullable=False)
    code_challenge: Mapped[str] = mapped_column(String(128), nullable=False)
    code_challenge_method: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        server_default="S256",
    )
    scope: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        server_default="capture:write capture:read",
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint("code_hash", name="uq_ext_auth_codes_code_hash"),
        CheckConstraint(
            "code_hash ~ '^[0-9a-f]{64}$'",
            name="ck_ext_auth_codes_code_hash_sha256_hex",
        ),
        CheckConstraint(
            "code_challenge_method = 'S256' AND code_challenge ~ '^[A-Za-z0-9_-]{43}$'",
            name="ck_ext_auth_codes_pkce_s256",
        ),
        CheckConstraint(
            "expires_at > created_at",
            name="ck_ext_auth_codes_expires_after_created",
        ),
        Index("idx_ext_auth_codes_user", "user_id"),
        Index("idx_ext_auth_codes_expires", "expires_at"),
    )
