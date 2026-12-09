"""Workspace endpoints for the signed-in website user."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.api.dependencies import read_access, write_access
from knowledge_capture.core.security import AuthenticatedUser, get_current_user
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.workspace import (
    WorkspaceCreateRequest,
    WorkspaceResponse,
    WorkspaceUpdateRequest,
)
from knowledge_capture.services import workspaces

router = APIRouter()

# Website-only: the browser extension's tokens are rejected (least privilege).
CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
# Shared with the extension, which needs the matching scope.
ReadUser = Annotated[AuthenticatedUser, Depends(read_access)]
WriteUser = Annotated[AuthenticatedUser, Depends(write_access)]
DatabaseSession = Annotated[AsyncSession, Depends(get_db)]

# Page size bounds: 50 covers a typical workspace list in one request; 100 caps the
# rows a single request can pull.
DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 100


@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    request: WorkspaceCreateRequest,
    user: CurrentUser,
    db: DatabaseSession,
) -> WorkspaceResponse:
    return await workspaces.create_workspace(db, user, request)


@router.get("", response_model=list[WorkspaceResponse])
async def list_workspaces(
    user: ReadUser,
    db: DatabaseSession,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[WorkspaceResponse]:
    return await workspaces.list_workspaces(db, user, limit, offset)


@router.get("/{workspace_id}", response_model=WorkspaceResponse)
async def get_workspace(
    workspace_id: UUID,
    user: ReadUser,
    db: DatabaseSession,
) -> WorkspaceResponse:
    return await workspaces.get_workspace(db, user, workspace_id)


@router.patch("/{workspace_id}", response_model=WorkspaceResponse)
async def update_workspace(
    workspace_id: UUID,
    request: WorkspaceUpdateRequest,
    user: CurrentUser,
    db: DatabaseSession,
) -> WorkspaceResponse:
    return await workspaces.update_workspace(db, user, workspace_id, request)


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    workspace_id: UUID,
    user: CurrentUser,
    db: DatabaseSession,
) -> Response:
    await workspaces.delete_workspace(db, user, workspace_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
