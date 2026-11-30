"""Tests for the extension authorization code migration."""

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import Mock, call

import pytest


def _load_migration() -> ModuleType:
    migration_path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "8cf352481eb7_constrain_extension_authorization_codes.py"
    )
    spec = importlib.util.spec_from_file_location("authorization_code_migration", migration_path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load authorization code migration")
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def test_authorization_code_migration_matches_model_constraints(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    migration = _load_migration()
    operations = Mock()
    monkeypatch.setattr(migration, "op", operations)

    migration.upgrade()

    expected_constraints = [
        call(
            "ck_ext_auth_codes_code_hash_sha256_hex",
            "extension_authorization_codes",
            "code_hash ~ '^[0-9a-f]{64}$'",
        ),
        call(
            "ck_ext_auth_codes_pkce_s256",
            "extension_authorization_codes",
            "code_challenge_method = 'S256' AND code_challenge ~ '^[A-Za-z0-9_-]{43}$'",
        ),
        call(
            "ck_ext_auth_codes_expires_after_created",
            "extension_authorization_codes",
            "expires_at > created_at",
        ),
    ]
    assert operations.create_check_constraint.call_args_list == expected_constraints

    migration.downgrade()

    assert operations.drop_constraint.call_args_list == [
        call(
            "ck_ext_auth_codes_expires_after_created",
            "extension_authorization_codes",
            type_="check",
        ),
        call(
            "ck_ext_auth_codes_pkce_s256",
            "extension_authorization_codes",
            type_="check",
        ),
        call(
            "ck_ext_auth_codes_code_hash_sha256_hex",
            "extension_authorization_codes",
            type_="check",
        ),
    ]


def test_authorization_code_migration_follows_current_head() -> None:
    migration = _load_migration()

    assert migration.revision == "8cf352481eb7"
    assert migration.down_revision == "1c6d3a791a61"
