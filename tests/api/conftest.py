"""Shared FastAPI test fixtures with no real PostgreSQL dependency."""

from __future__ import annotations

from collections.abc import Callable
from contextlib import asynccontextmanager

import httpx
import pytest

from src.api.core.config import Settings
from src.api.main import create_app


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@asynccontextmanager
async def api_client(app, *, raise_app_exceptions: bool = True):
    """Run an HTTPX ASGI client with the application's real lifespan."""

    transport = httpx.ASGITransport(
        app=app,
        raise_app_exceptions=raise_app_exceptions,
    )
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://testserver",
        ) as client:
            yield client


class FakeDatabase:
    """Controllable application-scoped database resource."""

    def __init__(self, error: Exception | None = None) -> None:
        self.error = error
        self.start_calls = 0
        self.check_calls = 0
        self.dispose_calls = 0

    def start(self) -> None:
        self.start_calls += 1

    def check_connection(self) -> None:
        self.check_calls += 1
        if self.error is not None:
            raise self.error

    def dispose(self) -> None:
        self.dispose_calls += 1


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        _env_file=None,
        app_name="test-ecommerce-api",
        app_env="test",
        app_version="test-version",
        database_url=None,
        db_host=None,
        db_port=None,
        db_name=None,
        db_user=None,
        db_password=None,
        cors_allowed_origins=(
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ),
    )


@pytest.fixture
def app_builder(
    test_settings: Settings,
) -> Callable[[FakeDatabase | None], tuple[object, FakeDatabase]]:
    def build(database: FakeDatabase | None = None):
        resource = database or FakeDatabase()
        app = create_app(
            settings=test_settings,
            database_factory=lambda _: resource,
        )
        return app, resource

    return build
