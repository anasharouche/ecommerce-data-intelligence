"""Application factory, route and lifecycle tests."""

import pytest

from src.api.main import app as imported_app
from tests.api.conftest import api_client


def test_module_import_does_not_create_database_resource() -> None:
    assert not hasattr(imported_app.state, "database")


@pytest.mark.anyio
async def test_application_metadata_and_openapi(app_builder) -> None:
    app, _ = app_builder()
    async with api_client(app) as client:
        docs_response = await client.get("/docs")
        openapi_response = await client.get("/openapi.json")

    assert docs_response.status_code == 200
    assert openapi_response.status_code == 200
    schema = openapi_response.json()
    assert schema["info"]["title"] == "E-Commerce Data Intelligence API"
    assert schema["info"]["version"] == "test-version"


def test_health_and_phase_63_analytics_routes_are_registered(app_builder) -> None:
    app, _ = app_builder()
    api_paths = {
        path for path in app.openapi()["paths"] if path.startswith("/api/")
    }
    assert api_paths == {
        "/api/v1/health/live",
        "/api/v1/health/ready",
        "/api/v1/analytics/overview",
        "/api/v1/analytics/sales/monthly",
        "/api/v1/analytics/categories",
        "/api/v1/analytics/sellers",
        "/api/v1/analytics/delivery/monthly",
        "/api/v1/analytics/reviews/monthly",
        "/api/v1/analytics/delivery-satisfaction",
    }


@pytest.mark.anyio
async def test_lifespan_starts_and_disposes_one_database_resource(app_builder) -> None:
    app, database = app_builder()

    assert database.start_calls == 0
    assert database.dispose_calls == 0
    async with api_client(app):
        assert database.start_calls == 1
        assert database.dispose_calls == 0
    assert database.dispose_calls == 1
