"""Tests for the captures.source_favicon_url migration."""

import importlib.util
from pathlib import Path
from unittest.mock import Mock, call

import pytest


def _load_migration():
    path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "c47a9e1d2b60_add_capture_source_favicon_url.py"
    )
    spec = importlib.util.spec_from_file_location("favicon_migration", path)
    assert spec is not None and spec.loader is not None
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def test_revision_chain_follows_the_previous_head() -> None:
    migration = _load_migration()
    assert migration.down_revision == "f82db8d8e6b3"


def test_upgrade_adds_a_nullable_column_and_an_http_check(monkeypatch: pytest.MonkeyPatch) -> None:
    migration = _load_migration()
    op = Mock()
    monkeypatch.setattr(migration, "op", op)

    migration.upgrade()

    column = op.add_column.call_args.args[1]
    assert op.add_column.call_args.args[0] == "captures"
    assert column.name == "source_favicon_url" and column.nullable is True
    assert column.server_default is None  # existing rows stay NULL
    assert op.create_check_constraint.call_args == call(
        "ck_captures_source_favicon_url_http",
        "captures",
        "source_favicon_url IS NULL OR source_favicon_url ~* '^https?://'",
    )


def test_downgrade_drops_the_check_then_the_column(monkeypatch: pytest.MonkeyPatch) -> None:
    migration = _load_migration()
    op = Mock()
    monkeypatch.setattr(migration, "op", op)

    migration.downgrade()

    assert op.mock_calls == [
        call.drop_constraint("ck_captures_source_favicon_url_http", "captures", type_="check"),
        call.drop_column("captures", "source_favicon_url"),
    ]
