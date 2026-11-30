"""Tests for the workspace row-level security migration."""

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import Mock, call


def _load_migration() -> ModuleType:
    migration_path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "b1962f7d4a31_protect_workspace_reads_with_rls.py"
    )
    spec = importlib.util.spec_from_file_location("workspace_rls_migration", migration_path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load workspace RLS migration")
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def test_workspace_rls_migration_enables_owner_policy_and_downgrades() -> None:
    migration = _load_migration()
    operations = Mock()
    migration.op = operations

    migration.upgrade()

    assert operations.execute.call_args_list == [
        call("ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY"),
        call(
            """
        CREATE POLICY workspaces_owner_access ON public.workspaces
        FOR ALL TO authenticated
        USING (owner_user_id = (SELECT auth.uid()))
        WITH CHECK (owner_user_id = (SELECT auth.uid()))
        """
        ),
    ]

    migration.downgrade()

    assert operations.execute.call_args_list[-2:] == [
        call("DROP POLICY workspaces_owner_access ON public.workspaces"),
        call("ALTER TABLE public.workspaces DISABLE ROW LEVEL SECURITY"),
    ]


def test_workspace_rls_migration_follows_current_head() -> None:
    migration = _load_migration()

    assert migration.revision == "b1962f7d4a31"
    assert migration.down_revision == "8cf352481eb7"
