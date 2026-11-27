"""Tests for SQLAlchemy model registration and database relationships."""

import knowledge_capture.models  # noqa: F401
from knowledge_capture.db.session import Base


def test_application_tables_are_registered() -> None:
    assert {
        table.name
        for table in Base.metadata.tables.values()
        if table.schema is None
    } == {
        "users",
        "extension_authorization_codes",
        "extension_sessions",
        "extension_refresh_tokens",
        "workspaces",
        "captures",
        "tags",
        "capture_tags",
    }


def test_supabase_auth_reference_is_uuid_and_cascades() -> None:
    users = Base.metadata.tables["users"]
    auth_users = Base.metadata.tables["auth.users"]
    user_id = users.c.id

    assert user_id.type.python_type.__name__ == "UUID"
    assert auth_users.c.id.type.python_type.__name__ == "UUID"
    auth_fk = next(iter(user_id.foreign_keys))
    assert auth_fk.target_fullname == "auth.users.id"
    assert auth_fk.ondelete == "CASCADE"


def test_required_single_column_foreign_keys() -> None:
    expected_foreign_keys = {
        "extension_authorization_codes": ("user_id", "users.id"),
        "extension_sessions": ("user_id", "users.id"),
        "extension_refresh_tokens": ("session_id", "extension_sessions.id"),
        "workspaces": ("owner_user_id", "users.id"),
        "captures": ("user_id", "users.id"),
    }

    for table_name, (local_column, target) in expected_foreign_keys.items():
        table = Base.metadata.tables[table_name]
        assert any(
            len(constraint.elements) == 1
            and constraint.elements[0].parent.name == local_column
            and constraint.elements[0].target_fullname == target
            for constraint in table.foreign_key_constraints
        )


def test_composite_foreign_keys_and_capture_tag_primary_key() -> None:
    expected_foreign_keys = {
        "extension_refresh_tokens": {
            (
                ("replaced_by_id", "session_id"),
                ("extension_refresh_tokens.id", "extension_refresh_tokens.session_id"),
            )
        },
        "captures": {
            (
                ("workspace_id", "user_id"),
                ("workspaces.id", "workspaces.owner_user_id"),
            ),
            (
                ("extension_session_id", "user_id"),
                ("extension_sessions.id", "extension_sessions.user_id"),
            ),
        },
        "capture_tags": {
            (
                ("capture_id", "user_id"),
                ("captures.id", "captures.user_id"),
            ),
            (
                ("tag_id", "user_id"),
                ("tags.id", "tags.user_id"),
            ),
        },
    }

    for table_name, expected in expected_foreign_keys.items():
        table = Base.metadata.tables[table_name]
        actual = {
            (
                tuple(element.parent.name for element in constraint.elements),
                tuple(element.target_fullname for element in constraint.elements),
            )
            for constraint in table.foreign_key_constraints
            if len(constraint.elements) > 1
        }
        assert actual == expected

    capture_tags = Base.metadata.tables["capture_tags"]
    assert all(len(constraint.elements) == 2 for constraint in capture_tags.foreign_key_constraints)
    assert tuple(column.name for column in capture_tags.primary_key.columns) == (
        "capture_id",
        "tag_id",
    )
