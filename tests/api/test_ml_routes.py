"""Offline HTTP and OpenAPI contracts for frozen historical ML routes."""

from __future__ import annotations

import ast
from contextlib import asynccontextmanager
from importlib import resources
import json
from pathlib import Path
import socket
import sys
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, Request
import httpx
import pytest

import src.api.routers.ml as ml_router_module
import src.api.services.ml as ml_service_module
from src.api.core.exceptions import register_exception_handlers
from src.api.routers.ml import router
from src.api.schemas.ml import (
    MLEvaluationSummaryResponse,
    MLLimitationsResponse,
    MLMetadataResponse,
    MLMonthlyEvaluationResponse,
)
from src.api.services.ml import MLInsightsService, load_ml_snapshot


ML_PATHS = (
    "/api/v1/ml/metadata",
    "/api/v1/ml/evaluation/summary",
    "/api/v1/ml/evaluation/monthly",
    "/api/v1/ml/limitations",
)

RESPONSE_MODELS = {
    "/api/v1/ml/metadata": MLMetadataResponse,
    "/api/v1/ml/evaluation/summary": MLEvaluationSummaryResponse,
    "/api/v1/ml/evaluation/monthly": MLMonthlyEvaluationResponse,
    "/api/v1/ml/limitations": MLLimitationsResponse,
}

EXPECTED_SCHEMA_NAMES = {
    "/api/v1/ml/metadata": "MLMetadataResponse",
    "/api/v1/ml/evaluation/summary": "MLEvaluationSummaryResponse",
    "/api/v1/ml/evaluation/monthly": "MLMonthlyEvaluationResponse",
    "/api/v1/ml/limitations": "MLLimitationsResponse",
}

EXPECTED_FEATURES = (
    "purchase_hour",
    "purchase_day_of_week",
    "purchase_month",
    "purchase_quarter",
    "purchase_is_weekend",
    "customer_state",
    "customer_latitude",
    "customer_longitude",
    "customer_has_gps",
)

EXPECTED_GLOBAL_METRICS = {
    "average_precision": 0.052363,
    "roc_auc": 0.561720,
    "brier_score": 0.184457,
    "log_loss": 0.556274,
    "ece": 0.360628,
}

EXPECTED_MONTHLY = (
    ("2018-05", 6749, 443, 0.065639, 0.088622, 0.547960, 0.155639, 0.292858, 675, 75, 0.111111, 0.169300, 1.692751),
    ("2018-06", 6096, 71, 0.011647, 0.034320, 0.730855, 0.171621, 0.385928, 610, 26, 0.042623, 0.366197, 3.659571),
    ("2018-07", 6156, 208, 0.033788, 0.062679, 0.590563, 0.191479, 0.383559, 616, 35, 0.056818, 0.168269, 1.681600),
    ("2018-08", 6351, 393, 0.061880, 0.059729, 0.519629, 0.220594, 0.386132, 636, 29, 0.045597, 0.073791, 0.736869),
)

EXPECTED_GOVERNANCE = {
    "experimental_evaluation": "GO",
    "generalization": "NO-GO",
    "production_readiness": "NO-GO",
    "holdout_locked": True,
    "inference_enabled": False,
    "operational_use_allowed": False,
}

EXPECTED_WARNINGS = (
    ("HISTORICAL_EXPERIMENT_ONLY", "This API exposes frozen historical experimental results only."),
    ("EXPERIMENTAL_GO_SCOPE", "Experimental Evaluation GO means that the frozen evaluation procedure is technically interpretable; it is not approval of model performance, generalization, or production use."),
    ("UNCALIBRATED_RAW_SCORES", "The recorded raw scores are uncalibrated ranking scores and must not be interpreted as reliable delay estimates."),
    ("RETROSPECTIVE_MONTHLY_POLICY", "The recorded Top 10% policy was evaluated retrospectively on complete monthly batches and does not support single-order decisions."),
    ("WEAK_TEMPORAL_GENERALIZATION", "Generalization was weak and temporally unstable; the final decision is NO-GO."),
    ("DELIVERED_ORDER_SELECTION_BIAS", "The supervised population includes only orders that were ultimately delivered and evaluable."),
    ("NO_OPERATIONAL_VALIDATION", "No business-cost, live-environment, or operational intervention validation was completed."),
    ("NO_REAL_TIME_INFERENCE", "This API does not load a model and does not provide real-time or batch inference."),
    ("NO_PRODUCTION_AUTHORIZATION", "The historical candidate is not authorized for production use, automated alerts, or operational decisions."),
)

