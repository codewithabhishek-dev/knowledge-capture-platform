"""Request and response models for extension authentication."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ExtensionAuthorizeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_id: str = Field(min_length=1, max_length=64)
    redirect_uri: str = Field(min_length=1, max_length=2048)
    response_type: Literal["code"]
    code_challenge: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    code_challenge_method: Literal["S256"]
    state: str = Field(min_length=43, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
    scope: str = Field(default="capture:read capture:write", max_length=256)


class ExtensionDenyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_id: str = Field(min_length=1, max_length=64)
    redirect_uri: str = Field(min_length=1, max_length=2048)
    state: str = Field(min_length=43, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")


class ExtensionAuthorizeResponse(BaseModel):
    authorization_code: str
    redirect_url: str


class ExtensionTokenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    grant_type: Literal["authorization_code"]
    code: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    code_verifier: str = Field(
        min_length=43,
        max_length=128,
        pattern=r"^[A-Za-z0-9._~-]+$",
    )
    client_id: str = Field(min_length=1, max_length=64)
    redirect_uri: str = Field(min_length=1, max_length=2048)


class ExtensionRefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    grant_type: Literal[
        "refresh_token"
    ]  # literal type means that the value must be exactly "refresh_token"
    refresh_token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    client_id: str = Field(min_length=1, max_length=64)


class ExtensionLogoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    client_id: str = Field(min_length=1, max_length=64)


class ExtensionTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["Bearer"] = "Bearer"
    expires_in: int
    refresh_token: str
    refresh_expires_in: int


class ExtensionLogoutResponse(BaseModel):
    revoked: bool


class ExtensionSessionsRevokeResponse(BaseModel):
    revoked_sessions: int
    cancelled_authorizations: int


class ExtensionConnectionResponse(BaseModel):
    connected: bool


class ExtensionSessionResponse(BaseModel):
    user_id: str
    session_id: str
    client_id: str
    scope: str
