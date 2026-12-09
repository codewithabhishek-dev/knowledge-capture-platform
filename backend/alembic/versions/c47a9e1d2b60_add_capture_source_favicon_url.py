"""add captures.source_favicon_url

Stores the favicon URL a client found on the captured page, so the library can show the
website's icon. The column is nullable and has no default: every existing capture keeps
working with NULL, and clients may omit the value. A CHECK constraint keeps only http(s)
URLs in the column (the API validates the same rule). Nothing is dropped or rewritten, and
the server never fetches the URL.

Revision ID: c47a9e1d2b60
Revises: f82db8d8e6b3
Create Date: 2026-12-09 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c47a9e1d2b60"
down_revision: str | Sequence[str] | None = "f82db8d8e6b3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CONSTRAINT_NAME = "ck_captures_source_favicon_url_http"


def upgrade() -> None:
    op.add_column("captures", sa.Column("source_favicon_url", sa.Text(), nullable=True))
    op.create_check_constraint(
        CONSTRAINT_NAME,
        "captures",
        "source_favicon_url IS NULL OR source_favicon_url ~* '^https?://'",
    )


def downgrade() -> None:
    op.drop_constraint(CONSTRAINT_NAME, "captures", type_="check")
    op.drop_column("captures", "source_favicon_url")