EXPECTED_SOURCE_COMMIT = "fc4ebdd9a72ab196987de4fa693b4f262773a7b6"
EXPECTED_CANDIDATE_SHA256 = (
    "92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48"
)
EXPECTED_PROTOCOL_SHA256 = (
    "435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22"
)

MISSING = object()


def build_test_app(service: Any = MISSING) -> FastAPI:
    app = FastAPI()

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next):
        request_id = str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    register_exception_handlers(app)
    if service is not MISSING:
        app.state.ml_insights_service = service
    app.include_router(router, prefix="/api/v1")
    return app


@asynccontextmanager
async def client_for(app: FastAPI):
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        yield client


@pytest.fixture
def service() -> MLInsightsService:
    return MLInsightsService(load_ml_snapshot())


@pytest.mark.anyio
@pytest.mark.parametrize("path", ML_PATHS)
async def test_four_routes_return_declared_http_contracts(
    service: MLInsightsService,
    path: str,
) -> None:
    app = build_test_app(service)
    async with client_for(app) as client:
        response = await client.get(path)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    payload = response.json()
    assert set(payload) == {"data", "meta"}
    assert RESPONSE_MODELS[path].model_validate_json(response.text)


@pytest.mark.anyio
async def test_metadata_response_preserves_historical_contract(
    service: MLInsightsService,
) -> None:
    async with client_for(build_test_app(service)) as client:
        payload = (await client.get(ML_PATHS[0])).json()["data"]
    assert payload["model"] == {
        "version": "strict_v1_logistic_top10_v1",
        "algorithm": "LogisticRegression",
        "configuration": {"class_weight": "balanced", "random_state": 42},
        "score_type": "uncalibrated_raw_ranking_score",
    }
    assert payload["prediction_objective"]["target"] == "is_delayed"
    assert payload["prediction_objective"]["intended_prediction_time"] == "order_creation"
    assert tuple(item["name"] for item in payload["feature_contract"]["features"]) == (
        EXPECTED_FEATURES
    )
    assert payload["populations"]["supervised"] == {
        "total_orders": 96470,
        "on_time_orders": 89936,
        "delayed_orders": 6534,
        "excluded_orders": 2971,
        "selection": "delivered_and_evaluable_orders_only",
    }
    training = payload["populations"]["final_training"]
    assert (training["total_orders"], training["delayed_orders"]) == (47794, 2387)
    assert training["purchase_cutoff_exclusive"] == "2018-02-01"
    assert payload["calibration"]["status"] == "uncalibrated_raw"
    assert payload["alert_policy"]["name"] == "monthly_top_10_percent"
    assert payload["alert_policy"]["real_time_supported"] is False


@pytest.mark.anyio
async def test_evaluation_summary_preserves_exact_historical_metrics(
    service: MLInsightsService,
) -> None:
    async with client_for(build_test_app(service)) as client:
        payload = (await client.get(ML_PATHS[1])).json()["data"]
    assert payload["period"] == {
        "start": "2018-05-01",
        "end_exclusive": "2018-09-01",
        "months": ["2018-05", "2018-06", "2018-07", "2018-08"],
    }
    assert payload["population"] == {
        "total_orders": 25352,
        "delayed_orders": 1115,
        "on_time_orders": 24237,
        "prevalence": 0.043981,
    }
    assert payload["global_metrics"] == EXPECTED_GLOBAL_METRICS
    top = payload["top_10_percent"]
    assert (
        top["alerts"],
        top["true_positives"],
        top["false_positives"],
        top["false_negatives"],
        top["lift"],
    ) == (2537, 165, 2372, 950, 1.478771)
    assert top["aggregation"] == "retrospective_monthly_selections_concatenated"


@pytest.mark.anyio
async def test_monthly_response_preserves_exact_values_and_order(
    service: MLInsightsService,
) -> None:
    async with client_for(build_test_app(service)) as client:
        response = (await client.get(ML_PATHS[2])).json()
    actual = tuple(
        (
            row["period"],
            row["total_orders"],
            row["delayed_orders"],
            row["prevalence"],
            row["average_precision"],
            row["roc_auc"],
            row["brier_score"],
            row["ece"],
            row["top_10_percent"]["alerts"],
            row["top_10_percent"]["true_positives"],
            row["top_10_percent"]["precision"],
            row["top_10_percent"]["recall"],
            row["top_10_percent"]["lift"],
        )
        for row in response["data"]
    )
    assert actual == EXPECTED_MONTHLY
    assert response["meta"]["period_format"] == "YYYY-MM"
    assert response["meta"]["ordering"] == "ascending"


