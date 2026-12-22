"""Request and response models for the account lookup used by the password-reset screen."""

from pydantic import BaseModel, ConfigDict, Field

# 254 is the longest valid email address (RFC 5321). The pattern is a shape check only; whether the
# address belongs to an account is decided by the lookup. Control characters and whitespace are rejected.
EMAIL_PATTERN = r"^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+$"


class AccountExistsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    email: str = Field(min_length=3, max_length=254, pattern=EMAIL_PATTERN)


class AccountExistsResponse(BaseModel):
    exists: bool
