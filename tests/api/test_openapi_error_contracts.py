"""OpenAPI response metadata must match the existing normalized runtime errors."""

from __future__ import annotations


ANALYTICS_PATHS = {
    "/api/v1/analytics/overview",
    "/api/v1/analytics/sales/monthly",
    "/api/v1/analytics/categories",
    "/api/v1/analytics/sellers",
    "/api/v1/analytics/delivery/monthly",
    "/api/v1/analytics/reviews/monthly",
    "/api/v1/analytics/delivery-satisfaction",
}

ANALYTICS_VALIDATION_PATHS = {
    "/api/v1/analytics/sales/monthly",
    "/api/v1/analytics/categories",
    "/api/v1/analytics/sellers",
    "/api/v1/analytics/delivery/monthly",
    "/api/v1/analytics/reviews/monthly",
}

ML_PATHS = {
    "/api/v1/ml/metadata",
    "/api/v1/ml/evaluation/summary",
    "/api/v1/ml/evaluation/monthly",
    "/api/v1/ml/limitations",
}

SUCCESS_SCHEMAS = {
    "/api/v1/analytics/overview": "AnalyticsResponse_GlobalKpis_AnalyticsMeta_",
    "/api/v1/analytics/sales/monthly": (
        "AnalyticsResponse_list_MonthlySales__PeriodMeta_"
    ),
    "/api/v1/analytics/categories": (
        "AnalyticsResponse_list_CategorySales__PaginationMeta_"
    ),
    "/api/v1/analytics/sellers": (
        "AnalyticsResponse_list_SellerPerformance__PaginationMeta_"
    ),
    "/api/v1/analytics/delivery/monthly": (
        "AnalyticsResponse_list_DeliveryPerformance__PeriodMeta_"
    ),
    "/api/v1/analytics/reviews/monthly": (
        "AnalyticsResponse_list_CustomerSatisfaction__PeriodMeta_"
    ),
    "/api/v1/analytics/delivery-satisfaction": (
        "AnalyticsResponse_list_DeliverySatisfaction__AnalyticsMeta_"
    ),
    "/api/v1/health/live": "LivenessResponse",
    "/api/v1/health/ready": "ReadinessResponse",
    "/api/v1/ml/metadata": "MLMetadataResponse",
    "/api/v1/ml/evaluation/summary": "MLEvaluationSummaryResponse",
    "/api/v1/ml/evaluation/monthly": "MLMonthlyEvaluationResponse",
    "/api/v1/ml/limitations": "MLLimitationsResponse",
}


def _schema_ref(operation: dict, status: str) -> str:
    return operation["responses"][status]["content"]["application/json"]["schema"][
        "$ref"
    ]


def test_analytics_openapi_uses_normalized_error_response(app_builder) -> None:
    app, _ = app_builder()
    paths = app.openapi()["paths"]

    for path in ANALYTICS_PATHS:
        operation = paths[path]["get"]
        assert _schema_ref(operation, "503") == "#/components/schemas/ErrorResponse"
        if path in ANALYTICS_VALIDATION_PATHS:
            assert _schema_ref(operation, "422") == "#/components/schemas/ErrorResponse"
        else:
            assert "422" not in operation["responses"]
        assert "HTTPValidationError" not in str(operation["responses"])


def test_health_and_ml_error_contracts_remain_unchanged(app_builder) -> None:
    app, _ = app_builder()
    paths = app.openapi()["paths"]

    readiness = paths["/api/v1/health/ready"]["get"]
    assert _schema_ref(readiness, "503") == "#/components/schemas/ReadinessResponse"
    for path in ML_PATHS:
        assert _schema_ref(paths[path]["get"], "503") == (
            "#/components/schemas/ErrorResponse"
        )


def test_all_thirteen_success_contracts_remain_intact(app_builder) -> None:
    app, _ = app_builder()
    paths = app.openapi()["paths"]

    assert set(paths) == set(SUCCESS_SCHEMAS)
    for path, schema_name in SUCCESS_SCHEMAS.items():
        assert set(paths[path]) == {"get"}
        assert _schema_ref(paths[path]["get"], "200") == (
            f"#/components/schemas/{schema_name}"
        )


def test_analytics_query_constraints_and_defaults_remain_intact(app_builder) -> None:
    app, _ = app_builder()
    paths = app.openapi()["paths"]

    category_parameters = {
        parameter["name"]: parameter
        for parameter in paths["/api/v1/analytics/categories"]["get"]["parameters"]
    }
    assert category_parameters["limit"]["schema"] == {
        "type": "integer",
        "maximum": 100,
        "minimum": 1,
        "description": "Number of rows, from 1 through 100",
        "default": 20,
        "title": "Limit",
    }
    assert category_parameters["offset"]["schema"]["default"] == 0
    assert category_parameters["sort_by"]["schema"]["default"] == "total_sales"
    assert category_parameters["sort_order"]["schema"]["default"] == "desc"

    for path in (
        "/api/v1/analytics/sales/monthly",
        "/api/v1/analytics/delivery/monthly",
        "/api/v1/analytics/reviews/monthly",
    ):
        parameters = {item["name"]: item for item in paths[path]["get"]["parameters"]}
        assert set(parameters) == {"start_date", "end_date"}
        assert all(item["required"] is False for item in parameters.values())
