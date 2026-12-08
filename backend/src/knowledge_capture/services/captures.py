"""Business rules and database operations for captures.

Every query is scoped to the authenticated user's id. A capture owned by someone else, one
that does not exist and one that is soft-deleted are indistinguishable (404), so ids cannot
be probed. Workspace ownership is checked with the workspace service's own helper.
"""

from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import psycopg
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.captures import Capture
from knowledge_capture.schemas.capture import (
    CaptureCreateRequest,
    CaptureResponse,
    CaptureType,
    CaptureUpdateRequest,
    check_source_url_rules,
)
from knowledge_capture.services.users import authenticated_user_id
from knowledge_capture.services.workspaces import (
    CAPTURES_WORKSPACE_CONSTRAINT,
    _owned_workspace,
    _workspace_not_found,
)

# Fields copied from the update request onto the capture as-is.
_PLAIN_UPDATE_FIELDS = (
    "workspace_id",
    "capture_type",
    "content_format",
    "title",
    "content",
    "source_title",
)


async def create_capture(
    db: AsyncSession,
    user: AuthenticatedUser,
    request: CaptureCreateRequest,
) -> tuple[CaptureResponse, bool]:
    """Save a capture; the flag is False when `client_capture_id` matched an earlier one.

    The unique index on (user_id, client_capture_id) is the idempotency guard: the insert
    skips a duplicate atomically, so concurrent retries cannot create two rows, and the
    request that lost the race reads the winner's row once it has committed.
    """
    user_id = authenticated_user_id(user)
    values: dict[str, Any] = {
        # captures.id has no database default.
        "id": uuid4(),
        "user_id": user_id,
        "workspace_id": request.workspace_id,
        "client_capture_id": request.client_capture_id,
        "capture_type": request.capture_type,
        "content_format": request.content_format,
        "title": request.title,
        "content": request.content,
        "source_title": request.source_title,
        **_source_columns(request.source_url),
    }
    if request.captured_at is not None:
        # Otherwise the database default (now) applies.
        values["captured_at"] = request.captured_at

    try:
        async with db.begin():
            await _owned_workspace(db, user_id, request.workspace_id)
            capture = await db.scalar(
                insert(Capture)
                .values(values)
                .on_conflict_do_nothing(index_elements=[Capture.user_id, Capture.client_capture_id])
                .returning(Capture)
            )
            created = capture is not None
            if capture is None:
                capture = await _existing_by_client_id(db, user_id, request)
    except IntegrityError as exc:
        # The workspace was deleted between the ownership check and the insert.
        if _violated_constraint(exc) == CAPTURES_WORKSPACE_CONSTRAINT:
            raise _workspace_not_found() from exc
        raise

    return CaptureResponse.model_validate(capture), created


async def list_captures(
    db: AsyncSession,
    user: AuthenticatedUser,
    limit: int,
    offset: int,
    workspace_id: UUID | None = None,
    capture_type: CaptureType | None = None,
) -> list[CaptureResponse]:
    user_id = authenticated_user_id(user)
    query = select(Capture).where(Capture.user_id == user_id, Capture.deleted_at.is_(None))
    if workspace_id is not None:
        await _owned_workspace(db, user_id, workspace_id)
        query = query.where(Capture.workspace_id == workspace_id)
    if capture_type is not None:
        query = query.where(Capture.capture_type == capture_type)

    # One query, no relationships loaded. id breaks ties so pages stay stable.
    captures = await db.scalars(
        query.order_by(Capture.created_at.desc(), Capture.id.desc()).limit(limit).offset(offset)
    )
    return [CaptureResponse.model_validate(capture) for capture in captures]


async def get_capture(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
) -> CaptureResponse:
    capture = await _owned_capture(db, authenticated_user_id(user), capture_id)
    return CaptureResponse.model_validate(capture)


async def update_capture(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
    request: CaptureUpdateRequest,
) -> CaptureResponse:
    user_id = authenticated_user_id(user)
    changes = request.model_dump(exclude_unset=True)

    try:
        async with db.begin():
            capture = await _owned_capture(db, user_id, capture_id, lock=True)
            if "workspace_id" in changes and changes["workspace_id"] != capture.workspace_id:
                await _owned_workspace(db, user_id, changes["workspace_id"])
            for field in _PLAIN_UPDATE_FIELDS:
                if field in changes:
                    setattr(capture, field, changes[field])
            if "source_url" in changes:
                for column, value in _source_columns(changes["source_url"]).items():
                    setattr(capture, column, value)
            _check_source_url_rules(capture)
            await db.flush()
            # Reload updated_at, which the database sets on update.
            await db.refresh(capture)
    except IntegrityError as exc:
        # The target workspace was deleted between the ownership check and the update.
        if _violated_constraint(exc) == CAPTURES_WORKSPACE_CONSTRAINT:
            raise _workspace_not_found() from exc
        raise

    return CaptureResponse.model_validate(capture)


async def delete_capture(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
) -> None:
    """Soft-delete an owned capture. The row is kept; deleting it again is a 404."""
    async with db.begin():
        capture = await _owned_capture(db, authenticated_user_id(user), capture_id, lock=True)
        capture.deleted_at = datetime.now(UTC)


async def _owned_capture(
    db: AsyncSession, user_id: UUID, capture_id: UUID, *, lock: bool = False
) -> Capture:
    query = select(Capture).where(
        Capture.id == capture_id,
        Capture.user_id == user_id,
        Capture.deleted_at.is_(None),
    )
    if lock:
        # Serializes concurrent updates/deletes so one cannot overwrite the other unseen.
        query = query.with_for_update()
    capture = await db.scalar(query)
    if capture is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Capture not found")
    return capture


async def _existing_by_client_id(
    db: AsyncSession, user_id: UUID, request: CaptureCreateRequest
) -> Capture:
    capture = await db.scalar(
        select(Capture).where(
            Capture.user_id == user_id,
            Capture.client_capture_id == request.client_capture_id,
        )
    )
    if capture is None:
        # The insert only skips on a conflict, so the conflicting row must be visible.
        raise RuntimeError("Capture conflict without a matching row")
    if capture.deleted_at is not None:
        # Do not resurrect or return a deleted capture; the client must use a new key.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A capture with this client_capture_id was deleted",
        )
    return capture


def _check_source_url_rules(capture: Capture) -> None:
    try:
        check_source_url_rules(capture.capture_type, capture.source_url)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc


def _source_columns(source_url: str | None) -> dict[str, str | None]:
    """Derive the stored URL columns; clients never supply the normalized form or domain."""
    if source_url is None:
        return {"source_url": None, "source_url_normalized": None, "source_domain": None}
    parts = urlsplit(source_url)
    # The schema guarantees an http(s) URL with a host. Normalizing lowercases the scheme and
    # host and drops the fragment so the same page matches regardless of #anchor.
    host = (parts.hostname or "").lower()
    port = f":{parts.port}" if parts.port else ""
    query = f"?{parts.query}" if parts.query else ""
    return {
        "source_url": source_url,
        "source_url_normalized": f"{parts.scheme.lower()}://{host}{port}{parts.path}{query}",
        # source_domain is String(255), the maximum length of a DNS name.
        "source_domain": host[:255],
    }


def _violated_constraint(exc: IntegrityError) -> str | None:
    return exc.orig.diag.constraint_name if isinstance(exc.orig, psycopg.Error) else None
