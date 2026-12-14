"""Business rules and database operations for workspaces.

Every query is scoped to the authenticated user's id. A workspace owned by someone else is
indistinguishable from one that does not exist (404), so ids cannot be probed.
"""

from uuid import UUID

import psycopg
from fastapi import HTTPException, status
from sqlalchemy import delete, exists, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.captures import Capture
from knowledge_capture.models.users import User
from knowledge_capture.models.workspace import Workspace
from knowledge_capture.schemas.workspace import (
    WorkspaceCreateRequest,
    WorkspaceResponse,
    WorkspaceUpdateRequest,
)
from knowledge_capture.services.users import authenticated_user_id, ensure_user_row

# Constraint names from the Alembic migrations; the database is the source of truth for
# these rules, so they are not re-checked with a racy query first.
UNIQUE_NAME_CONSTRAINT = "uq_workspaces_owner_name_ci"
ONE_DEFAULT_CONSTRAINT = "uq_workspaces_one_default"
CAPTURES_WORKSPACE_CONSTRAINT = "fk_captures_workspace_owner"

# Name of the workspace created for a user who has none, so saving never needs setup first.
DEFAULT_WORKSPACE_NAME = "Default"


async def create_workspace(
    db: AsyncSession,
    user: AuthenticatedUser,
    request: WorkspaceCreateRequest,
) -> WorkspaceResponse:
    user_id = authenticated_user_id(user)
    workspace = Workspace(
        owner_user_id=user_id,
        name=request.name,
        description=request.description,
    )

    try:
        # begin() starts a transaction and commits it at the end if no errors occur.
        async with db.begin():
            await ensure_user_row(db, user_id)
            await _lock_user_workspaces(db, user_id)
            # A user's first workspace (more precisely: any created while they have no
            # default) becomes their default; an existing default is never replaced.
            workspace.is_default = not await _has_default_workspace(db, user_id)
            db.add(workspace)  # db.add add the object to the session
            await db.flush()  # db.flush() Only if you need generated ID before commit
            # Load server defaults (id, timestamps) before the response is built.
            await db.refresh(workspace)
    except IntegrityError as exc:
        if (conflict := _known_conflict(exc)) is None:
            raise
        raise conflict from exc

    return WorkspaceResponse.model_validate(workspace)


async def list_workspaces(
    db: AsyncSession,
    user: AuthenticatedUser,
    limit: int,
    offset: int,
) -> list[WorkspaceResponse]:
    """A page of the user's workspaces; a user with none gets a default one first.

    The website and the browser extension both read this list before saving, so creating the
    default here means a new user (or one who never opened the website) can save at once.
    """
    user_id = authenticated_user_id(user)
    page = await _workspace_page(db, user_id, limit, offset)
    if not page and offset == 0:
        # End the read transaction that the query above started: the create owns its own.
        await db.rollback()
        await _ensure_default_workspace(db, user_id)
        page = await _workspace_page(db, user_id, limit, offset)
    return [WorkspaceResponse.model_validate(workspace) for workspace in page]


