"""Business rules and database operations for the tags attached to a capture.

Both sides of every link are checked against the authenticated user: the capture through the
capture service's helper (soft-deleted captures are 404) and every tag by id and owner. A
missing and a foreign resource are indistinguishable (404). The composite foreign keys on
capture_tags remain the final ownership guard.
"""

from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.capture_tag import CaptureTag
from knowledge_capture.models.tag import Tag
from knowledge_capture.schemas.tag import TagResponse
from knowledge_capture.services.captures import _owned_capture
from knowledge_capture.services.tags import tag_not_found, violated_constraint
from knowledge_capture.services.users import authenticated_user_id

CAPTURE_TAG_TAG_CONSTRAINT = "fk_capture_tags_tag_owner"


async def list_capture_tags(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
) -> list[TagResponse]:
    user_id = authenticated_user_id(user)
    await _owned_capture(db, user_id, capture_id)
    return await _capture_tags(db, user_id, capture_id)


async def replace_capture_tags(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
    tag_ids: list[UUID],
) -> list[TagResponse]:
    """Make `tag_ids` the capture's complete tag set; repeating the request changes nothing.

    One unknown or foreign tag rejects the whole request (404) and nothing is changed.
    """
    user_id = authenticated_user_id(user)
    wanted = set(tag_ids)

    try:
        async with db.begin():
            # Locking the capture serializes concurrent replaces of the same capture.
            await _owned_capture(db, user_id, capture_id, lock=True)
            owned = set(
                await db.scalars(select(Tag.id).where(Tag.user_id == user_id, Tag.id.in_(wanted)))
            )
            if owned != wanted:
                raise tag_not_found()

            await db.execute(
                delete(CaptureTag).where(
                    CaptureTag.capture_id == capture_id,
                    CaptureTag.user_id == user_id,
                    CaptureTag.tag_id.not_in(wanted),
                )
            )
            if wanted:
                await db.execute(
                    insert(CaptureTag)
                    .values(
                        [
                            {"capture_id": capture_id, "tag_id": tag_id, "user_id": user_id}
                            for tag_id in wanted
                        ]
                    )
                    .on_conflict_do_nothing(
                        index_elements=[CaptureTag.capture_id, CaptureTag.tag_id]
                    )
                )
            tags = await _capture_tags(db, user_id, capture_id)
    except IntegrityError as exc:
        # A tag was deleted between the ownership check and the insert.
        if violated_constraint(exc) == CAPTURE_TAG_TAG_CONSTRAINT:
            raise tag_not_found() from exc
        raise

    return tags


async def remove_capture_tag(
    db: AsyncSession,
    user: AuthenticatedUser,
    capture_id: UUID,
    tag_id: UUID,
) -> None:
    """Detach one tag; neither the capture nor the tag is deleted.

    Like deleting a capture, repeating it is a 404: the link no longer exists.
    """
    user_id = authenticated_user_id(user)
    async with db.begin():
        await _owned_capture(db, user_id, capture_id, lock=True)
        removed = await db.scalar(
            delete(CaptureTag)
            .where(
                CaptureTag.capture_id == capture_id,
                CaptureTag.tag_id == tag_id,
                CaptureTag.user_id == user_id,
            )
            .returning(CaptureTag.tag_id)
        )
        if removed is None:
            raise tag_not_found()


async def _capture_tags(db: AsyncSession, user_id: UUID, capture_id: UUID) -> list[TagResponse]:
    # One join query; the same ordering as the tag list.
    tags = await db.scalars(
        select(Tag)
        .join(CaptureTag, (CaptureTag.tag_id == Tag.id) & (CaptureTag.user_id == Tag.user_id))
        .where(CaptureTag.capture_id == capture_id, Tag.user_id == user_id)
        .order_by(func.lower(Tag.name), Tag.id)
    )
    return [TagResponse.model_validate(tag) for tag in tags]
