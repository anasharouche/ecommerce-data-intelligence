"""Offline integration tests for ML Insights in the real application lifecycle."""

from __future__ import annotations

from copy import deepcopy
import json
import logging
from pathlib import Path
import socket
import sys
from typing import Any, Callable
from unittest.mock import Mock

import httpx
from pydantic import ValidationError
import pytest

import src.api.main as main_module
import src.api.services.ml as ml_service_module
from src.api.core.exceptions import DatabaseUnavailableError
from src.api.dependencies.database import get_analytics_repository
from src.api.main import create_app
from src.api.schemas.analytics import (
    CategorySalesResponse,
    CustomerSatisfactionResponse,
    DeliveryPerformanceResponse,
    DeliverySatisfactionResponse,
    MonthlySalesResponse,
    OverviewResponse,
    SellerPerformanceResponse,
)
from src.api.schemas.ml import (
    CANDIDATE_SHA256,
    CANONICAL_WARNINGS,
    PHASE_5_SOURCE_COMMIT,
    PROTOCOL_SHA256,
    MLEvaluationSummaryResponse,
    MLLimitationsResponse,
    MLMetadataResponse,
    MLMonthlyEvaluationResponse,
)
from src.api.services.ml import (
    MLSnapshotLoadError,
    MLInsightsService,
    load_ml_snapshot,
)
from tests.api.conftest import FakeDatabase, api_client
from tests.api.test_analytics_services import FakeRepository


ML_PATHS = (
    "/api/v1/ml/metadata",
    "/api/v1/ml/evaluation/summary",
    "/api/v1/ml/evaluation/monthly",
    "/api/v1/ml/limitations",
)

ANALYTICS_PATHS = (
    "/api/v1/analytics/overview",
    "/api/v1/analytics/sales/monthly",
    "/api/v1/analytics/categories",
    "/api/v1/analytics/sellers",
    "/api/v1/analytics/delivery/monthly",
    "/api/v1/analytics/reviews/monthly",
    "/api/v1/analytics/delivery-satisfaction",
)

ANALYTICS_RESPONSE_MODELS = (
    OverviewResponse,
    MonthlySalesResponse,
    CategorySalesResponse,
    SellerPerformanceResponse,
    DeliveryPerformanceResponse,
    CustomerSatisfactionResponse,
    DeliverySatisfactionResponse,
)

RESPONSE_MODELS = (
    MLMetadataResponse,
    MLEvaluationSummaryResponse,
    MLMonthlyEvaluationResponse,
    MLLimitationsResponse,
)

EXPECTED_GOVERNANCE = {
    "experimental_evaluation": "GO",
    "generalization": "NO-GO",
    "production_readiness": "NO-GO",
    "holdout_locked": True,
    "inference_enabled": False,
    "operational_use_allowed": False,
}

EXPECTED_WARNING_CODES = tuple(code for code, _ in CANONICAL_WARNINGS)

SNAPSHOT_PATH = (
    Path(__file__).parents[2]
    / "src"
    / "api"
    / "resources"
    / "phase_5_publication_v1.json"
)


def approved_payload() -> dict[str, Any]:
    return json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))


def write_payload(tmp_path: Path, payload: dict[str, Any]) -> Path:
    path = tmp_path / "controlled-snapshot.json"
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return path


class PermissionDeniedResource:
    def read_bytes(self) -> bytes:
        raise PermissionError("C:/private/ml/snapshot.json")


