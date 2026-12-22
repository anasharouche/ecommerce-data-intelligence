"""Pydantic settings validation and secret-safety tests."""

import io
import logging

import pytest
from pydantic import ValidationError

from src.api.core.config import AppEnvironment, Settings


def base_settings(**overrides) -> Settings:
    values = {
        "_env_file": None,
        "app_env": "test",
        "database_url": None,
        "db_host": None,
        "db_port": None,
        "db_name": None,
        "db_user": None,
        "db_password": None,
    }
    values.update(overrides)
    return Settings(**values)


def test_application_can_be_configured_without_database() -> None:
    settings = base_settings()
    assert settings.app_env is AppEnvironment.TEST
    assert settings.database_dsn is None


def test_legacy_etl_database_settings_are_not_used_by_api() -> None:
    settings = base_settings(
        db_host="localhost",
        db_port=5432,
        db_name="ecommerce_dw",
        db_user="ecommerce_user",
        db_password="not-a-real-secret",
    )
    assert settings.database_dsn is None


def test_partial_legacy_database_configuration_is_ignored_by_api() -> None:
    settings = base_settings(db_host="localhost")
    assert settings.database_dsn is None


@pytest.mark.parametrize("prefix", ["api/v1", "/", "/api/v1/"])
def test_invalid_api_prefix_is_rejected(prefix: str) -> None:
    with pytest.raises(ValidationError):
        base_settings(api_v1_prefix=prefix)


def test_wildcard_cors_origin_is_rejected() -> None:
    with pytest.raises(ValidationError, match="Wildcard"):
        base_settings(cors_allowed_origins="*")


def test_invalid_pool_configuration_is_rejected() -> None:
    with pytest.raises(ValidationError):
        base_settings(db_pool_size=0)


def test_invalid_database_scheme_is_rejected() -> None:
    with pytest.raises(ValidationError, match="PostgreSQL"):
        base_settings(database_url="sqlite:///local.db")


@pytest.mark.parametrize("username", ["postgres", "ecommerce_user"])
def test_non_readonly_database_user_is_rejected(username: str) -> None:
    with pytest.raises(ValidationError, match="dedicated ecommerce_api_readonly"):
        base_settings(
            database_url=(
                f"postgresql+psycopg://{username}:placeholder"
                "@localhost:5432/ecommerce_dw"
            )
        )


def test_production_requires_database_configuration() -> None:
    with pytest.raises(ValidationError, match="DATABASE_URL is required"):
        base_settings(
            app_env="production",
            cors_allowed_origins="https://dashboard.example.com",
        )


def test_production_does_not_reuse_legacy_etl_credentials() -> None:
    with pytest.raises(ValidationError, match="DATABASE_URL is required"):
        base_settings(
            app_env="production",
            cors_allowed_origins="https://dashboard.example.com",
            db_host="localhost",
            db_port=5432,
            db_name="ecommerce_dw",
            db_user="ecommerce_user",
            db_password="placeholder",
        )


def test_production_rejects_default_local_cors_origins() -> None:
    with pytest.raises(ValidationError, match="Production CORS"):
        base_settings(
            app_env="production",
            database_url=(
                "postgresql+psycopg://ecommerce_api_readonly:placeholder"
                "@db.example.com:5432/ecommerce_dw"
            ),
        )


def test_secret_values_are_masked_in_settings_repr() -> None:
    password = "do-not-print-this-password"
    settings = base_settings(
        database_url=(
            f"postgresql+psycopg://ecommerce_api_readonly:{password}"
            "@localhost:5432/ecommerce_dw"
        )
    )
    assert password not in repr(settings)


@pytest.mark.parametrize(
    ("overrides", "diagnostic"),
    [
        (
            {"database_url": "R1_SYNTHETIC_MALFORMED_DSN"},
            "DATABASE_URL is not a valid SQLAlchemy URL",
        ),
        (
            {
                "database_url": "postgresql://wrong_role:R1_SYNTHETIC_PASSWORD@localhost/example",
                "db_password": "R1_SYNTHETIC_ETL_PASSWORD",
            },
            "DATABASE_URL must use the dedicated ecommerce_api_readonly role",
        ),
        (
            {"cors_allowed_origins": "https://example.invalid/?key=R1_SYNTHETIC_TOKEN"},
            "CORS origins must not contain paths, queries, or fragments",
        ),
        (
            {"db_pool_size": "R1_SYNTHETIC_INTEGER_INPUT"},
            "db_pool_size",
        ),
    ],
)
def test_invalid_settings_do_not_disclose_values(overrides, diagnostic) -> None:
    with pytest.raises(ValidationError, match=diagnostic) as raised:
        base_settings(**overrides)

    error = raised.value
    for rendered in (str(error), repr(error), repr(error.errors()), error.json()):
        assert "R1_SYNTHETIC_" not in rendered
        assert all(value not in rendered for value in overrides.values())
    assert all(issue.get("input") is None and not issue.get("ctx") for issue in error.errors())
    assert error.__cause__ is None
    assert error.__context__ is None


def test_logging_startup_configuration_error_hides_credentials(monkeypatch) -> None:
    fake_dsn = "postgresql://wrong_role:R1_SYNTHETIC_LOG_SECRET@localhost/example"
    monkeypatch.setenv("DATABASE_URL", fake_dsn)
    stream = io.StringIO()
    logger = logging.Logger("test.settings")
    logger.addHandler(logging.StreamHandler(stream))

    with pytest.raises(ValidationError):
        try:
            Settings(_env_file=None, app_env="test")
        except ValidationError:
            logger.exception("API configuration rejected")
            raise

    output = stream.getvalue()
    assert "API configuration rejected" in output
    assert "dedicated ecommerce_api_readonly role" in output
    assert "R1_SYNTHETIC_LOG_SECRET" not in output
    assert fake_dsn not in output


def test_valid_production_settings_still_initialize() -> None:
    fake_dsn = (
        "postgresql+psycopg://ecommerce_api_readonly:R1_SYNTHETIC_VALID_PASSWORD"
        "@db.example.invalid:5432/ecommerce_dw"
    )
    settings = base_settings(
        app_env="production",
        database_url=fake_dsn,
        cors_allowed_origins="https://dashboard.example.invalid/",
        log_level="info",
    )

    assert settings.app_env is AppEnvironment.PRODUCTION
    assert settings.database_dsn is not None
    assert settings.database_dsn.get_secret_value() == fake_dsn
    assert settings.cors_origins == ("https://dashboard.example.invalid",)
    assert settings.log_level == "INFO"
