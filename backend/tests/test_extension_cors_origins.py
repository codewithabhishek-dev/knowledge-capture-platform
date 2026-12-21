"""CORS origins for the website and the explicitly registered browser extensions."""

import pytest
from pydantic import ValidationError

from knowledge_capture.core.config import Settings

CHROME_ID = "a" * 32
FIREFOX_ORIGIN = "moz-extension://12345678-1234-4234-8234-123456789abc"


def build_settings(**values: object) -> Settings:
    return Settings(_env_file=None, **values)  # type: ignore[arg-type]


def test_chrome_clients_become_origins_and_firefox_ids_do_not() -> None:
    settings = build_settings(
        ALLOWED_HOSTS=["https://app.example.com"],
        EXTENSION_CLIENTS={
            CHROME_ID: f"https://{CHROME_ID}.chromiumapp.org/",
            "dev@example.invalid": "https://abc.extensions.allizom.org/",
        },
    )

    assert settings.cors_origins == ["https://app.example.com", f"chrome-extension://{CHROME_ID}"]


def test_firefox_origins_are_added_only_when_listed_explicitly() -> None:
    settings = build_settings(ALLOWED_HOSTS=[], EXTENSION_ORIGINS=[FIREFOX_ORIGIN])

    assert settings.cors_origins == [FIREFOX_ORIGIN]


@pytest.mark.parametrize(
    "origin",
    [
        "*",
        "moz-extension://*",
        "moz-extension://not-a-uuid",
        "https://evil.example",
        "chrome-extension://" + "a" * 32,
    ],
)
def test_wildcard_and_foreign_extension_origins_are_refused(origin: str) -> None:
    with pytest.raises(ValidationError):
        build_settings(EXTENSION_ORIGINS=[origin])
