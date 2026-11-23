"""Offline HTTP contracts for the seven analytics routes."""

import pytest

from src.api.dependencies.database import get_analytics_repository
from tests.api.conftest import api_client
from tests.api.test_analytics_services import FakeRepository


def _override_repository(app, repository: FakeRepository) -> None:
    app.dependency_overrides[get_analytics_repository] = lambda: repository


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("path", "expected_scope", "expects_list"),
    [
        ("/api/v1/analytics/overview", "all_time", False),
        ("/api/v1/analytics/sales/monthly", "all_time", True),
        ("/api/v1/analytics/categories", "all_time", True),
        ("/api/v1/analytics/sellers", "all_time", True),
        ("/api/v1/analytics/delivery/monthly", "all_time", True),
        ("/api/v1/analytics/reviews/monthly", "all_time", True),
        ("/api/v1/analytics/delivery-satisfaction", "all_time", True),
    ],
)
async def test_seven_analytics_routes_return_stable_contracts(
    app_builder,
    path: str,
    expected_scope: str,
    expects_list: bool,
) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        response = await client.get(path)

    assert response.status_code == 200
    payload = response.json()
    assert set(payload) == {"data", "meta"}
    assert isinstance(payload["data"], list) is expects_list
    assert payload["meta"]["scope"] == expected_scope
    assert payload["meta"]["percentage_scale"] == "0-100"
    assert payload["meta"]["decimal_serialization"] == "string"


@pytest.mark.anyio
async def test_http_json_preserves_money_percentages_nulls_and_dates(app_builder) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        overview = await client.get("/api/v1/analytics/overview")
        monthly = await client.get("/api/v1/analytics/sales/monthly")

    overview_data = overview.json()["data"]
    monthly_data = monthly.json()["data"][0]
    assert overview_data["total_sales"] == "15843553.240000000000000001"
    assert overview_data["delay_rate"] == "6.77"
    assert overview_data["avg_delivery_days"] is None
    assert monthly_data["sales_month"] == "2018-01-01"
    assert monthly_data["sales_growth_pct"] is None


@pytest.mark.anyio
async def test_pagination_and_sort_metadata_are_bounded(app_builder) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        response = await client.get(
            "/api/v1/analytics/categories",
            params={
                "limit": 25,
                "offset": 10,
                "sort_by": "sales_rank",
                "sort_order": "asc",
            },
        )

    assert response.status_code == 200
    meta = response.json()["meta"]
    assert meta["limit"] == 25
    assert meta["offset"] == 10
    assert meta["sort_by"] == "sales_rank"
    assert meta["sort_order"] == "asc"


@pytest.mark.anyio
@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "sort_by=unsafe_column",
        "sort_order=sideways",
    ],
)
async def test_invalid_pagination_and_sort_are_rejected(
    app_builder,
    query: str,
) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        response = await client.get(f"/api/v1/analytics/categories?{query}")

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.anyio
async def test_temporal_filters_and_invalid_ranges(app_builder) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        valid = await client.get(
            "/api/v1/analytics/delivery/monthly",
            params={"start_date": "2018-01-01", "end_date": "2018-02-01"},
        )
        invalid_format = await client.get(
            "/api/v1/analytics/reviews/monthly?start_date=not-a-date"
        )
        reversed_range = await client.get(
            "/api/v1/analytics/sales/monthly",
            params={"start_date": "2018-03-01", "end_date": "2018-01-01"},
        )

    assert valid.status_code == 200
    assert valid.json()["meta"]["scope"] == "filtered_period"
    assert invalid_format.status_code == 422
    assert reversed_range.status_code == 422
    assert reversed_range.json()["error"]["code"] == "INVALID_DATE_RANGE"


@pytest.mark.anyio
async def test_database_unavailable_is_sanitized(app_builder) -> None:
    repository = FakeRepository()
    repository.fail = True
    app, _ = app_builder()
    _override_repository(app, repository)

    async with api_client(app) as client:
        response = await client.get("/api/v1/analytics/overview")

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "ANALYTICS_DATABASE_UNAVAILABLE"
    assert "secret" not in response.text
    assert "dsn" not in response.text.lower()


@pytest.mark.anyio
async def test_health_routes_remain_compatible(app_builder) -> None:
    app, _ = app_builder()
    _override_repository(app, FakeRepository())

    async with api_client(app) as client:
        live = await client.get("/api/v1/health/live")
        ready = await client.get("/api/v1/health/ready")

    assert live.status_code == 200
    assert ready.status_code == 200


def test_openapi_documents_percentage_scale_and_decimal_strings(app_builder) -> None:
    app, _ = app_builder()
    schema_text = str(app.openapi())

    assert "Percentage points on the 0-100 scale" in schema_text
    assert "Exact BRL amount as a string" in schema_text