def controlled_loader(
    case: str,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Callable[[], object]:
    if case == "missing-resource":
        return lambda: load_ml_snapshot(resource=tmp_path / "missing.json")
    if case == "missing-package":
        def missing_package(*args, **kwargs):
            raise ModuleNotFoundError("No module named private_snapshot_package")

        monkeypatch.setattr(ml_service_module.resources, "files", missing_package)
        return load_ml_snapshot
    if case == "permission":
        return lambda: load_ml_snapshot(
            resource=PermissionDeniedResource(),  # type: ignore[arg-type]
        )
    if case == "malformed-json":
        path = tmp_path / "malformed.json"
        path.write_bytes(b"{not-json")
        return lambda: load_ml_snapshot(resource=path)
    if case == "invalid-utf8":
        path = tmp_path / "invalid-utf8.json"
        path.write_bytes(b"\xff\xfe\x00")
        return lambda: load_ml_snapshot(resource=path)

    payload = deepcopy(approved_payload())
    if case == "unsupported-version":
        payload["snapshot_schema_version"] = "2.0.0"
    elif case == "invalid-governance":
        payload["governance"]["production_readiness"] = "GO"
    elif case == "inconsistent-lift":
        payload["evaluation"]["top_10_percent"]["lift"] = 99.0
    else:
        raise AssertionError(f"unknown controlled case: {case}")
    path = write_payload(tmp_path, payload)
    return lambda: load_ml_snapshot(resource=path)


def application(test_settings, database: FakeDatabase):
    app = create_app(
        settings=test_settings,
        database_factory=lambda _: database,
    )
    app.dependency_overrides[get_analytics_repository] = FakeRepository
    return app


@pytest.mark.anyio
async def test_successful_lifespan_loads_once_and_serves_frozen_contracts(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database = FakeDatabase()
    loader = Mock(wraps=load_ml_snapshot)
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    app = application(test_settings, database)

    assert loader.call_count == 0
    assert app.state.ml_insights_service is None
    async with api_client(app) as client:
        service = app.state.ml_insights_service
        assert isinstance(service, MLInsightsService)
        assert loader.call_count == 1

        responses = [await client.get(path) for path in ML_PATHS]
        for response, model in zip(responses, RESPONSE_MODELS, strict=True):
            assert response.status_code == 200
            assert set(response.json()) == {"data", "meta"}
            model.model_validate_json(response.text)

        summary = responses[1].json()
        assert summary["data"]["global_metrics"] == {
            "average_precision": 0.052363,
            "roc_auc": 0.561720,
            "brier_score": 0.184457,
            "log_loss": 0.556274,
            "ece": 0.360628,
        }
        assert summary["data"]["top_10_percent"]["lift"] == 1.478771

        for response in responses:
            meta = response.json()["meta"]
            assert meta["governance"] == EXPECTED_GOVERNANCE
            assert tuple(item["code"] for item in meta["warnings"]) == (
                EXPECTED_WARNING_CODES
            )
            assert meta["provenance"]["phase_5_source_commit"] == PHASE_5_SOURCE_COMMIT
            assert meta["provenance"]["candidate_sha256"] == CANDIDATE_SHA256
            assert meta["provenance"]["protocol_sha256"] == PROTOCOL_SHA256

        first_service_id = id(app.state.ml_insights_service)
        assert (await client.get(ML_PATHS[0])).status_code == 200
        assert (await client.get(ML_PATHS[0])).status_code == 200
        assert loader.call_count == 1
        assert id(app.state.ml_insights_service) == first_service_id
        assert database.dispose_calls == 0

    assert app.state.ml_insights_service is None
    assert database.start_calls == 1
    assert database.dispose_calls == 1


@pytest.mark.anyio
async def test_separate_application_lifespans_do_not_share_services(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    loader = Mock(wraps=load_ml_snapshot)
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    first_database = FakeDatabase()
    second_database = FakeDatabase()
    first_app = application(test_settings, first_database)
    second_app = application(test_settings, second_database)

    async with first_app.router.lifespan_context(first_app):
        first_service = first_app.state.ml_insights_service
        assert isinstance(first_service, MLInsightsService)
    async with second_app.router.lifespan_context(second_app):
        second_service = second_app.state.ml_insights_service
        assert isinstance(second_service, MLInsightsService)

    assert loader.call_count == 2
    assert first_service is not second_service
    assert first_database.dispose_calls == 1
    assert second_database.dispose_calls == 1


@pytest.mark.anyio
@pytest.mark.parametrize(
    "case",
    [
        "missing-resource",
        "missing-package",
        "permission",
        "malformed-json",
        "invalid-utf8",
        "unsupported-version",
        "invalid-governance",
        "inconsistent-lift",
    ],
)
async def test_expected_ml_failure_is_isolated_and_safely_logged(
    case: str,
    test_settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    loader = Mock(side_effect=controlled_loader(case, tmp_path, monkeypatch))
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    database = FakeDatabase()
    app = application(test_settings, database)
    caplog.set_level(logging.WARNING)

    async with api_client(app) as client:
        assert app.state.ml_insights_service is None
        responses = []
        for index, path in enumerate(ML_PATHS):
            headers = {"X-Request-ID": "client-supplied-id"} if index == 0 else None
            response = await client.get(path, headers=headers)
            responses.append(response)
            assert response.status_code == 503
            assert response.json() == {
                "error": {
                    "code": "ML_INSIGHTS_UNAVAILABLE",
                    "message": "ML insights are temporarily unavailable",
                    "request_id": response.headers["X-Request-ID"],
                }
            }
            assert response.headers["X-Request-ID"] != "client-supplied-id"
            assert "private" not in response.text.lower()
            assert "input_value" not in response.text
            assert "traceback" not in response.text.lower()

        assert (await client.get("/api/v1/health/live")).status_code == 200
        assert (await client.get("/api/v1/health/ready")).status_code == 200
        assert (await client.get("/api/v1/analytics/overview")).status_code == 200
        assert loader.call_count == 1

    assert app.state.ml_insights_service is None
    assert database.start_calls == 1
    assert database.check_calls == 1
    assert database.dispose_calls == 1
    warning_messages = [
        record.getMessage()
        for record in caplog.records
        if record.name.endswith("src.api.main")
        and record.levelno == logging.WARNING
    ]
    assert warning_messages == [
        "ML insights initialization failed; historical ML endpoints are unavailable."
    ]
    captured = caplog.text.lower()
    assert "c:/private" not in captured
    assert "no module named" not in captured
    assert "input_value" not in captured
    assert "traceback" not in captured


@pytest.mark.anyio
async def test_unexpected_programming_failure_propagates_and_disposes_database(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def programming_failure():
        raise RuntimeError("C:/private/programming-defect")

    monkeypatch.setattr(main_module, "load_ml_snapshot", programming_failure)
    database = FakeDatabase()
    app = application(test_settings, database)

    with pytest.raises(RuntimeError, match="programming-defect"):
        async with app.router.lifespan_context(app):
            pass

    assert app.state.ml_insights_service is None
    assert database.start_calls == 1
    assert database.dispose_calls == 1


@pytest.mark.anyio
async def test_normal_requests_do_not_read_ml_files_after_initialization(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database = FakeDatabase()
    app = application(test_settings, database)
    before_modules = {
        name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")
    }

    async with app.router.lifespan_context(app):
        service = app.state.ml_insights_service
        assert isinstance(service, MLInsightsService)

        def fail(*args, **kwargs):
            raise AssertionError("unexpected post-initialization external access")

        monkeypatch.setattr(Path, "read_bytes", fail)
        monkeypatch.setattr(Path, "read_text", fail)
        monkeypatch.setattr(socket, "create_connection", fail)
        transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://testserver",
        ) as client:
            for path in ML_PATHS:
                assert (await client.get(path)).status_code == 200

    after_modules = {
        name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")
    }
    assert after_modules == before_modules
    assert database.dispose_calls == 1


def test_real_application_openapi_registers_exactly_thirteen_operations(
    test_settings,
) -> None:
    app = application(test_settings, FakeDatabase())
    schema = app.openapi()
    operations = {
        (method.upper(), path)
        for path, path_item in schema["paths"].items()
        if path.startswith("/api/")
        for method in path_item
        if method in {"get", "post", "put", "patch", "delete"}
    }
    assert len(operations) == 13
    assert sum(path.startswith("/api/v1/health/") for _, path in operations) == 2
    assert sum(path.startswith("/api/v1/analytics/") for _, path in operations) == 7
    ml_operations = {(method, path) for method, path in operations if "/ml/" in path}
    assert ml_operations == {("GET", path) for path in ML_PATHS}
    for path in ML_PATHS:
        operation = schema["paths"][path]["get"]
        assert "503" in operation["responses"]
        assert operation["tags"] == ["ml-insights"]
    description = schema["info"]["description"]
    assert "frozen historical experimental ML insights" in description
    assert "do not serve a model" in description
    assert "perform inference" in description
    assert "generalization and production readiness remain NO-GO" in description
    paths_text = " ".join(path for _, path in operations).lower()
    assert all(term not in paths_text for term in ("predict", "score", "inference"))


def test_application_integration_adds_no_runtime_ml_dependency() -> None:
    source = Path(main_module.__file__).read_text(encoding="utf-8")
    assert "src.ml" not in source
    assert "joblib" not in source
    assert "pickle" not in source
    assert "models/" not in source
    assert "data/" not in source
    assert "load_ml_snapshot()" in source
    assert "app.state.ml_insights_service" in source
    assert not any(
        isinstance(value, MLInsightsService)
        for name, value in vars(main_module).items()
        if name != "MLInsightsService"
    )


@pytest.mark.anyio
async def test_all_analytics_contracts_survive_representative_ml_degradation(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    healthy_loader = Mock(return_value=load_ml_snapshot())
    monkeypatch.setattr(main_module, "load_ml_snapshot", healthy_loader)
    healthy_database = FakeDatabase()
    healthy_app = application(test_settings, healthy_database)

    healthy_payloads = {}
    async with api_client(healthy_app) as client:
        for path, model in zip(
            ANALYTICS_PATHS,
            ANALYTICS_RESPONSE_MODELS,
            strict=True,
        ):
            response = await client.get(path)
            assert response.status_code == 200
            model.model_validate_json(response.text)
            healthy_payloads[path] = response.json()

    degraded_loader = Mock(
        side_effect=MLSnapshotLoadError("controlled snapshot failure")
    )
    monkeypatch.setattr(main_module, "load_ml_snapshot", degraded_loader)
    degraded_database = FakeDatabase()
    degraded_app = application(test_settings, degraded_database)

    async with api_client(degraded_app) as client:
        analytics_responses = {}
        for path, model in zip(
            ANALYTICS_PATHS,
            ANALYTICS_RESPONSE_MODELS,
            strict=True,
        ):
            response = await client.get(path)
            assert response.status_code == 200
            model.model_validate_json(response.text)
            analytics_responses[path] = response.json()
            assert analytics_responses[path] == healthy_payloads[path]

        assert analytics_responses[ANALYTICS_PATHS[0]]["data"]["total_orders"] == 99441
        assert analytics_responses[ANALYTICS_PATHS[1]]["data"][0][
            "sales_month"
        ] == "2018-01-01"
        assert analytics_responses[ANALYTICS_PATHS[2]]["data"][0][
            "category_name"
        ] == "health_beauty"
        assert analytics_responses[ANALYTICS_PATHS[3]]["data"][0][
            "seller_id"
        ] == "seller-1"
        assert analytics_responses[ANALYTICS_PATHS[4]]["data"][0][
            "delay_rate"
        ] == "12.50"
        assert analytics_responses[ANALYTICS_PATHS[5]]["data"][0][
            "satisfaction_rate"
        ] == "80.00"
        assert analytics_responses[ANALYTICS_PATHS[6]]["data"][0][
            "delivery_status"
        ] == "delayed"

        assert (await client.get("/api/v1/health/live")).status_code == 200
        assert (await client.get("/api/v1/health/ready")).status_code == 200
        for path in ML_PATHS:
            response = await client.get(path)
            assert response.status_code == 503
            assert response.json()["error"]["code"] == "ML_INSIGHTS_UNAVAILABLE"
        assert degraded_loader.call_count == 1

    assert healthy_loader.call_count == 1
    assert healthy_database.dispose_calls == 1
    assert degraded_database.start_calls == 1
    assert degraded_database.check_calls == 1
    assert degraded_database.dispose_calls == 1


@pytest.mark.anyio
async def test_ml_remains_available_when_database_readiness_is_unavailable(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    loader = Mock(wraps=load_ml_snapshot)
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    database = FakeDatabase(
        error=DatabaseUnavailableError("controlled readiness failure")
    )
    app = application(test_settings, database)

    async with api_client(app) as client:
        service = app.state.ml_insights_service
        assert isinstance(service, MLInsightsService)
        assert (await client.get("/api/v1/health/live")).status_code == 200
        readiness = await client.get("/api/v1/health/ready")
        assert readiness.status_code == 503
        assert readiness.json() == {
            "status": "not_ready",
            "database": "unavailable",
        }
        assert database.check_calls == 1

        for path, model in zip(ML_PATHS, RESPONSE_MODELS, strict=True):
            response = await client.get(path)
            assert response.status_code == 200
            parsed = model.model_validate_json(response.text)
            assert parsed.meta.governance.model_dump() == EXPECTED_GOVERNANCE
            assert app.state.ml_insights_service is service

        assert loader.call_count == 1
        assert database.check_calls == 1

    assert database.start_calls == 1
    assert database.dispose_calls == 1


@pytest.mark.anyio
async def test_database_start_failure_prevents_ml_startup_and_propagates(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class StartFailureDatabase(FakeDatabase):
        def start(self) -> None:
            self.start_calls += 1
            raise RuntimeError("controlled database startup failure")

    loader = Mock(wraps=load_ml_snapshot)
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    database = StartFailureDatabase()
    app = application(test_settings, database)

    with pytest.raises(RuntimeError, match="controlled database startup failure"):
        async with app.router.lifespan_context(app):
            raise AssertionError("lifespan must not enter the serving state")

    assert loader.call_count == 0
    assert app.state.ml_insights_service is None
    assert database.start_calls == 1
    assert database.check_calls == 0
    # Characterizes the Phase 6.3 policy: start() precedes the try/finally block.
    assert database.dispose_calls == 0


@pytest.mark.anyio
async def test_repeated_lifespans_clear_service_and_do_not_reuse_stale_state(
    test_settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshot = load_ml_snapshot()
    loader = Mock(
        side_effect=(
            snapshot,
            MLSnapshotLoadError("controlled second-lifespan failure"),
        )
    )
    monkeypatch.setattr(main_module, "load_ml_snapshot", loader)
    databases: list[FakeDatabase] = []

    def database_factory(_):
        database = FakeDatabase()
        databases.append(database)
        return database

    app = create_app(
        settings=test_settings,
        database_factory=database_factory,
    )
    app.dependency_overrides[get_analytics_repository] = FakeRepository
    assert app.state.ml_insights_service is None

    async with app.router.lifespan_context(app):
        first_service = app.state.ml_insights_service
        assert isinstance(first_service, MLInsightsService)
    assert app.state.ml_insights_service is None

    async with app.router.lifespan_context(app):
        assert app.state.ml_insights_service is None
    assert app.state.ml_insights_service is None

    assert loader.call_count == 2
    assert len(databases) == 2
    assert all(database.start_calls == 1 for database in databases)
    assert all(database.dispose_calls == 1 for database in databases)
