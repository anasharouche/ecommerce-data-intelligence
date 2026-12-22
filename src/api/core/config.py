"""Typed application settings with safe database configuration handling."""

from __future__ import annotations

import json
from enum import StrEnum
from typing import Any
from urllib.parse import urlparse

from pydantic import Field, SecretStr, ValidationError, field_validator, model_validator
from pydantic_core import PydanticCustomError
from pydantic_settings import BaseSettings, SettingsConfigDict, SettingsError
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)

API_DATABASE_USER = "ecommerce_api_readonly"

_CONFIGURATION_MESSAGES = {
    "cors_format": "CORS_ALLOWED_ORIGINS must be valid JSON or CSV",
    "cors_list": "CORS_ALLOWED_ORIGINS JSON must be a list",
    "cors_wildcard": "Wildcard CORS origins are not allowed",
    "cors_origin": "CORS_ALLOWED_ORIGINS must contain valid HTTP or HTTPS origins",
    "cors_components": "CORS origins must not contain paths, queries, or fragments",
    "cors_duplicate": "CORS origins must be unique",
    "api_prefix": "API_V1_PREFIX must start with one slash and have no trailing slash",
    "log_level": "LOG_LEVEL is invalid",
    "database_required": "DATABASE_URL is required in production",
    "database_url": "DATABASE_URL is not a valid SQLAlchemy URL",
    "database_driver": "DATABASE_URL must use PostgreSQL with Psycopg 3",
    "database_role": f"DATABASE_URL must use the dedicated {API_DATABASE_USER} role",
    "production_cors": "Production CORS origins must be configured explicitly",
}


def _configuration_error(code: str) -> PydanticCustomError:
    return PydanticCustomError(code, _CONFIGURATION_MESSAGES[code])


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
        except json.JSONDecodeError:
            raise _configuration_error("cors_format") from None
        if not isinstance(decoded, list):
            raise _configuration_error("cors_list")
        candidates = [str(item) for item in decoded]
    else:
        candidates = raw.split(",")

    origins: list[str] = []
    for candidate in candidates:
        origin = candidate.strip().rstrip("/")
        if not origin:
            continue
        if origin == "*":
            raise _configuration_error("cors_wildcard")
        try:
            parsed = urlparse(origin)
        except ValueError:
            raise _configuration_error("cors_origin") from None
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise _configuration_error("cors_origin")
        if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
            raise _configuration_error("cors_components")
        origins.append(origin)

    if len(origins) != len(set(origins)):
        raise _configuration_error("cors_duplicate")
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

    def __init__(self, **values: Any) -> None:
        try:
            super().__init__(**values)
        except ValidationError as error:
            # Pydantic's rendered errors, errors(), and json() expose different
            # parts of the original input. Rebuild using only safe diagnostics.
            safe_issues = []
            for issue in error.errors(include_input=False, include_context=False):
                code = issue["type"]
                diagnostic = _CONFIGURATION_MESSAGES.get(code, f"Invalid setting ({code})")
                safe_issues.append(
                    {
                        "type": PydanticCustomError(code, diagnostic),
                        "loc": tuple(part for part in issue["loc"] if part in type(self).model_fields),
                    }
                )
            safe_error = ValidationError.from_exception_data(
                type(self).__name__, safe_issues, hide_input=True
            )
        except SettingsError:
            safe_error = SettingsError("Unable to load API settings")
        else:
            return

        # Raise outside the handler so the original exception is not chained.
        raise safe_error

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
            raise _configuration_error("api_prefix")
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
            raise _configuration_error("log_level")
        return normalized

    @model_validator(mode="after")
    def validate_runtime_configuration(self) -> Settings:
        if self.app_env is AppEnvironment.PRODUCTION and self.database_url is None:
            raise _configuration_error("database_required")

        dsn = self.database_dsn
        if dsn is not None:
            try:
                parsed = make_url(dsn.get_secret_value())
            except (ArgumentError, ValueError):
                raise _configuration_error("database_url") from None
            if parsed.drivername not in {"postgresql", "postgresql+psycopg"}:
                raise _configuration_error("database_driver")
            if parsed.username != API_DATABASE_USER:
                raise _configuration_error("database_role")

        if self.app_env is AppEnvironment.PRODUCTION:
            local_hosts = {"localhost", "127.0.0.1"}
            if any(urlparse(origin).hostname in local_hosts for origin in self.cors_origins):
                raise _configuration_error("production_cors")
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
