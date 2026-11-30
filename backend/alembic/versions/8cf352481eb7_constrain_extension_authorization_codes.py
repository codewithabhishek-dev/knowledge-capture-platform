"""constrain extension authorization codes

Revision ID: 8cf352481eb7
Revises: 1c6d3a791a61
Create Date: 2026-11-30 12:48:19.619262

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "8cf352481eb7"
down_revision: str | Sequence[str] | None = "1c6d3a791a61"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_check_constraint(
        "ck_ext_auth_codes_code_hash_sha256_hex",
        "extension_authorization_codes",
        "code_hash ~ '^[0-9a-f]{64}$'",
    )
    op.create_check_constraint(
        "ck_ext_auth_codes_pkce_s256",
        "extension_authorization_codes",
        "code_challenge_method = 'S256' AND code_challenge ~ '^[A-Za-z0-9_-]{43}$'",
    )
    op.create_check_constraint(
        "ck_ext_auth_codes_expires_after_created",
        "extension_authorization_codes",
        "expires_at > created_at",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        "ck_ext_auth_codes_expires_after_created",
        "extension_authorization_codes",
        type_="check",
    )
    op.drop_constraint(
        "ck_ext_auth_codes_pkce_s256",
        "extension_authorization_codes",
        type_="check",
    )
    op.drop_constraint(
        "ck_ext_auth_codes_code_hash_sha256_hex",
        "extension_authorization_codes",
        type_="check",
    )
