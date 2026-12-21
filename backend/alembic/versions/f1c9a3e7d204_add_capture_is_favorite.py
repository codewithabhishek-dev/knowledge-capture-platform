"""add captures.is_favorite

Lets a user star captures; the website lists them on its Favorites page. NOT NULL with a
constant default, so existing captures become non-favourites without a table rewrite on
PostgreSQL 11+. No index: the Favorites list is already narrowed by user_id and is small.

Revision ID: f1c9a3e7d204
Revises: e5b8d2f4a6c1
Create Date: 2026-12-21 14:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f1c9a3e7d204"
down_revision: str | Sequence[str] | None = "e5b8d2f4a6c1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "captures",
        sa.Column("is_favorite", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("captures", "is_favorite")
