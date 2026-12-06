"""Offline loader and immutable service tests for frozen ML insights."""

from __future__ import annotations

import ast
from copy import deepcopy
from dataclasses import FrozenInstanceError
from datetime import date
import importlib
from importlib import resources
import json
from pathlib import Path
import socket
import sys
from typing import Any, Callable

from pydantic import ValidationError
import pytest

import src.api.services as services_package
import src.api.services.ml as ml_service_module
from src.api.schemas.ml import (
    FrozenMLSnapshot,
    MLEvaluationSummaryResponse,
    MLLimitationsResponse,
    MLMetadataResponse,
    MLMonthlyEvaluationResponse,
)
from src.api.services.ml import (
    MLSnapshotLoadError,
    MLInsightsService,
    RESOURCE_NAME,
    RESOURCE_PACKAGE,
    load_ml_snapshot,
)


EXPECTED_FEATURE_NAMES = (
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

EXPECTED_MONTHLY_METRICS = (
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
SAFE_ERROR = "Frozen ML publication snapshot could not be loaded"


def packaged_resource():
    return resources.files(RESOURCE_PACKAGE).joinpath(RESOURCE_NAME)


def publication_payload() -> dict[str, Any]:
    return json.loads(packaged_resource().read_bytes().decode("utf-8"))


def temporary_snapshot(tmp_path: Path, payload: dict[str, Any]) -> Path:
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return path


@pytest.fixture
def snapshot() -> FrozenMLSnapshot:
    return load_ml_snapshot()


@pytest.fixture
def service(snapshot: FrozenMLSnapshot) -> MLInsightsService:
    return MLInsightsService(snapshot)


def test_loader_returns_validated_snapshot() -> None:
    snapshot = load_ml_snapshot()
    assert isinstance(snapshot, FrozenMLSnapshot)
    assert snapshot.snapshot_schema_version == "1.0.0"


def test_default_loader_is_independent_of_current_working_directory(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.chdir(tmp_path)
    assert load_ml_snapshot().model.version == "strict_v1_logistic_top10_v1"


def test_missing_resource_raises_controlled_error(tmp_path: Path) -> None:
    with pytest.raises(MLSnapshotLoadError, match=f"^{SAFE_ERROR}$") as exc_info:
        load_ml_snapshot(resource=tmp_path / "missing.json")
    assert isinstance(exc_info.value.__cause__, FileNotFoundError)
    assert str(tmp_path) not in str(exc_info.value)


@pytest.mark.parametrize(
    "resolution_error",
    [
        ModuleNotFoundError("No module named private_resource_package"),
        FileNotFoundError("C:/private/resource/package"),
    ],
    ids=["missing-package", "missing-package-path"],
)
def test_packaged_resource_resolution_failure_is_controlled(
    monkeypatch: pytest.MonkeyPatch,
    resolution_error: Exception,
) -> None:
    def fail_resolution(*args, **kwargs):
        raise resolution_error

    monkeypatch.setattr(resources, "files", fail_resolution)
    with pytest.raises(MLSnapshotLoadError, match=f"^{SAFE_ERROR}$") as exc_info:
        load_ml_snapshot()
    assert exc_info.value.__cause__ is resolution_error
    assert "private" not in str(exc_info.value)


class UnreadableResource:
    def read_bytes(self) -> bytes:
        raise PermissionError("C:/private/snapshot.json")


def test_unreadable_resource_raises_controlled_error() -> None:
    with pytest.raises(MLSnapshotLoadError, match=f"^{SAFE_ERROR}$") as exc_info:
        load_ml_snapshot(resource=UnreadableResource())  # type: ignore[arg-type]
    assert isinstance(exc_info.value.__cause__, PermissionError)
    assert "private" not in str(exc_info.value)


@pytest.mark.parametrize(
    ("content", "cause_type"),
    [
        (b"{not-json", ValidationError),
        (b"\xff\xfe\x00", UnicodeDecodeError),
    ],
)
def test_invalid_encoding_or_json_is_controlled(
    tmp_path: Path,
    content: bytes,
    cause_type: type[Exception],
) -> None:
    path = tmp_path / "invalid.json"
    path.write_bytes(content)
    with pytest.raises(MLSnapshotLoadError, match=f"^{SAFE_ERROR}$") as exc_info:
        load_ml_snapshot(resource=path)
    assert isinstance(exc_info.value.__cause__, cause_type)


def remove_model(payload: dict[str, Any]) -> None:
    payload.pop("model")


def add_unexpected_field(payload: dict[str, Any]) -> None:
    payload["unexpected"] = True


def change_schema_version(payload: dict[str, Any]) -> None:
    payload["snapshot_schema_version"] = "2.0.0"


def alter_governance(payload: dict[str, Any]) -> None:
    payload["governance"]["production_readiness"] = "GO"


def invalidate_metric(payload: dict[str, Any]) -> None:
    payload["evaluation"]["global_metrics"]["average_precision"] = -0.1


def alter_global_lift(payload: dict[str, Any]) -> None:
    payload["evaluation"]["top_10_percent"]["lift"] = 99.0


def alter_monthly_lift(payload: dict[str, Any]) -> None:
    payload["evaluation"]["monthly"][0]["top_10_percent"]["lift"] = 99.0


@pytest.mark.parametrize(
    "mutator",
    [
        remove_model,
        add_unexpected_field,
        change_schema_version,
        alter_governance,
        invalidate_metric,
        alter_global_lift,
        alter_monthly_lift,
    ],
    ids=[
        "missing-field",
        "extra-field",
        "unsupported-version",
        "governance",
        "metric",
        "global-lift",
        "monthly-lift",
    ],
)
def test_invalid_snapshots_are_rejected_with_safe_chained_error(
    tmp_path: Path,
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    payload = deepcopy(publication_payload())
    mutator(payload)
    path = temporary_snapshot(tmp_path, payload)
    with pytest.raises(MLSnapshotLoadError, match=f"^{SAFE_ERROR}$") as exc_info:
        load_ml_snapshot(resource=path)
    assert isinstance(exc_info.value.__cause__, ValidationError)
    assert str(path) not in str(exc_info.value)
    assert "input_value" not in str(exc_info.value)


class ProgrammingFailureResource:
    def read_bytes(self) -> bytes:
        raise RuntimeError("programming failure")


def test_unrelated_programming_errors_are_not_swallowed() -> None:
    with pytest.raises(RuntimeError, match="programming failure"):
        load_ml_snapshot(resource=ProgrammingFailureResource())  # type: ignore[arg-type]


def test_service_response_types(service: MLInsightsService) -> None:
    assert isinstance(service.get_metadata(), MLMetadataResponse)
    assert isinstance(service.get_evaluation_summary(), MLEvaluationSummaryResponse)
    assert isinstance(service.get_monthly_evaluation(), MLMonthlyEvaluationResponse)
    assert isinstance(service.get_limitations(), MLLimitationsResponse)


def test_metadata_projection_is_exact(service: MLInsightsService) -> None:
    data = service.get_metadata().data
    assert data.model.version == "strict_v1_logistic_top10_v1"
    assert data.model.algorithm == "LogisticRegression"
    assert data.model.score_type == "uncalibrated_raw_ranking_score"
    assert data.prediction_objective.target == "is_delayed"
    assert data.prediction_objective.intended_prediction_time == "order_creation"
    assert tuple(feature.name for feature in data.feature_contract.features) == (
        EXPECTED_FEATURE_NAMES
    )
    assert (
        data.populations.supervised.total_orders,
        data.populations.supervised.on_time_orders,
        data.populations.supervised.delayed_orders,
        data.populations.supervised.excluded_orders,
    ) == (96470, 89936, 6534, 2971)
    assert (
        data.populations.final_training.total_orders,
        data.populations.final_training.delayed_orders,
    ) == (47794, 2387)
    assert data.calibration.status == "uncalibrated_raw"
    assert data.alert_policy.name == "monthly_top_10_percent"


def test_evaluation_summary_projection_is_exact(service: MLInsightsService) -> None:
    data = service.get_evaluation_summary().data
    assert data.period.start == date(2018, 5, 1)
    assert data.period.end_exclusive == date(2018, 9, 1)
    assert data.period.months == ("2018-05", "2018-06", "2018-07", "2018-08")
    assert (
        data.population.total_orders,
        data.population.delayed_orders,
        data.population.on_time_orders,
        data.population.prevalence,
    ) == (25352, 1115, 24237, 0.043981)
    assert data.global_metrics.model_dump() == EXPECTED_GLOBAL_METRICS
    assert (
        data.top_10_percent.alerts,
        data.top_10_percent.true_positives,
        data.top_10_percent.false_positives,
        data.top_10_percent.false_negatives,
        data.top_10_percent.lift,
    ) == (2537, 165, 2372, 950, 1.478771)
    assert data.alert_policy.scope == "retrospective_complete_monthly_batch"


def test_monthly_projection_is_exact_and_ordered(service: MLInsightsService) -> None:
    response = service.get_monthly_evaluation()
    actual = tuple(
        (
            row.period,
            row.total_orders,
            row.delayed_orders,
            row.prevalence,
            row.average_precision,
            row.roc_auc,
            row.brier_score,
            row.ece,
            row.top_10_percent.alerts,
            row.top_10_percent.true_positives,
            row.top_10_percent.precision,
            row.top_10_percent.recall,
            row.top_10_percent.lift,
        )
        for row in response.data
    )
    assert actual == EXPECTED_MONTHLY_METRICS
    assert response.meta.period_format == "YYYY-MM"
    assert response.meta.ordering == "ascending"


def test_limitations_projection_is_approved_and_not_duplicated(
    service: MLInsightsService,
) -> None:
    limitations = service.get_limitations().data.limitations
    codes = tuple(item.code for item in limitations)
    assert len(codes) == len(set(codes)) == 9
    assert "HOLDOUT_REUSE_PROHIBITED" in codes
    assert "UNCALIBRATED_RAW_SCORES" in codes


@pytest.mark.parametrize(
    "method_name",
    [
        "get_metadata",
        "get_evaluation_summary",
        "get_monthly_evaluation",
        "get_limitations",
    ],
)
def test_every_response_has_complete_common_metadata(
    service: MLInsightsService,
    method_name: str,
) -> None:
    response = getattr(service, method_name)()
    meta = response.meta
    assert meta.historical is True
    assert meta.api_version == "v1"
    assert meta.snapshot_schema_version == "1.0.0"
    assert meta.ratio_scale == "0-1"
    assert meta.numeric_serialization == "number"
    assert meta.governance.model_dump() == EXPECTED_GOVERNANCE
    assert tuple((item.code, item.message) for item in meta.warnings) == EXPECTED_WARNINGS
    assert meta.provenance.phase_5_source_commit == EXPECTED_SOURCE_COMMIT
    assert meta.provenance.candidate_sha256 == EXPECTED_CANDIDATE_SHA256
    assert meta.provenance.protocol_sha256 == EXPECTED_PROTOCOL_SHA256
    assert tuple(item.path for item in meta.provenance.authoritative_sources) == (
        "docs/PHASE_5_MACHINE_LEARNING.md",
        "docs/PHASE_5_5_FINAL_HOLDOUT_EVALUATION.md",
        "src/ml/contract.py",
    )


@pytest.mark.parametrize(
    "method_name",
    [
        "get_metadata",
        "get_evaluation_summary",
        "get_monthly_evaluation",
        "get_limitations",
    ],
)
def test_repeated_projections_are_deterministic(
    service: MLInsightsService,
    method_name: str,
) -> None:
    method = getattr(service, method_name)
    assert method().model_dump(mode="json") == method().model_dump(mode="json")


def test_serialized_response_mutation_cannot_change_service_state(
    service: MLInsightsService,
) -> None:
    first = service.get_metadata().model_dump(mode="json")
    first["data"]["model"]["version"] = "tampered"
    first["meta"]["governance"]["generalization"] = "GO"
    second = service.get_metadata().model_dump(mode="json")
    assert second["data"]["model"]["version"] == "strict_v1_logistic_top10_v1"
    assert second["meta"]["governance"]["generalization"] == "NO-GO"


def test_nested_models_and_service_are_immutable(
    service: MLInsightsService,
    snapshot: FrozenMLSnapshot,
) -> None:
    response = service.get_metadata()
    with pytest.raises(ValidationError):
        response.meta.governance.generalization = "GO"  # type: ignore[misc]
    with pytest.raises(FrozenInstanceError):
        service._snapshot = snapshot  # type: ignore[misc]


def test_loaded_service_is_independent_of_removed_resource(tmp_path: Path) -> None:
    resource = tmp_path / "snapshot.json"
    resource.write_bytes(packaged_resource().read_bytes())
    snapshot = load_ml_snapshot(resource=resource)
    service = MLInsightsService(snapshot)
    resource.unlink()
    assert service.get_evaluation_summary().data.top_10_percent.lift == 1.478771


def test_service_construction_and_projections_perform_no_file_reads(
    snapshot: FrozenMLSnapshot,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_read(*args, **kwargs):
        raise AssertionError("unexpected file read")

    monkeypatch.setattr(Path, "read_bytes", fail_read)
    service = MLInsightsService(snapshot)
    service.get_metadata()
    service.get_evaluation_summary()
    service.get_monthly_evaluation()
    service.get_limitations()


def test_json_serialization_uses_numbers_dates_and_arrays(
    service: MLInsightsService,
) -> None:
    metadata = json.loads(service.get_metadata().model_dump_json())
    summary = json.loads(service.get_evaluation_summary().model_dump_json())
    monthly = json.loads(service.get_monthly_evaluation().model_dump_json())
    assert metadata["data"]["populations"]["final_training"][
        "purchase_cutoff_exclusive"
    ] == "2018-02-01"
    assert summary["data"]["period"]["start"] == "2018-05-01"
    assert isinstance(summary["data"]["global_metrics"]["roc_auc"], float)
    assert isinstance(monthly["data"], list)
    assert isinstance(monthly["data"][0]["top_10_percent"]["lift"], float)
    assert isinstance(metadata["meta"]["warnings"], list)


def test_module_import_does_not_load_resource(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail_files(*args, **kwargs):
        raise AssertionError("resource accessed during module import")

    module_name = "src.api.services.ml"
    original_module = sys.modules[module_name]
    original_attribute = services_package.ml
    monkeypatch.setattr(resources, "files", fail_files)
    del sys.modules[module_name]
    try:
        imported = importlib.import_module(module_name)
        assert not any(
            isinstance(value, FrozenMLSnapshot) for value in vars(imported).values()
        )
    finally:
        sys.modules[module_name] = original_module
        services_package.ml = original_attribute


def test_loader_and_service_do_not_import_historical_ml_modules() -> None:
    before = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    service = MLInsightsService(load_ml_snapshot())
    service.get_metadata()
    service.get_evaluation_summary()
    service.get_monthly_evaluation()
    service.get_limitations()
    after = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    assert after == before


def test_service_performs_no_database_or_network_access(
    service: MLInsightsService,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_connection(*args, **kwargs):
        raise AssertionError("unexpected network access")

    monkeypatch.setattr(socket, "create_connection", fail_connection)
    service.get_metadata()
    service.get_evaluation_summary()
    service.get_monthly_evaluation()
    service.get_limitations()


def test_module_has_no_scoring_or_runtime_ml_dependencies() -> None:
    assert not hasattr(MLInsightsService, "predict")
    assert not hasattr(MLInsightsService, "score")
    assert not hasattr(MLInsightsService, "infer")
    source = Path(ml_service_module.__file__).read_text(encoding="utf-8")
    tree = ast.parse(source)
    imported_roots = {
        alias.name.split(".")[0]
        for node in ast.walk(tree)
        if isinstance(node, ast.Import)
        for alias in node.names
    }
    imported_roots.update(
        node.module.split(".")[0]
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module is not None
    )
    assert imported_roots <= {
        "__future__",
        "dataclasses",
        "importlib",
        "pydantic",
        "src",
    }
    assert imported_roots.isdisjoint({"joblib", "pickle", "sqlalchemy", "psycopg"})
