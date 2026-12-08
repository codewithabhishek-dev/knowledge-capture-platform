"""Request and response models for capture endpoints."""

from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

# Values mirror ck_captures_capture_type / ck_captures_content_format.
CaptureType = Literal["page", "selection", "note"]
ContentFormat = Literal["text", "markdown", "html"]

# The columns are unbounded TEXT; these limits bound request size. 500 characters fits any
# realistic page title, 2048 is the common practical URL limit, and 1,000,000 characters
# (about 1 MB of text) allows a long article without accepting arbitrarily large bodies.
Title = Annotated[str, Field(min_length=1, max_length=500)]
Content = Annotated[str, Field(min_length=1, max_length=1_000_000)]
SourceUrl = Annotated[str, Field(min_length=1, max_length=2048)]
SourceTitle = Annotated[str, Field(max_length=500)]

# Only notes may omit the source: pages and selections are always taken from a URL.
CAPTURE_TYPES_REQUIRING_SOURCE_URL: frozenset[str] = frozenset({"page", "selection"})


def check_source_url_rules(capture_type: str, source_url: str | None) -> None:
    """Raise ValueError when a page or selection has no source URL."""
    if capture_type in CAPTURE_TYPES_REQUIRING_SOURCE_URL and source_url is None:
        raise ValueError(f"source_url is required for a {capture_type} capture")


def _validate_http_url(source_url: str | None) -> str | None:
    if source_url is None:
        return None
    try:
        parts = urlsplit(source_url)
        parts.port  # noqa: B018 - raises ValueError for a malformed port
    except ValueError as exc:
        raise ValueError("source_url is not a valid URL") from exc
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        raise ValueError("source_url must be an absolute http or https URL")
    return source_url


class CaptureCreateRequest(BaseModel):
    # extra="forbid" rejects client-supplied user_id, extension_session_id and server-derived
    # source fields.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    workspace_id: UUID
    # Client idempotency key: retrying a request with the same value returns the original.
    client_capture_id: UUID | None = None
    capture_type: CaptureType = "page"
    content_format: ContentFormat = "text"
    title: Title
    content: Content
    source_url: SourceUrl | None = None
    source_title: SourceTitle | None = None
    # When the user captured it, if earlier than the request (for example offline).
    captured_at: AwareDatetime | None = None

    _source_url_is_http = field_validator("source_url")(_validate_http_url)

    @model_validator(mode="after")  # This mode="after"
    def source_url_matches_capture_type(self) -> "CaptureCreateRequest":
        check_source_url_rules(self.capture_type, self.source_url)
        return self


class CaptureUpdateRequest(BaseModel):
    """Partial update: only fields present in the request body are changed."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    workspace_id: UUID | None = None
    capture_type: CaptureType | None = None
    content_format: ContentFormat | None = None
    title: Title | None = None
    content: Content | None = None
    # An explicit null clears these two.
    source_url: SourceUrl | None = None
    source_title: SourceTitle | None = None

    _source_url_is_http = field_validator("source_url")(_validate_http_url)

    @model_validator(mode="after")
    def required_fields_cannot_be_null(self) -> "CaptureUpdateRequest":
        # Defaults are not validated, so this only fails when a required field is sent as null.
        required = ("workspace_id", "capture_type", "content_format", "title", "content")
        for name in required:
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class CaptureResponse(BaseModel):
    """Public view of a capture; ownership, session and search internals are not exposed."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    client_capture_id: UUID | None
    capture_type: CaptureType
    content_format: ContentFormat
    title: str
    content: str
    source_url: str | None
    source_domain: str | None
    source_title: str | None
    captured_at: datetime
    created_at: datetime
    updated_at: datetime
