"""Tests for the captures (user_id, created_at) index migration."""

import importlib.util
from pathlib import Path
from unittest.mock import Mock

import pytest


def _load_migration():
    path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "d3a7c5e91b24_index_captures_by_user_and_created_at.py"
    )
    spec = importlib.util.spec_from_file_location("user_created_index_migration", path)
    assert spec is not None and spec.loader is not None
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def test_revision_chain_follows_the_previous_head() -> None:
    assert _load_migration().down_revision == "c47a9e1d2b60"


def test_upgrade_creates_a_partial_index_and_downgrade_drops_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    migration = _load_migration()
    op = Mock()
    monkeypatch.setattr(migration, "op", op)

    migration.upgrade()
    args = op.create_index.call_args
    assert args.args[:2] == ("idx_captures_user_created", "captures")
    assert str(args.kwargs["postgresql_where"]) == "deleted_at IS NULL"

    migration.downgrade()
    op.drop_index.assert_called_once_with("idx_captures_user_created", table_name="captures")
