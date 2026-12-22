"""The squashed baseline is the only migration: one head, no parent, RLS on workspaces."""

import importlib.util
from pathlib import Path
from unittest.mock import patch

import sqlalchemy as sa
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


def test_every_foreign_key_points_at_a_key_that_already_exists() -> None:
    """Regression: PostgreSQL rejects a foreign key whose target has no primary key or unique
    index yet (a self-referencing key inside CREATE TABLE did, which broke `alembic upgrade`)."""
    available: dict[str, set[frozenset[str]]] = {}
    problems: list[str] = []

    def require(source: str, name: object, target: str, columns: list[str]) -> None:
        if target.startswith("auth."):  # owned by Supabase, always present
            return
        if frozenset(columns) not in available.get(target, set()):
            problems.append(f"{source}: {name} -> {target}{columns}")

    class RecordingOp:
        def create_table(self, name: str, *items: object, **_: object) -> None:
            keys = available.setdefault(name, set())
            for item in items:
                if isinstance(item, sa.PrimaryKeyConstraint | sa.UniqueConstraint):
                    keys.add(frozenset(item._pending_colargs))
            for item in items:
                if isinstance(item, sa.ForeignKeyConstraint):
                    refs = [element._colspec for element in item.elements]
                    target = refs[0].rsplit(".", 1)[0]
                    require(name, item.name or refs, target, [r.rsplit(".", 1)[1] for r in refs])

        def create_index(
            self, _name: str, table: str, columns: list[object], unique: bool = False, **kw: object
        ) -> None:
            plain = all(isinstance(column, str) for column in columns)
            if unique and plain and "postgresql_where" not in kw:
                available.setdefault(table, set()).add(frozenset(columns))  # type: ignore[arg-type]

        def create_foreign_key(
            self, name: str, source: str, target: str, _local: list[str], remote: list[str]
        ) -> None:
            require(source, name, target, remote)

        def execute(self, *_: object) -> None:
            return None

    module = _load_baseline()
    with patch.object(module, "op", RecordingOp()):
        module.upgrade()
    assert problems == []
