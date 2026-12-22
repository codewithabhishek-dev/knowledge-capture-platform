"""The squashed baseline is the only migration: one head, no parent, RLS on workspaces."""

import importlib.util
from pathlib import Path
from unittest.mock import patch

from alembic.config import Config
from alembic.script import ScriptDirectory

BACKEND = Path(__file__).resolve().parents[1]
BASELINE = "0001baseline"


def _script_directory() -> ScriptDirectory:
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    return ScriptDirectory.from_config(config)


def _load_baseline():
    path = next((BACKEND / "alembic" / "versions").glob(f"{BASELINE}_*.py"))
    spec = importlib.util.spec_from_file_location("baseline_migration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_baseline_is_the_only_revision_and_the_head() -> None:
    script = _script_directory()
    assert script.get_heads() == [BASELINE]
    assert [revision.revision for revision in script.walk_revisions()] == [BASELINE]
    assert script.get_revision(BASELINE).down_revision is None


def test_upgrade_enables_workspace_rls_and_downgrade_removes_it() -> None:
    module = _load_baseline()
    with patch.object(module, "op") as op:
        module.upgrade()
    statements = [call.args[0] for call in op.execute.call_args_list]
    assert any("ENABLE ROW LEVEL SECURITY" in s for s in statements)
    assert any("CREATE POLICY workspaces_owner_access" in s for s in statements)

    with patch.object(module, "op") as op:
        module.downgrade()
    statements = [call.args[0] for call in op.execute.call_args_list]
    assert any("DROP POLICY workspaces_owner_access" in s for s in statements)
    assert any("DISABLE ROW LEVEL SECURITY" in s for s in statements)
