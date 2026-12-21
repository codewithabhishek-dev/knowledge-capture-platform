"""add tags.is_favorite

Lets a user star tags so the website can pin them. NOT NULL with a constant default, so existing
tags become non-favourites without a table rewrite on PostgreSQL 11+.

Revision ID: e5b8d2f4a6c1
Revises: d3a7c5e91b24
Create Date: 2026-12-21 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e5b8d2f4a6c1"
down_revision: str | Sequence[str] | None = "d3a7c5e91b24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tags",
        sa.Column("is_favorite", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("tags", "is_favorite")
