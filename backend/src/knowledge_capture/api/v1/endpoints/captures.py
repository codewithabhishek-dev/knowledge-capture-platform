"""Capture endpoints for the signed-in website user and, where scoped, the browser extension."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import AwareDatetime
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.capture import (
    CaptureCreateRequest,
    CaptureListItem,
    CaptureListQuery,
    CaptureResponse,
    CaptureSummary,
    CaptureUpdateRequest,
)
from knowledge_capture.schemas.tag import CaptureTagsReplaceRequest, TagResponse
from knowledge_capture.services import capture_tags, captures

router = APIRouter()

# Website-only: the browser extension's tokens are rejected (least privilege).
CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
# Shared with the extension, which needs the matching scope.
ReadUser = Annotated[AuthenticatedUser, Depends(read_access)]
WriteUser = Annotated[AuthenticatedUser, Depends(write_access)]
DatabaseSession = Annotated[AsyncSession, Depends(get_db)]


@router.post(
    "",
    response_model=CaptureResponse,
    status_code=status.HTTP_201_CREATED,
    responses={status.HTTP_200_OK: {"model": CaptureResponse}},
)
async def create_capture(
    request: CaptureCreateRequest,
    response: Response,
    user: WriteUser,
    db: DatabaseSession,
) -> CaptureResponse:
    capture, created = await captures.create_capture(db, user, request)
    if not created:
        # A retry of an earlier request: nothing was written.
        response.status_code = status.HTTP_200_OK
    return capture


@router.get("", response_model=list[CaptureListItem])
async def list_captures(
    user: ReadUser,
    db: DatabaseSession,
    query: Annotated[CaptureListQuery, Query()],
) -> list[CaptureListItem]:
    return await captures.list_captures(db, user, query)


# Declared before "/{capture_id}" so "summary" is not read as a capture id.
@router.get("/summary", response_model=CaptureSummary)
async def get_capture_summary(
    user: CurrentUser,
    db: DatabaseSession,
    since: Annotated[AwareDatetime | None, Query()] = None,
) -> CaptureSummary:
    return await captures.capture_summary(db, user, since)


@router.get("/{capture_id}", response_model=CaptureResponse)
async def get_capture(
    capture_id: UUID,
    user: ReadUser,
    db: DatabaseSession,
) -> CaptureResponse:
    return await captures.get_capture(db, user, capture_id)


@router.patch("/{capture_id}", response_model=CaptureResponse)
async def update_capture(
    capture_id: UUID,
    request: CaptureUpdateRequest,
    user: CurrentUser,
    db: DatabaseSession,
) -> CaptureResponse:
    return await captures.update_capture(db, user, capture_id, request)


@router.delete("/{capture_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_capture(
    capture_id: UUID,
    user: CurrentUser,
    db: DatabaseSession,
) -> Response:
    await captures.delete_capture(db, user, capture_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{capture_id}/tags", response_model=list[TagResponse])
async def list_capture_tags(
    capture_id: UUID,
    user: ReadUser,
    db: DatabaseSession,
) -> list[TagResponse]:
    return await capture_tags.list_capture_tags(db, user, capture_id)


@router.put("/{capture_id}/tags", response_model=list[TagResponse])
async def replace_capture_tags(
    capture_id: UUID,
    request: CaptureTagsReplaceRequest,
    user: WriteUser,
    db: DatabaseSession,
) -> list[TagResponse]:
    return await capture_tags.replace_capture_tags(db, user, capture_id, request.tag_ids)


@router.delete("/{capture_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_capture_tag(
    capture_id: UUID,
    tag_id: UUID,
    user: CurrentUser,
    db: DatabaseSession,
) -> Response:
    await capture_tags.remove_capture_tag(db, user, capture_id, tag_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
