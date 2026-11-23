"""Synchronous SQLAlchemy engine lifecycle and read-only readiness checks."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import AbstractContextManager, contextmanager
from typing import Protocol, runtime_checkable

from sqlalchemy import Connection, Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError

from src.api.core.config import API_DATABASE_USER, Settings
from src.api.core.exceptions import (
    DatabaseNotConfiguredError,
    DatabaseUnavailableError,
)
from src.api.core.logging import get_logger


logger = get_logger(__name__)


@runtime_checkable
class DatabaseResource(Protocol):
    """Lifecycle contract used by the app factory and test doubles."""

    def start(self) -> None: ...

    def check_connection(self) -> None: ...

    def connection(self) -> AbstractContextManager[Connection]: ...

    def dispose(self) -> None: ...


class DatabaseManager:
    """Own exactly one bounded SQLAlchemy engine per application instance."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._engine: Engine | None = None

    @property
    def is_configured(self) -> bool:
        return self._settings.database_dsn is not None

    @property
    def engine(self) -> Engine | None:
        return self._engine

    def start(self) -> None:
        """Create the lazy engine without opening a network connection."""

        if self._engine is not None:
            return

        dsn = self._settings.database_dsn
        if dsn is None:
            logger.warning(
                "Database is not configured; readiness will report unavailable",
                extra={"event": "database_not_configured"},
            )
            return

        url = make_url(dsn.get_secret_value())
        if url.drivername == "postgresql":
            url = url.set(drivername="postgresql+psycopg")
        if url.username != API_DATABASE_USER:
            raise DatabaseNotConfiguredError(
                "Database connection does not use the authorized API role"
            )

        connect_args = {
            "connect_timeout": self._settings.db_connect_timeout,
            "options": (
                "-c default_transaction_read_only=on "
                f"-c statement_timeout={self._settings.db_statement_timeout}"
            ),
        }
        self._engine = create_engine(
            url,
            pool_size=self._settings.db_pool_size,
            max_overflow=self._settings.db_max_overflow,
            pool_timeout=self._settings.db_pool_timeout,
            pool_recycle=self._settings.db_pool_recycle,
            pool_pre_ping=True,
            connect_args=connect_args,
            hide_parameters=True,
        )
        logger.info(
            "Database engine initialized",
            extra={"event": "database_engine_initialized"},
        )

    def check_connection(self) -> None:
        """Run the only SQL allowed in Phase 6.2: ``SELECT 1``."""

        if self._engine is None:
            raise DatabaseNotConfiguredError("Database is not configured")

        try:
            with self._engine.connect() as connection:
                value = connection.execute(text("SELECT 1")).scalar_one()
            if value != 1:
                raise DatabaseUnavailableError("Unexpected readiness result")
        except DatabaseUnavailableError:
            raise
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError("Database readiness check failed") from exc

    @contextmanager
    def connection(self) -> Iterator[Connection]:
        """Yield one pooled connection and sanitize SQLAlchemy failures."""

        if self._engine is None:
            raise DatabaseNotConfiguredError("Database is not configured")

        try:
            with self._engine.connect() as connection:
                yield connection
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError("Database query failed") from exc

    def dispose(self) -> None:
        """Dispose the pool once at application shutdown."""

        if self._engine is None:
            return
        self._engine.dispose()
        self._engine = None
        logger.info(
            "Database engine disposed",
            extra={"event": "database_engine_disposed"},
        )
