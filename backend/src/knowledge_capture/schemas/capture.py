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
    ValidationInfo,
    field_validator,
    model_validator,
)

from knowledge_capture.schemas.tag import TagResponse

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
# Same bound as the source URL; the column has a matching http(s) CHECK constraint.
FaviconUrl = Annotated[str, Field(min_length=1, max_length=2048)]

# source_domain is String(255), the maximum length of a DNS name. A longer host is rejected
# instead of being cut, so a stored domain is never a truncated (wrong) host.
MAX_SOURCE_HOST_LENGTH = 255

# Only notes may omit the source: pages and selections are always taken from a URL.
CAPTURE_TYPES_REQUIRING_SOURCE_URL: frozenset[str] = frozenset({"page", "selection"})


def check_source_url_rules(capture_type: str, source_url: str | None) -> None:
    """Raise ValueError when a page or selection has no source URL."""
    if capture_type in CAPTURE_TYPES_REQUIRING_SOURCE_URL and source_url is None:
        raise ValueError(f"source_url is required for a {capture_type} capture")


def _validate_http_url(url: str | None, info: ValidationInfo) -> str | None:
    if url is None:
        return None
    field = info.field_name
    try:
        parts = urlsplit(url)
        parts.port  # noqa: B018 - raises ValueError for a malformed port
    except ValueError as exc:
        raise ValueError(f"{field} is not a valid URL") from exc
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        raise ValueError(f"{field} must be an absolute http or https URL")
    if len(parts.hostname) > MAX_SOURCE_HOST_LENGTH:
        raise ValueError(f"{field} has a host longer than {MAX_SOURCE_HOST_LENGTH} characters")
    return url


def _validate_favicon_url(url: str | None, info: ValidationInfo) -> str | None:
    """A favicon is only ever stored and linked, never fetched by the server (no SSRF)."""
    url = _validate_http_url(url, info)
    if url is not None and ("@" in urlsplit(url).netloc):
        raise ValueError("source_favicon_url must not contain credentials")
    return url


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
    # The page's declared icon, if the client found one. Optional: clients may omit it.
    source_favicon_url: FaviconUrl | None = None
    # When the user captured it, if earlier than the request (for example offline).
    captured_at: AwareDatetime | None = None

    _source_url_is_http = field_validator("source_url")(_validate_http_url)
    _favicon_url_is_safe = field_validator("source_favicon_url")(_validate_favicon_url)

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
    source_favicon_url: FaviconUrl | None = None
    is_favorite: bool | None = None

    _source_url_is_http = field_validator("source_url")(_validate_http_url)
    _favicon_url_is_safe = field_validator("source_favicon_url")(_validate_favicon_url)

    @model_validator(mode="after")
    def required_fields_cannot_be_null(self) -> "CaptureUpdateRequest":
        # Defaults are not validated, so this only fails when a required field is sent as null.
        required = (
            "workspace_id",
            "capture_type",
            "content_format",
            "title",
            "content",
            "is_favorite",
        )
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
    source_favicon_url: str | None
    is_favorite: bool
    captured_at: datetime
    created_at: datetime
    updated_at: datetime


class CaptureListItem(CaptureResponse):
    """A capture in a list, with its tags, so clients need no request per capture."""

    tags: list[TagResponse]


CaptureSort = Literal["created_desc", "created_asc", "updated_desc", "relevance"]

# A tag filter is an AND over the ids, so each distinct one adds a join condition; 10 is far
# more than a useful filter needs and bounds the query. Repeated ids count once.
MAX_TAG_FILTERS = 10
# Search text bounds the work done parsing the query; titles are at most 500 characters.
SearchText = Annotated[str, Field(max_length=200, pattern=r"^[^\x00]*$")]


class CaptureListQuery(BaseModel):
    """Query parameters of `GET /captures`: pagination, filters, search and sorting.

    Every filter is optional and all given filters must match (AND).
    """

    # Unknown parameters are rejected so a misspelled filter is not silently ignored.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # Same page size bounds as the workspace and tag lists.
    limit: Annotated[int, Field(ge=1, le=100)] = 50
    offset: Annotated[int, Field(ge=0)] = 0
    # Full-text search over title and content. Blank text means "no search".
    q: SearchText | None = None
    workspace_id: UUID | None = None
    tag_ids: list[UUID] = Field(default_factory=list)
    capture_type: CaptureType | None = None
    content_format: ContentFormat | None = None
    # True lists only favourites. False means "not favourites"; omit it for everything.
    is_favorite: bool | None = None
    created_from: AwareDatetime | None = None
    created_to: AwareDatetime | None = None
    updated_from: AwareDatetime | None = None
    updated_to: AwareDatetime | None = None
    sort: CaptureSort = "created_desc"

    @field_validator("tag_ids")
    @classmethod
    def unique_tag_ids_within_limit(cls, tag_ids: list[UUID]) -> list[UUID]:
        unique_ids = list(dict.fromkeys(tag_ids))  # drops repeats, keeps the given order
        if len(unique_ids) > MAX_TAG_FILTERS:
            raise ValueError(f"at most {MAX_TAG_FILTERS} different tags can be filtered at once")
        return unique_ids

    @field_validator("q")
    @classmethod
    def blank_search_is_no_search(cls, q: str | None) -> str | None:
        return q or None

    @model_validator(mode="after")
    def check_ranges_and_sort(self) -> "CaptureListQuery":
        for start, end, name in (
            (self.created_from, self.created_to, "created"),
            (self.updated_from, self.updated_to, "updated"),
        ):
            if start is not None and end is not None and start > end:
                raise ValueError(f"{name}_from must not be after {name}_to")
        if self.sort == "relevance" and self.q is None:
            raise ValueError("sort=relevance requires a search query (q)")
        return self


class WorkspaceCaptureCount(BaseModel):
    workspace_id: UUID
    count: int


class CaptureSummary(BaseModel):
    """Counts of the user's live captures, for the dashboard."""

    total: int
    # Captures created at or after the `since` query value; 0 when `since` is not given.
    created_since: int
    # Only workspaces that hold at least one capture appear.
    by_workspace: list[WorkspaceCaptureCount]
