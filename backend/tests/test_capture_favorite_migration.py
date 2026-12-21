"""Tests for the tags.is_favorite migration."""

import importlib.util
from pathlib import Path
from unittest.mock import Mock, call

import pytest


def _load_migration():
    path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "f1c9a3e7d204_add_capture_is_favorite.py"
    )
    spec = importlib.util.spec_from_file_location("capture_favorite_migration", path)
    assert spec is not None and spec.loader is not None
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def test_revision_chain_follows_the_previous_head() -> None:
    assert _load_migration().down_revision == "e5b8d2f4a6c1"


def test_upgrade_adds_a_not_null_column_defaulting_to_false(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    migration = _load_migration()
    op = Mock()
    monkeypatch.setattr(migration, "op", op)

    migration.upgrade()

    assert op.add_column.call_args.args[0] == "captures"
    column = op.add_column.call_args.args[1]
    assert column.name == "is_favorite" and column.nullable is False
    assert str(column.server_default.arg) == "false"


def test_downgrade_drops_the_column(monkeypatch: pytest.MonkeyPatch) -> None:
    migration = _load_migration()
    op = Mock()
    monkeypatch.setattr(migration, "op", op)

    migration.downgrade()

    assert op.mock_calls == [call.drop_column("captures", "is_favorite")]
