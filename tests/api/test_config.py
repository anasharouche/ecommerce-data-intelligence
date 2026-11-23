"""Pydantic settings validation and secret-safety tests."""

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
