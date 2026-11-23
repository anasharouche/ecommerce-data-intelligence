"""Opt-in PostgreSQL integration test limited to ``SELECT 1``."""

import os

import pytest

from src.api.core.config import Settings
from src.api.core.database import DatabaseManager


enabled = os.getenv("RUN_POSTGRES_INTEGRATION_TESTS", "").lower() == "true"
database_url = os.getenv("DATABASE_URL", "").strip()

if not enabled or not database_url:
    pytest.skip(
        "PostgreSQL integration requires RUN_POSTGRES_INTEGRATION_TESTS=true "
        "and an explicit DATABASE_URL for a read-only account",
        allow_module_level=True,
    )


def test_read_only_postgres_select_one() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        database_url=database_url,
        db_host=None,
        db_port=None,
        db_name=None,
        db_user=None,
        db_password=None,
    )
    manager = DatabaseManager(settings)
    manager.start()
    try:
        manager.check_connection()
    finally:
        manager.dispose()
