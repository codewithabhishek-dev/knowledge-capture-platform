"""Tag endpoints for the signed-in website user."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.tag import TagCreateRequest, TagResponse, TagUpdateRequest
from knowledge_capture.services import tags

router = APIRouter()

# Website-only: the browser extension's tokens are rejected (least privilege).
CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
# Shared with the extension, which needs the matching scope.
ReadUser = Annotated[AuthenticatedUser, Depends(read_access)]
WriteUser = Annotated[AuthenticatedUser, Depends(write_access)]
DatabaseSession = Annotated[AsyncSession, Depends(get_db)]

# Same page size bounds as the workspace and capture lists.
DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 100


@router.post("", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def create_tag(
    request: TagCreateRequest,
    user: CurrentUser,
    db: DatabaseSession,
) -> TagResponse:
    return await tags.create_tag(db, user, request)


@router.get("", response_model=list[TagResponse])
async def list_tags(
    user: ReadUser,
    db: DatabaseSession,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[TagResponse]:
    return await tags.list_tags(db, user, limit, offset)


@router.get("/{tag_id}", response_model=TagResponse)
async def get_tag(tag_id: UUID, user: ReadUser, db: DatabaseSession) -> TagResponse:
    return await tags.get_tag(db, user, tag_id)


@router.patch("/{tag_id}", response_model=TagResponse)
async def update_tag(
    tag_id: UUID,
    request: TagUpdateRequest,
    user: CurrentUser,
    db: DatabaseSession,
) -> TagResponse:
    return await tags.update_tag(db, user, tag_id, request)


@router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tag(tag_id: UUID, user: CurrentUser, db: DatabaseSession) -> Response:
    await tags.delete_tag(db, user, tag_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
