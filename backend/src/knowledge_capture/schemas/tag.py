"""Request and response models for tag and capture-tag endpoints."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

# 100 matches tags.name (String(100)). Control characters are rejected because PostgreSQL text
# cannot store NUL (it would surface as a 500) and they are never meaningful in a tag name.
TagName = Annotated[str, Field(min_length=1, max_length=100, pattern=r"^[^\x00-\x1f\x7f]+$")]
# Caps the rows and lock work of one replace request; far above a realistic tag count per capture.
MAX_TAGS_PER_CAPTURE = 50


class TagCreateRequest(BaseModel):
    # extra="forbid" rejects client-supplied user_id and ids.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: TagName


class TagUpdateRequest(BaseModel):
    """Partial update: only fields present in the request body are changed."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: TagName | None = None
    is_favorite: bool | None = None

    @field_validator("name", "is_favorite")
    @classmethod
    def field_cannot_be_null(cls, value: str | bool | None) -> str | bool:
        # Only runs for fields that are sent (defaults are not validated), so omitting is fine.
        if value is None:
            raise ValueError("field cannot be null")
        return value


class TagResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    is_favorite: bool
    created_at: datetime


class CaptureTagsReplaceRequest(BaseModel):
    """The complete set of tags a capture should have; an empty list removes them all."""

    model_config = ConfigDict(extra="forbid")

    tag_ids: Annotated[list[UUID], Field(max_length=MAX_TAGS_PER_CAPTURE)]
