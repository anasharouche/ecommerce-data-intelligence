"""Bounded engine lifecycle and read-only SQL tests with fakes."""

from unittest.mock import patch

import pytest
from pydantic import SecretStr
from sqlalchemy.exc import OperationalError

from src.api.core.config import Settings
from src.api.core.database import DatabaseManager
from src.api.core.exceptions import (
    DatabaseNotConfiguredError,
    DatabaseUnavailableError,
)


class FakeResult:
    def scalar_one(self) -> int:
        return 1


class FakeConnection:
    def __init__(self, engine) -> None:
        self.engine = engine

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        return None

    def execute(self, statement):
        self.engine.executed_sql.append(str(statement))
        return FakeResult()


class FakeEngine:
    def __init__(self, connect_error: Exception | None = None) -> None:
        self.connect_error = connect_error
        self.connect_calls = 0
        self.dispose_calls = 0
        self.executed_sql: list[str] = []

    def connect(self):
        self.connect_calls += 1
        if self.connect_error is not None:
            raise self.connect_error
        return FakeConnection(self)

    def dispose(self) -> None:
        self.dispose_calls += 1


def database_settings(**overrides) -> Settings:
    values = {
        "_env_file": None,
        "app_env": "test",
        "database_url": (
            "postgresql+psycopg://ecommerce_api_readonly:placeholder"
            "@localhost:5432/ecommerce_dw"
        ),
        "db_host": None,
        "db_port": None,
        "db_name": None,
        "db_user": None,
        "db_password": None,
    }
    values.update(overrides)
    return Settings(**values)


def test_missing_database_does_not_create_engine() -> None:
    settings = database_settings(database_url=None)
    manager = DatabaseManager(settings)
    with patch("src.api.core.database.create_engine") as create_engine_mock:
        manager.start()
    create_engine_mock.assert_not_called()
    assert manager.engine is None
    with pytest.raises(DatabaseNotConfiguredError):
        manager.check_connection()


def test_start_creates_one_lazy_bounded_read_only_engine() -> None:
    settings = database_settings(
        db_pool_size=3,
        db_max_overflow=2,
        db_pool_timeout=7,
        db_pool_recycle=900,
        db_connect_timeout=4,
        db_statement_timeout=2500,
    )
    fake_engine = FakeEngine()
    manager = DatabaseManager(settings)

    with patch(
        "src.api.core.database.create_engine",
        return_value=fake_engine,
    ) as create_engine_mock:
        manager.start()
        manager.start()

    create_engine_mock.assert_called_once()
    args, kwargs = create_engine_mock.call_args
    assert args[0].drivername == "postgresql+psycopg"
    assert kwargs["pool_size"] == 3
    assert kwargs["max_overflow"] == 2
    assert kwargs["pool_timeout"] == 7
    assert kwargs["pool_recycle"] == 900
    assert kwargs["pool_pre_ping"] is True
    assert kwargs["hide_parameters"] is True
    assert kwargs["connect_args"]["connect_timeout"] == 4
    assert "default_transaction_read_only=on" in kwargs["connect_args"]["options"]
    assert "statement_timeout=2500" in kwargs["connect_args"]["options"]
    assert fake_engine.connect_calls == 0


def test_engine_rechecks_the_effective_database_username() -> None:
    settings = database_settings()
    settings.database_url = SecretStr(
        "postgresql+psycopg://ecommerce_user:placeholder"
        "@localhost:5432/ecommerce_dw"
    )
    manager = DatabaseManager(settings)

    with patch("src.api.core.database.create_engine") as create_engine_mock:
        with pytest.raises(
            DatabaseNotConfiguredError,
            match="authorized API role",
        ):
            manager.start()
    create_engine_mock.assert_not_called()


def test_readiness_executes_only_select_one() -> None:
    fake_engine = FakeEngine()
    manager = DatabaseManager(database_settings())
    with patch("src.api.core.database.create_engine", return_value=fake_engine):
        manager.start()
    manager.check_connection()
    assert fake_engine.connect_calls == 1
    assert fake_engine.executed_sql == ["SELECT 1"]


def test_connection_context_reuses_the_application_engine() -> None:
    fake_engine = FakeEngine()
    manager = DatabaseManager(database_settings())
    with patch("src.api.core.database.create_engine", return_value=fake_engine):
        manager.start()

    with manager.connection() as connection:
        connection.execute("SELECT analytics view")

    assert fake_engine.connect_calls == 1
    assert fake_engine.executed_sql == ["SELECT analytics view"]


def test_sqlalchemy_failure_is_wrapped_without_public_details() -> None:
    original = OperationalError(
        "SELECT 1",
        {},
        RuntimeError("password=private"),
    )
    fake_engine = FakeEngine(connect_error=original)
    manager = DatabaseManager(database_settings())
    with patch("src.api.core.database.create_engine", return_value=fake_engine):
        manager.start()
    with pytest.raises(DatabaseUnavailableError, match="readiness check failed"):
        manager.check_connection()


def test_dispose_closes_pool_once_and_clears_engine() -> None:
    fake_engine = FakeEngine()
    manager = DatabaseManager(database_settings())
    with patch("src.api.core.database.create_engine", return_value=fake_engine):
        manager.start()
    manager.dispose()
    manager.dispose()
    assert fake_engine.dispose_calls == 1
    assert manager.engine is None
