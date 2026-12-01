"""Request and response models for workspace endpoints."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

# 150 matches workspaces.name (String(150)); the column has no shorter limit to mirror.
WorkspaceName = Annotated[str, Field(min_length=1, max_length=150)]
# workspaces.description is TEXT; 2000 characters bounds request size for a short summary.
WorkspaceDescription = Annotated[str, Field(max_length=2000)]


class WorkspaceCreateRequest(BaseModel):
    # extra="forbid" rejects client-supplied owner_user_id, is_default and ids.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: WorkspaceName
    description: WorkspaceDescription | None = None


class WorkspaceUpdateRequest(BaseModel):
    """Partial update: only fields present in the request body are changed."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: WorkspaceName | None = None
    # An explicit null clears the description.
    description: WorkspaceDescription | None = None

    @field_validator("name")
    @classmethod
    def name_cannot_be_null(cls, name: str | None) -> str:
        # Only runs when "name" is sent (defaults are not validated), so omitting it is fine.
        if name is None:
            raise ValueError("name cannot be null")
        return name


class WorkspaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    owner_user_id: UUID
    name: str
    description: str | None
    is_default: bool
    created_at: datetime
    updated_at: datetime
