"""cascade user deletes and constrain capture enums

Deleting a Supabase Auth user cascades to `users`, but several foreign keys below it had
no ON DELETE action, so deleting any user with extension sessions, authorization codes or
captures failed. This revision:

- recreates those foreign keys with ON DELETE CASCADE;
- makes deleting an extension session keep its captures and clear only
  `captures.extension_session_id` (PostgreSQL 15+ column-list SET NULL; a plain SET NULL
  would also clear the NOT NULL `user_id` in the composite key);
- adds CHECK constraints for `captures.content_format` and `captures.capture_type`.

Each foreign key is dropped and re-added with the same name, columns and target, so only
its delete action changes. No tables or data are dropped. Adding the CHECK constraints
fails (and the whole revision rolls back) if existing rows hold other values.

Revision ID: f82db8d8e6b3
Revises: b1962f7d4a31
Create Date: 2026-12-01 15:15:20.951589

"""

from collections.abc import Sequence
from typing import NamedTuple

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f82db8d8e6b3"
down_revision: str | Sequence[str] | None = "b1962f7d4a31"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


class ForeignKeyChange(NamedTuple):
    name: str
    source_table: str
    referent_table: str
    local_columns: list[str]
    remote_columns: list[str]
    ondelete: str


# The single-column keys were created unnamed in 1c6d3a791a61, so they carry PostgreSQL's
# default `<table>_<column>_fkey` names. The previous delete action of every key here is
# NO ACTION, which downgrade() restores by recreating them without an ON DELETE clause.
FOREIGN_KEY_CHANGES = [
    ForeignKeyChange("captures_user_id_fkey", "captures", "users", ["user_id"], ["id"], "CASCADE"),
    ForeignKeyChange(
        "extension_sessions_user_id_fkey",
        "extension_sessions",
        "users",
        ["user_id"],
        ["id"],
        "CASCADE",
    ),
    ForeignKeyChange(
        "extension_authorization_codes_user_id_fkey",
        "extension_authorization_codes",
        "users",
        ["user_id"],
        ["id"],
        "CASCADE",
    ),
    ForeignKeyChange(
        "extension_refresh_tokens_session_id_fkey",
        "extension_refresh_tokens",
        "extension_sessions",
        ["session_id"],
        ["id"],
        "CASCADE",
    ),
    ForeignKeyChange(
        "fk_capture_tags_capture_owner",
        "capture_tags",
        "captures",
        ["capture_id", "user_id"],
        ["id", "user_id"],
        "CASCADE",
    ),
    ForeignKeyChange(
        "fk_capture_tags_tag_owner",
        "capture_tags",
        "tags",
        ["tag_id", "user_id"],
        ["id", "user_id"],
        "CASCADE",
    ),
    ForeignKeyChange(
        "fk_captures_extension_session_owner",
        "captures",
        "extension_sessions",
        ["extension_session_id", "user_id"],
        ["id", "user_id"],
        "SET NULL (extension_session_id)",
    ),
]

CHECK_CONSTRAINTS = {
    "ck_captures_content_format": "content_format IN ('text', 'markdown', 'html')",
    "ck_captures_capture_type": "capture_type IN ('page', 'selection', 'note')",
}


def _recreate_foreign_key(change: ForeignKeyChange, ondelete: str | None) -> None:
    op.drop_constraint(change.name, change.source_table, type_="foreignkey")
    op.create_foreign_key(
        change.name,
        change.source_table,
        change.referent_table,
        change.local_columns,
        change.remote_columns,
        ondelete=ondelete,
    )


def upgrade() -> None:
    """Cascade user and session deletes, and constrain capture enum columns."""
    for change in FOREIGN_KEY_CHANGES:
        _recreate_foreign_key(change, change.ondelete)

    for name, condition in CHECK_CONSTRAINTS.items():
        op.create_check_constraint(name, "captures", condition)


def downgrade() -> None:
    """Restore NO ACTION foreign keys and remove the capture enum checks."""
    for name in reversed(CHECK_CONSTRAINTS):
        op.drop_constraint(name, "captures", type_="check")

    for change in reversed(FOREIGN_KEY_CHANGES):
        _recreate_foreign_key(change, None)
