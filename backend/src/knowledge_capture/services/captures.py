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
from sqlalchemy import Select, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.capture_tag import CaptureTag
from knowledge_capture.models.captures import Capture
from knowledge_capture.models.tag import Tag
from knowledge_capture.schemas.capture import (
    CaptureCreateRequest,
    CaptureListItem,
    CaptureListQuery,
    CaptureResponse,
    CaptureSummary,
    CaptureUpdateRequest,
    WorkspaceCaptureCount,
    check_source_url_rules,
)
from knowledge_capture.schemas.tag import TagResponse
from knowledge_capture.services.tags import tag_not_found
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
    "source_favicon_url",
    "is_favorite",
)


# Newest first is the default; id breaks ties so pages stay stable when timestamps are equal.
# "relevance" adds the rank in front of this (see list_captures).
_SORT_ORDERS: dict[str, list[Any]] = {
    "created_desc": [Capture.created_at.desc(), Capture.id.desc()],
    "created_asc": [Capture.created_at.asc(), Capture.id.asc()],
    "updated_desc": [Capture.updated_at.desc(), Capture.id.desc()],
    "relevance": [Capture.created_at.desc(), Capture.id.desc()],
}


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
        # None for website captures; the composite foreign key keeps the session the user's own.
        "extension_session_id": user.extension_session_id,
        "workspace_id": request.workspace_id,
        "client_capture_id": request.client_capture_id,
        "capture_type": request.capture_type,
        "content_format": request.content_format,
        "title": request.title,
        "content": request.content,
        "source_title": request.source_title,
        "source_favicon_url": request.source_favicon_url,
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


async def capture_summary(
    db: AsyncSession, user: AuthenticatedUser, since: datetime | None
) -> CaptureSummary:
    """Counts the user's live captures: overall, since a moment, and per workspace."""
    user_id = authenticated_user_id(user)
    rows = (
        await db.execute(
            select(Capture.workspace_id, func.count())
            .where(Capture.user_id == user_id, Capture.deleted_at.is_(None))
            .group_by(Capture.workspace_id)
        )
    ).all()
    created_since = 0
    if since is not None:
        created_since = (
            await db.scalar(
                select(func.count()).where(
                    Capture.user_id == user_id,
                    Capture.deleted_at.is_(None),
                    Capture.created_at >= since,
                )
            )
            or 0
        )
    return CaptureSummary(
        total=sum(count for _, count in rows),
        created_since=created_since,
        by_workspace=[WorkspaceCaptureCount(workspace_id=w, count=c) for w, c in rows],
    )


async def list_captures(
    db: AsyncSession,
    user: AuthenticatedUser,
    query: CaptureListQuery,
) -> list[CaptureListItem]:
    """Search and filter the user's live captures; every given filter must match."""
    user_id = authenticated_user_id(user)
    statement = select(Capture).where(Capture.user_id == user_id, Capture.deleted_at.is_(None))
    if query.workspace_id is not None:
        await _owned_workspace(db, user_id, query.workspace_id)
        statement = statement.where(Capture.workspace_id == query.workspace_id)
    if query.tag_ids:
        tag_ids = set(query.tag_ids)
        await _require_owned_tags(db, user_id, tag_ids)
        # AND semantics: a capture must carry every requested tag.
        statement = statement.where(
            Capture.id.in_(
                select(CaptureTag.capture_id)
                .where(CaptureTag.user_id == user_id, CaptureTag.tag_id.in_(tag_ids))
                .group_by(CaptureTag.capture_id)
                .having(func.count() == len(tag_ids))
            )
        )
    if query.capture_type is not None:
        statement = statement.where(Capture.capture_type == query.capture_type)
    if query.content_format is not None:
        statement = statement.where(Capture.content_format == query.content_format)
    if query.is_favorite is not None:
        statement = statement.where(Capture.is_favorite == query.is_favorite)
    statement = _apply_date_range(
        statement, Capture.created_at, query.created_from, query.created_to
    )
    statement = _apply_date_range(
        statement, Capture.updated_at, query.updated_from, query.updated_to
    )

    order_by: list[Any] = _SORT_ORDERS[query.sort]
    if query.q is not None:
        # websearch_to_tsquery never raises on user text (quotes, "or", "-word" are operators;
        # anything else is ignored), and the match uses the GIN index on search_vector.
        ts_query = func.websearch_to_tsquery("english", query.q)
        # search_vector covers only title and content, so a web capture is also matched on the
        # page title and domain it came from (computed here: no schema change; per-user rows only).
        source_vector = func.to_tsvector(
            "english",
            func.coalesce(Capture.source_title, "")
            + " "
            + func.coalesce(Capture.source_domain, ""),
        )
        statement = statement.where(
            Capture.search_vector.op("@@")(ts_query) | source_vector.op("@@")(ts_query)
        )
        if query.sort == "relevance":
            order_by = [func.ts_rank(Capture.search_vector, ts_query).desc(), *order_by]

    # id breaks ties so pages stay stable.
    captures = list(
        await db.scalars(statement.order_by(*order_by).limit(query.limit).offset(query.offset))
    )
    tags_by_capture = await _tags_by_capture(db, user_id, [capture.id for capture in captures])
    return [
        CaptureListItem(
            **CaptureResponse.model_validate(capture).model_dump(),
            tags=tags_by_capture.get(capture.id, []),
        )
        for capture in captures
    ]


async def _tags_by_capture(
    db: AsyncSession, user_id: UUID, capture_ids: list[UUID]
) -> dict[UUID, list[TagResponse]]:
    """The tags of many captures in one query (same ordering as the tag list)."""
    if not capture_ids:
        return {}
    rows = await db.execute(
        select(CaptureTag.capture_id, Tag)
        .join(Tag, (Tag.id == CaptureTag.tag_id) & (Tag.user_id == CaptureTag.user_id))
        .where(CaptureTag.capture_id.in_(capture_ids), CaptureTag.user_id == user_id)
        .order_by(func.lower(Tag.name), Tag.id)
    )
    tags: dict[UUID, list[TagResponse]] = {}
    for capture_id, tag in rows:
        tags.setdefault(capture_id, []).append(TagResponse.model_validate(tag))
    return tags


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
                if "source_favicon_url" not in changes:
                    # The old icon belonged to the old page.
                    capture.source_favicon_url = None
            _check_source_url_rules(capture)
            if changes.keys() == {"is_favorite"}:
                # Starring is not an edit: keep updated_at (and "recently updated" order) as is.
                flag_modified(capture, "updated_at")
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


async def _require_owned_tags(db: AsyncSession, user_id: UUID, tag_ids: set[UUID]) -> None:
    """404 unless every tag exists and belongs to the user (same answer for foreign tags)."""
    owned = await db.scalar(
        select(func.count()).select_from(Tag).where(Tag.user_id == user_id, Tag.id.in_(tag_ids))
    )
    if owned != len(tag_ids):
        raise tag_not_found()


def _apply_date_range(
    statement: Select[Any], column: Any, start: datetime | None, end: datetime | None
) -> Select[Any]:
    """Inclusive on both ends."""
    if start is not None:
        statement = statement.where(column >= start)
    if end is not None:
        statement = statement.where(column <= end)
    return statement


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
        # The schema rejects hosts over the 255-character column, so nothing is cut here.
        "source_domain": host,
    }


def _violated_constraint(exc: IntegrityError) -> str | None:
    return exc.orig.diag.constraint_name if isinstance(exc.orig, psycopg.Error) else None
