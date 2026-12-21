from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from knowledge_capture.core.extension_clients import (
    is_chrome_client_id,
    is_gecko_extension_origin,
)


class Settings(BaseSettings):
    PROJECT_NAME: str = "Knowledge Capture Platform"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/api/v1"

    HOST: str = "0.0.0.0"
    PORT: int = 8000
    RELOAD: bool = True

    DATABASE_URL: str | None = None
    SUPABASE_URL: str = ""
    # Public client key for Supabase Auth; Auth itself validates access tokens.
    SUPABASE_PUBLISHABLE_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    EXTENSION_CLIENTS: dict[str, str] = Field(default_factory=dict)
    # Exact `moz-extension://<uuid>` origins of installed Firefox extensions. Normally empty:
    # an extension page with host permission is not subject to CORS. Never a wildcard.
    EXTENSION_ORIGINS: list[str] = Field(default_factory=list)

    SECRET_KEY: str | None = None
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7

    ALLOWED_HOSTS: list[str] = ["http://localhost:3000", "http://localhost:3001"]

    @field_validator("EXTENSION_ORIGINS")
    @classmethod
    def _only_exact_firefox_origins(cls, origins: list[str]) -> list[str]:
        for origin in origins:
            if not is_gecko_extension_origin(origin):
                raise ValueError(
                    "EXTENSION_ORIGINS entries must be exact moz-extension://<uuid> origins"
                )
        return origins

    @property
    def cors_origins(self) -> list[str]:
        """Website origins, Chrome-family extensions derived from the allow-list, Firefox origins."""
        return [
            *self.ALLOWED_HOSTS,
            *(
                f"chrome-extension://{client_id}"
                for client_id in self.EXTENSION_CLIENTS
                if is_chrome_client_id(client_id)
            ),
            *self.EXTENSION_ORIGINS,
        ]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
