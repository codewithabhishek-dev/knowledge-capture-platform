"""Tests for the cascade-delete and capture CHECK constraint migration."""

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import Mock, call


def _load_migration() -> ModuleType:
    migration_path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "f82db8d8e6b3_cascade_user_deletes_and_constrain_.py"
    )
    spec = importlib.util.spec_from_file_location("delete_rules_migration", migration_path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load delete rules migration")
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


EXPECTED_FOREIGN_KEYS = [
    ("captures_user_id_fkey", "captures", "users", ["user_id"], ["id"], "CASCADE"),
    (
        "extension_sessions_user_id_fkey",
        "extension_sessions",
        "users",
        ["user_id"],
        ["id"],
        "CASCADE",
    ),
    (
        "extension_authorization_codes_user_id_fkey",
        "extension_authorization_codes",
        "users",
        ["user_id"],
        ["id"],
        "CASCADE",
    ),
    (
        "extension_refresh_tokens_session_id_fkey",
        "extension_refresh_tokens",
        "extension_sessions",
        ["session_id"],
        ["id"],
        "CASCADE",
    ),
    (
        "fk_capture_tags_capture_owner",
        "capture_tags",
        "captures",
        ["capture_id", "user_id"],
        ["id", "user_id"],
        "CASCADE",
    ),
    (
        "fk_capture_tags_tag_owner",
        "capture_tags",
        "tags",
        ["tag_id", "user_id"],
        ["id", "user_id"],
        "CASCADE",
    ),
    (
        "fk_captures_extension_session_owner",
        "captures",
        "extension_sessions",
        ["extension_session_id", "user_id"],
        ["id", "user_id"],
        "SET NULL (extension_session_id)",
    ),
]

EXPECTED_CHECKS = [
    call(
        "ck_captures_content_format",
        "captures",
        "content_format IN ('text', 'markdown', 'html')",
    ),
    call(
        "ck_captures_capture_type",
        "captures",
        "capture_type IN ('page', 'selection', 'note')",
    ),
]


def test_upgrade_recreates_foreign_keys_with_delete_actions_and_adds_checks() -> None:
    migration = _load_migration()
    operations = Mock()
    migration.op = operations

    migration.upgrade()

    assert operations.drop_constraint.call_args_list == [
        call(name, table, type_="foreignkey") for name, table, *_ in EXPECTED_FOREIGN_KEYS
    ]
    assert operations.create_foreign_key.call_args_list == [
        call(name, table, referent, local, remote, ondelete=ondelete)
        for name, table, referent, local, remote, ondelete in EXPECTED_FOREIGN_KEYS
    ]
    assert operations.create_check_constraint.call_args_list == EXPECTED_CHECKS
    # Only constraints change: no table or column is dropped, created or altered.
    called = {name for name, *_ in operations.method_calls}
    assert called == {"drop_constraint", "create_foreign_key", "create_check_constraint"}


def test_downgrade_restores_no_action_foreign_keys_and_drops_checks() -> None:
    migration = _load_migration()
    operations = Mock()
    migration.op = operations

    migration.downgrade()

    restored = list(reversed(EXPECTED_FOREIGN_KEYS))
    assert operations.drop_constraint.call_args_list == [
        call("ck_captures_capture_type", "captures", type_="check"),
        call("ck_captures_content_format", "captures", type_="check"),
        *(call(name, table, type_="foreignkey") for name, table, *_ in restored),
    ]
    assert operations.create_foreign_key.call_args_list == [
        call(name, table, referent, local, remote, ondelete=None)
        for name, table, referent, local, remote, _ in restored
    ]
    operations.create_check_constraint.assert_not_called()


def test_delete_rules_migration_follows_workspace_rls() -> None:
    migration = _load_migration()

    assert migration.revision == "f82db8d8e6b3"
    assert migration.down_revision == "b1962f7d4a31"
