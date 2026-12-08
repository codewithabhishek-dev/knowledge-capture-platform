"""Capture endpoints for the signed-in website user."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.capture import (
    CaptureCreateRequest,
    CaptureResponse,
    CaptureType,
    CaptureUpdateRequest,
)
from knowledge_capture.services import captures

router = APIRouter()

CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
DatabaseSession = Annotated[AsyncSession, Depends(get_db)]

# Same page size bounds as the workspace list.
DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 100


@router.post(
    "",
    response_model=CaptureResponse,
    status_code=status.HTTP_201_CREATED,
    responses={status.HTTP_200_OK: {"model": CaptureResponse}},
)
async def create_capture(
    request: CaptureCreateRequest,
    response: Response,
    user: CurrentUser,
    db: DatabaseSession,
) -> CaptureResponse:
    capture, created = await captures.create_capture(db, user, request)
    if not created:
        # A retry of an earlier request: nothing was written.
        response.status_code = status.HTTP_200_OK
    return capture


@router.get("", response_model=list[CaptureResponse])
async def list_captures(
    user: CurrentUser,
    db: DatabaseSession,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
    offset: Annotated[int, Query(ge=0)] = 0,
    workspace_id: UUID | None = None,
    capture_type: CaptureType | None = None,
) -> list[CaptureResponse]:
    return await captures.list_captures(db, user, limit, offset, workspace_id, capture_type)


@router.get("/{capture_id}", response_model=CaptureResponse)
async def get_capture(
    capture_id: UUID,
    user: CurrentUser,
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