async def _workspace_page(
    db: AsyncSession, user_id: UUID, limit: int, offset: int
) -> list[Workspace]:
    workspaces = await db.scalars(
        select(Workspace)
        .where(Workspace.owner_user_id == user_id)
        # id breaks ties so pages stay stable when timestamps are equal.
        .order_by(Workspace.created_at.desc(), Workspace.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(workspaces)


async def _ensure_default_workspace(db: AsyncSession, user_id: UUID) -> None:
    """Create the user's default workspace unless one appeared meanwhile.

    Concurrent first requests (website and extension) serialize on the user lock, and the
    second finds the workspace the first created.
    """
    async with db.begin():
        await ensure_user_row(db, user_id)
        await _lock_user_workspaces(db, user_id)
        has_any = await db.scalar(select(exists().where(Workspace.owner_user_id == user_id)))
        if not has_any:
            db.add(Workspace(owner_user_id=user_id, name=DEFAULT_WORKSPACE_NAME, is_default=True))


async def get_workspace(
    db: AsyncSession,
    user: AuthenticatedUser,
    workspace_id: UUID,
) -> WorkspaceResponse:
    workspace = await _owned_workspace(db, authenticated_user_id(user), workspace_id)
    return WorkspaceResponse.model_validate(workspace)


async def update_workspace(
    db: AsyncSession,
    user: AuthenticatedUser,
    workspace_id: UUID,
    request: WorkspaceUpdateRequest,
) -> WorkspaceResponse:
    user_id = authenticated_user_id(user)
    changes = request.model_dump(exclude_unset=True)

    try:
        async with db.begin():
            workspace = await _owned_workspace(db, user_id, workspace_id)
            if "name" in changes:
                workspace.name = changes["name"]
            if "description" in changes:
                workspace.description = changes["description"]
            await db.flush()
            # Reload updated_at, which the database sets on update.
            await db.refresh(workspace)
    except IntegrityError as exc:
        if (conflict := _known_conflict(exc)) is None:
            raise
        raise conflict from exc

    return WorkspaceResponse.model_validate(workspace)


async def delete_workspace(
    db: AsyncSession,
    user: AuthenticatedUser,
    workspace_id: UUID,
) -> None:
    """Delete an owned workspace; deleting the default promotes the oldest remaining one.

    The user's only workspace cannot be deleted, so they always have somewhere to save.
    """
    user_id = authenticated_user_id(user)

    try:
        async with db.begin():
            await _lock_user_workspaces(db, user_id)
            workspace = await _owned_workspace(db, user_id, workspace_id)
            has_another = await db.scalar(
                select(
                    exists().where(Workspace.owner_user_id == user_id, Workspace.id != workspace.id)
                )
            )
            if not has_another:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="You cannot delete your only workspace",
                )
            was_default = workspace.is_default
            # Soft-deleted captures are invisible to the user, so they must not keep the
            # workspace alive: purge them (their tag links cascade). Live captures are left
            # alone and still block the delete below with a 409.
            await db.execute(
                delete(Capture).where(
                    Capture.workspace_id == workspace.id,
                    Capture.user_id == user_id,
                    Capture.deleted_at.is_not(None),
                )
            )
            # Delete before promoting: uq_workspaces_one_default is not deferrable, so the
            # old default must be gone first, and a delete blocked by captures (409) fails
            # here, before anything is promoted. The transaction makes both steps atomic.
            deleted_id = await db.scalar(
                delete(Workspace)
                .where(Workspace.id == workspace.id, Workspace.owner_user_id == user_id)
                .returning(Workspace.id)
            )
            if deleted_id is None:
                # Unreachable while the user lock is held; never report a delete that did
                # not happen, and never promote after it.
                raise _workspace_not_found()
            if was_default:
                await _promote_oldest_workspace(db, user_id)
    except IntegrityError as exc:
        if (conflict := _known_conflict(exc)) is None:
            raise
        raise conflict from exc


async def _lock_user_workspaces(db: AsyncSession, user_id: UUID) -> None:
    """Serialize a user's workspace creates and deletes until the transaction ends.

    Both read which workspace is the default before changing it. Without the lock, two
    concurrent first creates could both see "no default" (one then fails on
    uq_workspaces_one_default), and deleting the default could miss a workspace being
    created concurrently, leaving the user with workspaces but no default.
    FOR NO KEY UPDATE (not FOR UPDATE) still lets other transactions insert rows that
    reference this user, which take FOR KEY SHARE locks.
    """
    await db.execute(select(User.id).where(User.id == user_id).with_for_update(key_share=True))


async def _promote_oldest_workspace(db: AsyncSession, user_id: UUID) -> None:
    """Make the user's oldest workspace the default, if they have any left."""
    oldest_id = await db.scalar(
        select(Workspace.id)
        .where(Workspace.owner_user_id == user_id)
        # id breaks ties so the choice is deterministic when timestamps are equal.
        .order_by(Workspace.created_at.asc(), Workspace.id.asc())
        .limit(1)
    )
    if oldest_id is not None:
        await db.execute(
            update(Workspace)
            .where(Workspace.id == oldest_id, Workspace.owner_user_id == user_id)
            .values(is_default=True)
        )


async def _has_default_workspace(db: AsyncSession, user_id: UUID) -> bool:
    has_default = await db.scalar(
        select(exists().where(Workspace.owner_user_id == user_id, Workspace.is_default.is_(True)))
    )
    return bool(has_default)


async def _owned_workspace(db: AsyncSession, user_id: UUID, workspace_id: UUID) -> Workspace:
    workspace = await db.scalar(
        select(Workspace).where(Workspace.id == workspace_id, Workspace.owner_user_id == user_id)
    )
    if workspace is None:
        raise _workspace_not_found()
    return workspace


def _known_conflict(exc: IntegrityError) -> HTTPException | None:
    """Map a known constraint violation to 409; None means the caller re-raises the error."""
    constraint = exc.orig.diag.constraint_name if isinstance(exc.orig, psycopg.Error) else None
    if constraint == UNIQUE_NAME_CONSTRAINT:
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A workspace with this name already exists",
        )
    if constraint == ONE_DEFAULT_CONSTRAINT:
        # Backstop only: _lock_user_workspaces should make this unreachable. Safe to retry.
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Workspace could not be created; please retry",
        )
    if constraint == CAPTURES_WORKSPACE_CONSTRAINT:
        # Live captures are never deleted implicitly (soft-deleted ones are purged first).
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Workspace contains captures and cannot be deleted",
        )
    return None


def _workspace_not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
