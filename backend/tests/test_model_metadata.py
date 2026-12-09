"""Tests for SQLAlchemy model registration and database relationships."""

import warnings

import pytest
from sqlalchemy import CheckConstraint, UniqueConstraint, inspect
from sqlalchemy.orm import RelationshipDirection, configure_mappers

import knowledge_capture.models  # noqa: F401
from knowledge_capture.db.session import Base
from knowledge_capture.models import (
    Capture,
    ExtensionRefreshToken,
    ExtensionSession,
    Tag,
    User,
    Workspace,
)


def test_authorization_code_constraints() -> None:
    table = Base.metadata.tables["extension_authorization_codes"]

    assert table.c.code_hash.type.length == 64
    assert table.c.consumed_at.nullable
    assert any(
        isinstance(constraint, UniqueConstraint)
        and tuple(constraint.columns.keys()) == ("code_hash",)
        for constraint in table.constraints
    )

    checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert checks == {
        "ck_ext_auth_codes_code_hash_sha256_hex": "code_hash ~ '^[0-9a-f]{64}$'",
        "ck_ext_auth_codes_pkce_s256": (
            "code_challenge_method = 'S256' AND code_challenge ~ '^[A-Za-z0-9_-]{43}$'"
        ),
        "ck_ext_auth_codes_expires_after_created": "expires_at > created_at",
    }


def test_application_tables_are_registered() -> None:
    assert {table.name for table in Base.metadata.tables.values() if table.schema is None} == {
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


def test_mappers_configure_without_overlap_warnings() -> None:
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        configure_mappers()


@pytest.mark.parametrize(
    ("model", "name", "direction", "written_column"),
    [
        (User, "workspaces", RelationshipDirection.ONETOMANY, "owner_user_id"),
        (User, "captures", RelationshipDirection.ONETOMANY, "user_id"),
        (User, "tags", RelationshipDirection.ONETOMANY, "user_id"),
        (User, "extension_sessions", RelationshipDirection.ONETOMANY, "user_id"),
        (User, "extension_authorization_codes", RelationshipDirection.ONETOMANY, "user_id"),
        (Workspace, "captures", RelationshipDirection.ONETOMANY, "workspace_id"),
        (ExtensionSession, "refresh_tokens", RelationshipDirection.ONETOMANY, "session_id"),
        (ExtensionSession, "captures", RelationshipDirection.ONETOMANY, "extension_session_id"),
        (ExtensionRefreshToken, "replaced_by", RelationshipDirection.MANYTOONE, "replaced_by_id"),
    ],
)
def test_relationship_writes_only_its_own_key(
    model: type[Base], name: str, direction: RelationshipDirection, written_column: str
) -> None:
    relationship = inspect(model).relationships[name]

    assert relationship.direction is direction
    # Composite-key relationships must not also write user_id/session_id; one owner column
    # written by two relationships is what SQLAlchemy's overlap warnings guard against.
    assert [target.name for _, target in relationship.synchronize_pairs] == [written_column]
    assert relationship.lazy == "raise"


@pytest.mark.parametrize(
    ("relationship_name", "owner_columns"),
    [
        ((Workspace, "captures"), {"owner_user_id"}),
        ((ExtensionSession, "captures"), {"user_id"}),
        ((ExtensionRefreshToken, "replaced_by"), {"session_id"}),
    ],
)
def test_composite_relationships_join_on_owner_column(
    relationship_name: tuple[type[Base], str], owner_columns: set[str]
) -> None:
    model, name = relationship_name
    relationship = inspect(model).relationships[name]
    joined_columns = {column.name for column in relationship.local_columns}

    assert owner_columns <= joined_columns


def test_capture_tag_links_are_read_only() -> None:
    for model, name in ((Capture, "tags"), (Tag, "captures")):
        relationship = inspect(model).relationships[name]
        assert relationship.direction is RelationshipDirection.MANYTOMANY
        assert relationship.secondary is Base.metadata.tables["capture_tags"]
        assert relationship.viewonly


def _foreign_key_ondelete(table_name: str, local_columns: tuple[str, ...]) -> str | None:
    table = Base.metadata.tables[table_name]
    constraint = next(
        constraint
        for constraint in table.foreign_key_constraints
        if tuple(constraint.column_keys) == local_columns
    )
    return constraint.ondelete


@pytest.mark.parametrize(
    ("table_name", "local_columns", "ondelete"),
    [
        ("users", ("id",), "CASCADE"),
        ("workspaces", ("owner_user_id",), "CASCADE"),
        ("captures", ("user_id",), "CASCADE"),
        ("tags", ("user_id",), "CASCADE"),
        ("extension_sessions", ("user_id",), "CASCADE"),
        ("extension_authorization_codes", ("user_id",), "CASCADE"),
        ("extension_refresh_tokens", ("session_id",), "CASCADE"),
        ("capture_tags", ("capture_id", "user_id"), "CASCADE"),
        ("capture_tags", ("tag_id", "user_id"), "CASCADE"),
        ("captures", ("extension_session_id", "user_id"), "SET NULL (extension_session_id)"),
        # Deliberately unchanged: a workspace that still has captures cannot be deleted,
        # and a rotated token's replacement is removed with its whole session.
        ("captures", ("workspace_id", "user_id"), None),
        ("extension_refresh_tokens", ("replaced_by_id", "session_id"), None),
    ],
)
def test_foreign_key_delete_actions(
    table_name: str, local_columns: tuple[str, ...], ondelete: str | None
) -> None:
    assert _foreign_key_ondelete(table_name, local_columns) == ondelete


def test_capture_check_constraints() -> None:
    table = Base.metadata.tables["captures"]
    checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert checks == {
        "ck_captures_content_format": "content_format IN ('text', 'markdown', 'html')",
        "ck_captures_capture_type": "capture_type IN ('page', 'selection', 'note')",
        "ck_captures_source_favicon_url_http": (
            "source_favicon_url IS NULL OR source_favicon_url ~* '^https?://'"
        ),
    }
