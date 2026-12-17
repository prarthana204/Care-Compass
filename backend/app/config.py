"""Environment-based application configuration.

Secrets and environment-specific values come from environment variables or
the backend/.env file — never from source code. `.env` is git-ignored;
`.env.example` documents every supported variable.
"""

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve paths relative to the backend directory, not the current working directory.
BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables / .env."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Care Compass Backend"
    app_version: str = "0.1.0"
    environment: str = "development"

    # Comma-separated list of frontend origins allowed by CORS.
    cors_origins: str = "http://localhost:5173,http://localhost:5174"

    # SQLite for initial development; the file is created automatically.
    database_url: str = f"sqlite:///{BACKEND_DIR / 'care_compass.db'}"

    # Secret key used to sign auth tokens (HS256). Set it via the environment
    # or .env in any shared environment. When left empty, a random ephemeral
    # key is generated at startup: tokens then stop working on restart, which
    # is safe for local development and never exposes a hardcoded secret.
    secret_key: str = ""

    # Lifetime of access tokens, in minutes (default: 12 hours).
    access_token_expire_minutes: int = 60 * 12

    # Default IANA timezone for new accounts and fallback for "today"
    # computations when a user has no zone. New accounts default to
    # Asia/Kolkata (Phase 2 final correction #3); per-user zones live in
    # users.timezone and win over this value. Existing accounts KEEP their
    # stored timezone — changing this setting never rewrites stored dates.
    timezone: str = "Asia/Kolkata"

    @model_validator(mode="after")
    def _ensure_secret_key(self) -> "Settings":
        if not self.secret_key:
            self.secret_key = secrets.token_urlsafe(48)
        return self

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Cached settings instance (one Settings object per process)."""
    return Settings()
