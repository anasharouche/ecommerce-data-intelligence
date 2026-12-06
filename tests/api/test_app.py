"""Application factory, route and lifecycle tests."""

from unittest.mock import patch

import pytest

from src.api.main import app as imported_app
from src.api.services.ml import MLInsightsService, load_ml_snapshot
from tests.api.conftest import api_client


def test_module_import_does_not_create_database_resource() -> None:
    assert not hasattr(imported_app.state, "database")
    assert imported_app.state.ml_insights_service is None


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
    description = schema["info"]["description"]
    assert "frozen historical experimental ML insights" in description
    assert "do not serve a model" in description
    assert "generalization and production readiness remain NO-GO" in description


def test_health_analytics_and_ml_routes_are_registered(app_builder) -> None:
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
        "/api/v1/ml/metadata",
        "/api/v1/ml/evaluation/summary",
        "/api/v1/ml/evaluation/monthly",
        "/api/v1/ml/limitations",
    }


@pytest.mark.anyio
async def test_lifespan_starts_and_disposes_one_database_resource(app_builder) -> None:
    with patch("src.api.main.load_ml_snapshot", wraps=load_ml_snapshot) as loader:
        app, database = app_builder()

        assert loader.call_count == 0
        assert app.state.ml_insights_service is None
        assert database.start_calls == 0
        assert database.dispose_calls == 0
        async with api_client(app):
            assert loader.call_count == 1
            assert isinstance(app.state.ml_insights_service, MLInsightsService)
            assert database.start_calls == 1
            assert database.dispose_calls == 0
        assert app.state.ml_insights_service is None
        assert database.dispose_calls == 1
