"""index captures by user and creation time

The capture list and the dashboard summary filter on user_id and deleted_at IS NULL and sort
by created_at. The existing indexes start with workspace_id (or are unique on other columns),
so an unfiltered list had to sort every live capture of the user. This partial index serves
that query in order. Nothing is dropped or rewritten.

Revision ID: d3a7c5e91b24
Revises: c47a9e1d2b60
Create Date: 2026-12-14 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d3a7c5e91b24"
down_revision: str | Sequence[str] | None = "c47a9e1d2b60"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX_NAME = "idx_captures_user_created"


def upgrade() -> None:
    op.create_index(
        INDEX_NAME,
        "captures",
        ["user_id", sa.text("created_at DESC"), sa.text("id DESC")],
        unique=False,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index(INDEX_NAME, table_name="captures")
