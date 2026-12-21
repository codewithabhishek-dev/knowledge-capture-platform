"""Business rules and database operations for tags.

Every query is scoped to the authenticated user's id. A tag owned by someone else is
indistinguishable from one that does not exist (404), so ids cannot be probed.
Deleting a tag removes its capture_tags rows (ON DELETE CASCADE) but never the captures.
"""

from uuid import UUID

import psycopg
from fastapi import HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.tag import Tag
from knowledge_capture.schemas.tag import TagCreateRequest, TagResponse, TagUpdateRequest
from knowledge_capture.services.users import authenticated_user_id, ensure_user_row

# Constraint name from the Alembic migration; the database decides uniqueness, so the rule
# is not re-checked with a racy query first.
UNIQUE_NAME_CONSTRAINT = "uq_tags_user_name_ci"


async def create_tag(
    db: AsyncSession,
    user: AuthenticatedUser,
    request: TagCreateRequest,
) -> TagResponse:
    user_id = authenticated_user_id(user)
    tag = Tag(user_id=user_id, name=request.name)

    try:
        async with db.begin():
            await ensure_user_row(db, user_id)
            db.add(tag)
            await db.flush()
            # Load server defaults (id, created_at) before the response is built.
            await db.refresh(tag)
    except IntegrityError as exc:
        raise _translate_integrity_error(exc) from exc

    return TagResponse.model_validate(tag)


async def list_tags(
    db: AsyncSession,
    user: AuthenticatedUser,
    limit: int,
    offset: int,
) -> list[TagResponse]:
    tags = await db.scalars(
        select(Tag)
        .where(Tag.user_id == authenticated_user_id(user))
        # Alphabetical like the uniqueness rule (case-insensitive); id breaks ties between
        # names that differ only in case, so pages stay stable.
        .order_by(func.lower(Tag.name), Tag.id)
        .limit(limit)
        .offset(offset)
    )
    return [TagResponse.model_validate(tag) for tag in tags]


async def get_tag(db: AsyncSession, user: AuthenticatedUser, tag_id: UUID) -> TagResponse:
    return TagResponse.model_validate(await _owned_tag(db, authenticated_user_id(user), tag_id))


async def update_tag(
    db: AsyncSession,
    user: AuthenticatedUser,
    tag_id: UUID,
    request: TagUpdateRequest,
) -> TagResponse:
    user_id = authenticated_user_id(user)
    changes = request.model_dump(exclude_unset=True)

    try:
        async with db.begin():
            tag = await _owned_tag(db, user_id, tag_id)
            for field, value in changes.items():
                setattr(tag, field, value)
            await db.flush()
    except IntegrityError as exc:
        raise _translate_integrity_error(exc) from exc

    return TagResponse.model_validate(tag)


async def delete_tag(db: AsyncSession, user: AuthenticatedUser, tag_id: UUID) -> None:
    """Delete an owned tag and its capture links; a repeated delete is a 404."""
    async with db.begin():
        deleted_id = await db.scalar(
            delete(Tag)
            .where(Tag.id == tag_id, Tag.user_id == authenticated_user_id(user))
            .returning(Tag.id)
        )
        if deleted_id is None:
            raise tag_not_found()


async def _owned_tag(db: AsyncSession, user_id: UUID, tag_id: UUID) -> Tag:
    tag = await db.scalar(select(Tag).where(Tag.id == tag_id, Tag.user_id == user_id))
    if tag is None:
        raise tag_not_found()
    return tag


def violated_constraint(exc: IntegrityError) -> str | None:
    return exc.orig.diag.constraint_name if isinstance(exc.orig, psycopg.Error) else None


def _translate_integrity_error(exc: IntegrityError) -> Exception:
    """Map the known duplicate-name violation to 409; anything else is re-raised unchanged."""
    if violated_constraint(exc) == UNIQUE_NAME_CONSTRAINT:
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A tag with this name already exists",
        )
    return exc


def tag_not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag not found")