@pytest.mark.anyio
async def test_limitations_response_contains_required_governance_notices(
    service: MLInsightsService,
) -> None:
    async with client_for(build_test_app(service)) as client:
        limitations = (await client.get(ML_PATHS[3])).json()["data"]["limitations"]
    codes = tuple(item["code"] for item in limitations)
    assert len(codes) == len(set(codes)) == 9
    assert "UNCALIBRATED_RAW_SCORES" in codes
    assert "WEAK_TEMPORAL_GENERALIZATION" in codes
    assert "NO_OPERATIONAL_VALIDATION" in codes
    assert "HOLDOUT_REUSE_PROHIBITED" in codes


@pytest.mark.anyio
@pytest.mark.parametrize("path", ML_PATHS)
async def test_every_route_preserves_common_governance_and_provenance(
    service: MLInsightsService,
    path: str,
) -> None:
    async with client_for(build_test_app(service)) as client:
        meta = (await client.get(path)).json()["meta"]
    assert meta["historical"] is True
    assert meta["api_version"] == "v1"
    assert meta["snapshot_schema_version"] == "1.0.0"
    assert meta["ratio_scale"] == "0-1"
    assert meta["numeric_serialization"] == "number"
    assert meta["governance"] == EXPECTED_GOVERNANCE
    assert tuple((item["code"], item["message"]) for item in meta["warnings"]) == (
        EXPECTED_WARNINGS
    )
    provenance = meta["provenance"]
    assert provenance["phase_5_source_commit"] == EXPECTED_SOURCE_COMMIT
    assert provenance["candidate_sha256"] == EXPECTED_CANDIDATE_SHA256
    assert provenance["protocol_sha256"] == EXPECTED_PROTOCOL_SHA256


def all_keys(value: Any) -> set[str]:
    if isinstance(value, dict):
        return set(value).union(*(all_keys(item) for item in value.values()))
    if isinstance(value, list):
        return set().union(*(all_keys(item) for item in value))
    return set()


@pytest.mark.anyio
async def test_json_serialization_is_historical_aggregate_only(
    service: MLInsightsService,
) -> None:
    async with client_for(build_test_app(service)) as client:
        payloads = [(await client.get(path)).json() for path in ML_PATHS]
    metadata, summary, monthly, _ = payloads
    assert isinstance(metadata["data"]["populations"]["supervised"]["total_orders"], int)
    assert isinstance(metadata["meta"]["governance"]["holdout_locked"], bool)
    assert isinstance(summary["data"]["global_metrics"]["roc_auc"], float)
    assert summary["data"]["period"]["start"] == "2018-05-01"
    assert isinstance(monthly["data"], list)
    assert all(len(row["period"]) == 7 and row["period"][4] == "-" for row in monthly["data"])
    keys = set().union(*(all_keys(payload) for payload in payloads))
    assert "probability" not in keys
    assert keys.isdisjoint({"order_id", "customer_id", "seller_id", "review_id"})


