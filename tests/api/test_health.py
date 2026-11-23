"""Liveness, readiness and CORS behavior tests."""

import pytest

from src.api.core.config import Settings
from src.api.core.database import DatabaseManager
from src.api.core.exceptions import (
    DatabaseNotConfiguredError,
    DatabaseUnavailableError,
)
from src.api.main import create_app
from tests.api.conftest import FakeDatabase, api_client


@pytest.mark.anyio
async def test_liveness_is_independent_from_database(app_builder) -> None:
    database = FakeDatabase(error=AssertionError("database must not be called"))
    app, _ = app_builder(database)
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/live")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "test-ecommerce-api",
        "version": "test-version",
    }
    assert database.check_calls == 0
    assert response.headers["X-Request-ID"]


@pytest.mark.anyio
async def test_readiness_returns_200_when_database_is_available(app_builder) -> None:
    app, database = app_builder()
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "available"}
    assert database.check_calls == 1


@pytest.mark.anyio
async def test_readiness_returns_503_when_database_is_unavailable(app_builder) -> None:
    database = FakeDatabase(
        error=DatabaseUnavailableError("postgresql://user:secret@host/db")
    )
    app, _ = app_builder(database)
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/ready")

    assert response.status_code == 503
    assert response.json() == {
        "status": "not_ready",
        "database": "unavailable",
    }
    assert "secret" not in response.text


@pytest.mark.anyio
async def test_readiness_returns_503_on_simulated_timeout(app_builder) -> None:
    database = FakeDatabase(error=DatabaseUnavailableError("pool timeout"))
    app, _ = app_builder(database)
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/ready")
    assert response.status_code == 503


@pytest.mark.anyio
async def test_readiness_returns_503_when_database_is_not_configured(
    test_settings: Settings,
) -> None:
    app = create_app(
        settings=test_settings,
        database_factory=DatabaseManager,
    )
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/ready")
        live_response = await client.get("/api/v1/health/live")

    assert response.status_code == 503
    assert response.json()["status"] == "not_ready"
    assert live_response.status_code == 200


@pytest.mark.anyio
async def test_readiness_handles_explicit_not_configured_error(app_builder) -> None:
    app, _ = app_builder(FakeDatabase(error=DatabaseNotConfiguredError()))
    async with api_client(app) as client:
        response = await client.get("/api/v1/health/ready")
    assert response.status_code == 503


@pytest.mark.anyio
async def test_cors_allows_configured_local_origin(app_builder) -> None:
    app, _ = app_builder()
    async with api_client(app) as client:
        response = await client.options(
            "/api/v1/health/live",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
            },
        )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


@pytest.mark.anyio
async def test_cors_does_not_allow_unknown_origin(app_builder) -> None:
    app, _ = app_builder()
    async with api_client(app) as client:
        response = await client.options(
            "/api/v1/health/live",
            headers={
                "Origin": "https://untrusted.example",
                "Access-Control-Request-Method": "GET",
            },
        )
    assert "access-control-allow-origin" not in response.headers
