"""Typed application settings with safe database configuration handling."""

from __future__ import annotations

import json
from enum import StrEnum
from urllib.parse import urlparse

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)

API_DATABASE_USER = "ecommerce_api_readonly"


class AppEnvironment(StrEnum):
    """Supported runtime environments."""

    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


def _parse_cors_origins(value: str) -> tuple[str, ...]:
    raw = value.strip()
    if not raw:
        return ()

    if raw.startswith("["):
        try:
            decoded = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError("CORS_ALLOWED_ORIGINS must be valid JSON or CSV") from exc
        if not isinstance(decoded, list):
            raise ValueError("CORS_ALLOWED_ORIGINS JSON must be a list")
        candidates = [str(item) for item in decoded]
    else:
        candidates = raw.split(",")

    origins: list[str] = []
    for candidate in candidates:
        origin = candidate.strip().rstrip("/")
        if not origin:
            continue
        if origin == "*":
            raise ValueError("Wildcard CORS origins are not allowed")
        parsed = urlparse(origin)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError(f"Invalid CORS origin: {origin}")
        if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
            raise ValueError(f"CORS origins must not contain paths: {origin}")
        origins.append(origin)

    if len(origins) != len(set(origins)):
        raise ValueError("CORS origins must be unique")
    return tuple(origins)


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "ecommerce-data-intelligence-api"
    app_env: AppEnvironment = AppEnvironment.DEVELOPMENT
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"

    database_url: SecretStr | None = None

    # Historical ETL settings are accepted so the shared project .env remains
    # parseable, but they are never used to build the API connection.
    db_host: str | None = None
    db_port: int | None = Field(default=None, ge=1, le=65535)
    db_name: str | None = None
    db_user: str | None = None
    db_password: SecretStr | None = None

    db_pool_size: int = Field(default=5, ge=1, le=20)
    db_max_overflow: int = Field(default=5, ge=0, le=20)
    db_pool_timeout: float = Field(default=10.0, gt=0, le=120)
    db_pool_recycle: int = Field(default=1800, ge=0, le=86400)
    db_connect_timeout: int = Field(default=5, ge=1, le=60)
    db_statement_timeout: int = Field(default=5000, ge=100, le=120000)

    cors_allowed_origins: str = ",".join(DEFAULT_CORS_ORIGINS)
    log_level: str = "INFO"

    @field_validator("database_url", mode="before")
    @classmethod
    def empty_database_url_is_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("api_v1_prefix")
    @classmethod
    def validate_api_prefix(cls, value: str) -> str:
        if not value.startswith("/") or value == "/" or value.endswith("/"):
            raise ValueError("API_V1_PREFIX must start with one slash and have no trailing slash")
        return value

    @field_validator("cors_allowed_origins", mode="before")
    @classmethod
    def normalize_cors_input(cls, value: object) -> str:
        if isinstance(value, (list, tuple)):
            return json.dumps(list(value))
        return str(value)

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        _parse_cors_origins(value)
        return value

    @field_validator("log_level")
    @classmethod
    def validate_log_level(cls, value: str) -> str:
        normalized = value.upper()
        if normalized not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
            raise ValueError("LOG_LEVEL is invalid")
        return normalized

    @model_validator(mode="after")
    def validate_runtime_configuration(self) -> Settings:
        if self.app_env is AppEnvironment.PRODUCTION and self.database_url is None:
            raise ValueError("DATABASE_URL is required in production")

        dsn = self.database_dsn
        if dsn is not None:
            try:
                parsed = make_url(dsn.get_secret_value())
            except ArgumentError as exc:
                raise ValueError("DATABASE_URL is not a valid SQLAlchemy URL") from exc
            if parsed.drivername not in {"postgresql", "postgresql+psycopg"}:
                raise ValueError("DATABASE_URL must use PostgreSQL with Psycopg 3")
            if parsed.username != API_DATABASE_USER:
                raise ValueError(
                    f"DATABASE_URL must use the dedicated {API_DATABASE_USER} role"
                )

        if self.app_env is AppEnvironment.PRODUCTION:
            local_hosts = {"localhost", "127.0.0.1"}
            if any(urlparse(origin).hostname in local_hosts for origin in self.cors_origins):
                raise ValueError("Production CORS origins must be configured explicitly")
        return self

    @property
    def cors_origins(self) -> tuple[str, ...]:
        """Return normalized CORS origins without wildcard values."""

        return _parse_cors_origins(self.cors_allowed_origins)

    @property
    def database_dsn(self) -> SecretStr | None:
        """Return the API-only DSN, preserving secrets as ``SecretStr``.

        The legacy ``DB_*`` variables belong to ETL workflows and are
        intentionally ignored here. This prevents an API fallback to the
        warehouse owner or another privileged project account.
        """

        return self.database_url