@pytest.mark.anyio
@pytest.mark.parametrize("path", ML_PATHS)
@pytest.mark.parametrize(
    "state",
    ["missing", "none", "wrong-type"],
)
async def test_unavailable_service_returns_sanitized_503_without_fallback(
    path: str,
    state: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("snapshot fallback attempted")

    monkeypatch.setattr(ml_service_module, "load_ml_snapshot", fail)
    monkeypatch.setattr(resources, "files", fail)
    if state == "missing":
        app = build_test_app()
    elif state == "none":
        app = build_test_app(None)
    else:
        app = build_test_app({"path": "C:/private/snapshot.json"})
    async with client_for(app) as client:
        response = await client.get(path)
    assert response.status_code == 503
    assert response.json() == {
        "error": {
            "code": "ML_INSIGHTS_UNAVAILABLE",
            "message": "ML insights are temporarily unavailable",
            "request_id": response.headers["X-Request-ID"],
        }
    }
    lowered = response.text.lower()
    assert "private" not in lowered
    assert "input_value" not in lowered
    assert "traceback" not in lowered


@pytest.mark.anyio
@pytest.mark.parametrize("path", ML_PATHS)
@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
async def test_mutating_http_methods_are_not_supported(path: str, method: str) -> None:
    async with client_for(build_test_app()) as client:
        response = await client.request(method, path)
    assert response.status_code == 405


def test_router_exposes_only_four_get_paths_and_no_inference_routes() -> None:
    routes = tuple(route for route in router.routes if hasattr(route, "methods"))
    assert router.prefix == "/ml"
    assert router.tags == ["ml-insights"]
    assert tuple(route.path for route in routes) == (
        "/ml/metadata",
        "/ml/evaluation/summary",
        "/ml/evaluation/monthly",
        "/ml/limitations",
    )
    assert all(route.methods == {"GET"} for route in routes)
    paths = " ".join(route.path for route in routes).lower()
    assert all(term not in paths for term in ("predict", "score", "infer", "batch", "order"))


def test_openapi_documents_exact_read_only_ml_contracts(
    service: MLInsightsService,
) -> None:
    schema = build_test_app(service).openapi()
    ml_paths = {path: item for path, item in schema["paths"].items() if "/ml/" in path}
    assert set(ml_paths) == set(ML_PATHS)
    expected_summaries = {
        ML_PATHS[0]: "Get frozen historical ML metadata",
        ML_PATHS[1]: "Get frozen historical ML evaluation summary",
        ML_PATHS[2]: "Get frozen monthly ML evaluation results",
        ML_PATHS[3]: "Get ML governance limitations and warnings",
    }
    for path, path_item in ml_paths.items():
        assert set(path_item) == {"get"}
        operation = path_item["get"]
        assert operation["summary"] == expected_summaries[path]
        assert operation["tags"] == ["ml-insights"]
        assert "requestBody" not in operation
        assert operation.get("parameters", []) == []
        assert "503" in operation["responses"]
        schema_ref = operation["responses"]["200"]["content"]["application/json"][
            "schema"
        ]["$ref"]
        assert schema_ref == f"#/components/schemas/{EXPECTED_SCHEMA_NAMES[path]}"
    assert "no model is loaded" in ml_paths[ML_PATHS[0]]["get"]["description"].lower()
    assert "not recomputed" in ml_paths[ML_PATHS[1]]["get"]["description"].lower()
    assert "may through august 2018" in ml_paths[ML_PATHS[2]]["get"]["description"].lower()
    assert "not a real-time alert policy" in ml_paths[ML_PATHS[2]]["get"]["description"].lower()
    assert "not approved for generalization" in ml_paths[ML_PATHS[3]]["get"]["description"].lower()
    operation_ids = " ".join(
        item["get"]["operationId"] for item in ml_paths.values()
    ).lower()
    assert all(term not in operation_ids for term in ("predict", "score", "inference"))


@pytest.mark.anyio
async def test_repeated_requests_are_deterministic(service: MLInsightsService) -> None:
    async with client_for(build_test_app(service)) as client:
        for path in ML_PATHS:
            first = (await client.get(path)).json()
            second = (await client.get(path)).json()
            assert first == second


@pytest.mark.anyio
async def test_independent_apps_do_not_share_service_state() -> None:
    first_service = MLInsightsService(load_ml_snapshot())
    second_service = MLInsightsService(load_ml_snapshot())
    first_app = build_test_app(first_service)
    second_app = build_test_app(second_service)
    assert first_app.state.ml_insights_service is first_service
    assert second_app.state.ml_insights_service is second_service
    assert first_app.state.ml_insights_service is not second_app.state.ml_insights_service
    async with client_for(first_app) as first_client, client_for(second_app) as second_client:
        assert (await first_client.get(ML_PATHS[0])).json() == (
            await second_client.get(ML_PATHS[0])
        ).json()


@pytest.mark.anyio
async def test_routes_perform_no_loading_database_or_metric_recalculation(
    service: MLInsightsService,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("unexpected external access")

    monkeypatch.setattr(ml_service_module, "load_ml_snapshot", fail)
    monkeypatch.setattr(resources, "files", fail)
    monkeypatch.setattr(Path, "read_bytes", fail)
    monkeypatch.setattr(Path, "read_text", fail)
    monkeypatch.setattr(socket, "create_connection", fail)
    before = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    async with client_for(build_test_app(service)) as client:
        for path in ML_PATHS:
            assert (await client.get(path)).status_code == 200
    after = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    assert after == before


def test_router_source_is_thin_and_has_no_runtime_ml_or_database_access() -> None:
    source = Path(ml_router_module.__file__).read_text(encoding="utf-8")
    tree = ast.parse(source)
    imported_modules = {
        node.module
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module is not None
    }
    service_calls = {
        node.func.attr
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Attribute)
        and isinstance(node.func.value, ast.Name)
        and node.func.value.id == "service"
    }
    assert service_calls == {
        "get_metadata",
        "get_evaluation_summary",
        "get_monthly_evaluation",
        "get_limitations",
    }
    assert "src.api.dependencies.database" not in imported_modules
    assert "src.api.repositories.analytics" not in imported_modules
    assert "src.ml" not in imported_modules
    assert not any(isinstance(node, ast.BinOp) for node in ast.walk(tree))
    assert not any(
        isinstance(value, MLInsightsService)
        for name, value in vars(ml_router_module).items()
        if name != "MLInsightsService"
    )
