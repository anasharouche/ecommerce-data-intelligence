"""Strict offline validation of the frozen Phase 5 publication snapshot."""

from __future__ import annotations

from copy import deepcopy
from datetime import date
import json
from pathlib import Path
from typing import Any, Callable

from pydantic import ValidationError
import pytest

from src.api.schemas.ml import (
    CANDIDATE_SHA256,
    CANONICAL_WARNINGS,
    EXPECTED_MONTHS,
    FEATURE_CONTRACT_VERSION,
    MODEL_VERSION,
    PHASE_5_SOURCE_COMMIT,
    PROTOCOL_SHA256,
    FrozenMLSnapshot,
    MLEvaluationSummaryData,
    MLEvaluationSummaryResponse,
    MLLimitationsData,
    MLLimitationsResponse,
    MLMetadataData,
    MLMetadataResponse,
    MonthlyEvaluation,
    MLMonthlyEvaluationResponse,
    MLMonthlyResponseMeta,
    MLResponseMeta,
    _rounded_lift_matches,
)


SNAPSHOT_PATH = (
    Path(__file__).parents[2]
    / "src"
    / "api"
    / "resources"
    / "phase_5_publication_v1.json"
)

EXPECTED_FEATURES = (
    ("purchase_hour", "int8", False),
    ("purchase_day_of_week", "int8", False),
    ("purchase_month", "int8", False),
    ("purchase_quarter", "int8", False),
    ("purchase_is_weekend", "bool", False),
    ("customer_state", "string", False),
    ("customer_latitude", "Float64", True),
    ("customer_longitude", "Float64", True),
    ("customer_has_gps", "bool", False),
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


def snapshot_payload() -> dict[str, Any]:
    return json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))


def validate_payload(payload: dict[str, Any]) -> FrozenMLSnapshot:
    return FrozenMLSnapshot.model_validate_json(
        json.dumps(payload, allow_nan=True, ensure_ascii=False)
    )


def assert_invalid(payload: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        validate_payload(payload)


def mutate(mutator: Callable[[dict[str, Any]], None]) -> dict[str, Any]:
    payload = deepcopy(snapshot_payload())
    mutator(payload)
    return payload


@pytest.fixture(scope="module")
def snapshot() -> FrozenMLSnapshot:
    return FrozenMLSnapshot.model_validate_json(SNAPSHOT_PATH.read_bytes())


def response_meta(snapshot: FrozenMLSnapshot) -> MLResponseMeta:
    return MLResponseMeta(
        historical=True,
        api_version="v1",
        snapshot_schema_version="1.0.0",
        ratio_scale="0-1",
        numeric_serialization="number",
        governance=snapshot.governance,
        warnings=snapshot.warnings,
        provenance=snapshot.provenance,
    )


def test_complete_snapshot_validates(snapshot: FrozenMLSnapshot) -> None:
    assert isinstance(snapshot, FrozenMLSnapshot)


def test_versions_and_historical_model_identity(snapshot: FrozenMLSnapshot) -> None:
    assert snapshot.snapshot_schema_version == "1.0.0"
    assert snapshot.api_version == "v1"
    assert snapshot.model.version == MODEL_VERSION
    assert snapshot.model.algorithm == "LogisticRegression"
    assert snapshot.model.configuration.class_weight == "balanced"
    assert snapshot.model.configuration.random_state == 42


def test_prediction_objective_is_exact(snapshot: FrozenMLSnapshot) -> None:
    objective = snapshot.prediction_objective
    assert objective.target == "is_delayed"
    assert objective.task_type == "binary_classification_for_risk_ranking"
    assert objective.positive_class.value == 1
    assert objective.positive_class.meaning == (
        "Delivered after the estimated delivery calendar date."
    )
    assert objective.negative_class.value == 0
    assert objective.negative_class.meaning == (
        "Delivered on or before the estimated delivery calendar date."
    )
    assert objective.intended_prediction_time == "order_creation"


def test_feature_contract_order_dtype_and_nullability(snapshot: FrozenMLSnapshot) -> None:
    contract = snapshot.feature_contract
    assert contract.version == FEATURE_CONTRACT_VERSION
    assert contract.feature_count == 9
    assert tuple(
        (feature.name, feature.dtype, feature.nullable)
        for feature in contract.features
    ) == EXPECTED_FEATURES
    assert all(not feature.operational_availability_validated for feature in contract.features)


def test_population_counts_and_cutoffs_are_exact(snapshot: FrozenMLSnapshot) -> None:
    supervised = snapshot.populations.supervised
    assert (
        supervised.total_orders,
        supervised.on_time_orders,
        supervised.delayed_orders,
        supervised.excluded_orders,
    ) == (96470, 89936, 6534, 2971)
    training = snapshot.populations.final_training
    assert (training.total_orders, training.delayed_orders) == (47794, 2387)
    assert training.purchase_cutoff_exclusive == date(2018, 2, 1)
    assert training.label_cutoff_exclusive == date(2018, 2, 1)


def test_evaluation_population_and_global_metrics_are_exact(
    snapshot: FrozenMLSnapshot,
) -> None:
    population = snapshot.evaluation.population
    assert (
        population.total_orders,
        population.delayed_orders,
        population.on_time_orders,
        population.prevalence,
    ) == (25352, 1115, 24237, 0.043981)
    assert snapshot.evaluation.global_metrics.model_dump() == EXPECTED_GLOBAL_METRICS


def test_monthly_metrics_are_exact_and_ordered(snapshot: FrozenMLSnapshot) -> None:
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
        for row in snapshot.evaluation.monthly
    )
    assert actual == EXPECTED_MONTHLY_METRICS
    assert tuple(row.period for row in snapshot.evaluation.monthly) == EXPECTED_MONTHS


def test_alert_policy_and_global_alert_results_are_exact(
    snapshot: FrozenMLSnapshot,
) -> None:
    policy = snapshot.alert_policy
    assert policy.name == "monthly_top_10_percent"
    assert policy.capacity_fraction == 0.10
    assert policy.scope == "retrospective_complete_monthly_batch"
    assert policy.single_order_decision_supported is False
    assert policy.real_time_supported is False
    top = snapshot.evaluation.top_10_percent
    assert (
        top.alerts,
        top.alert_rate,
        top.true_positives,
        top.false_positives,
        top.false_negatives,
        top.precision,
        top.recall,
        top.lift,
    ) == (2537, 0.100071, 165, 2372, 950, 0.065037, 0.147982, 1.478771)


def test_governance_warnings_and_limitations_are_exact(
    snapshot: FrozenMLSnapshot,
) -> None:
    assert snapshot.governance.model_dump() == EXPECTED_GOVERNANCE
    assert tuple((item.code, item.message) for item in snapshot.warnings) == CANONICAL_WARNINGS
    limitation_codes = {item.code for item in snapshot.limitations}
    assert "HOLDOUT_REUSE_PROHIBITED" in limitation_codes


def test_historical_provenance_is_exact(snapshot: FrozenMLSnapshot) -> None:
    provenance = snapshot.provenance
    assert provenance.phase_5_source_commit == PHASE_5_SOURCE_COMMIT
    assert provenance.candidate_sha256 == CANDIDATE_SHA256
    assert provenance.protocol_sha256 == PROTOCOL_SHA256
    assert len(provenance.authoritative_sources) == 3


def test_json_serialization_preserves_public_types(snapshot: FrozenMLSnapshot) -> None:
    serialized = json.loads(snapshot.model_dump_json())
    assert isinstance(serialized["evaluation"]["population"]["prevalence"], float)
    assert isinstance(serialized["evaluation"]["global_metrics"]["log_loss"], float)
    assert serialized["populations"]["final_training"]["purchase_cutoff_exclusive"] == "2018-02-01"
    assert isinstance(serialized["feature_contract"]["features"], list)
    assert isinstance(serialized["evaluation"]["monthly"], list)
    assert isinstance(serialized["warnings"], list)


@pytest.mark.parametrize(
    "field",
    [
        "snapshot_schema_version",
        "api_version",
        "model",
        "prediction_objective",
        "feature_contract",
        "populations",
        "evaluation",
        "alert_policy",
        "calibration",
        "governance",
        "limitations",
        "warnings",
        "provenance",
    ],
)
def test_missing_required_top_level_fields_are_rejected(field: str) -> None:
    assert_invalid(mutate(lambda payload: payload.pop(field)))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p.update({"unexpected": "value"}),
        lambda p: p["model"].update({"unexpected": "value"}),
        lambda p: p["evaluation"]["global_metrics"].update({"unexpected": 0.1}),
    ],
)
def test_unexpected_fields_are_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    ("field", "value"),
    [("snapshot_schema_version", "2.0.0"), ("api_version", "v2")],
)
def test_invalid_versions_are_rejected(field: str, value: str) -> None:
    assert_invalid(mutate(lambda payload: payload.__setitem__(field, value)))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["evaluation"]["population"].__setitem__("total_orders", "25352"),
        lambda p: p["evaluation"]["population"].__setitem__("prevalence", "0.043981"),
        lambda p: p["model"]["configuration"].__setitem__("random_state", "42"),
    ],
)
def test_numeric_strings_are_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["governance"].__setitem__("holdout_locked", 1),
        lambda p: p["governance"].__setitem__("inference_enabled", 0),
        lambda p: p["feature_contract"]["features"][0].__setitem__("nullable", 0),
        lambda p: p["model"]["configuration"].__setitem__("random_state", True),
    ],
)
def test_invalid_boolean_or_integer_coercion_is_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


def test_boolean_metric_is_rejected() -> None:
    assert_invalid(
        mutate(lambda p: p["evaluation"]["population"].__setitem__("prevalence", True))
    )


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["populations"]["supervised"].__setitem__("total_orders", -1),
        lambda p: p["evaluation"]["monthly"][0].__setitem__("delayed_orders", -1),
        lambda p: p["evaluation"]["top_10_percent"].__setitem__("alerts", -1),
    ],
)
def test_negative_counts_are_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize("value", [float("nan"), float("inf"), float("-inf")])
def test_non_finite_metrics_are_rejected(value: float) -> None:
    assert_invalid(
        mutate(
            lambda p: p["evaluation"]["global_metrics"].__setitem__(
                "average_precision", value
            )
        )
    )


@pytest.mark.parametrize("value", [-0.000001, 1.000001])
def test_ratios_outside_zero_one_are_rejected(value: float) -> None:
    assert_invalid(
        mutate(
            lambda p: p["evaluation"]["global_metrics"].__setitem__(
                "average_precision", value
            )
        )
    )


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["evaluation"]["global_metrics"].__setitem__("log_loss", -0.1),
        lambda p: p["evaluation"]["top_10_percent"].__setitem__("lift", -0.1),
        lambda p: p["evaluation"]["monthly"][0]["top_10_percent"].__setitem__("lift", -0.1),
    ],
)
def test_negative_log_loss_or_lift_is_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


def test_inconsistent_positive_global_lift_is_rejected() -> None:
    assert_invalid(
        mutate(
            lambda p: p["evaluation"]["top_10_percent"].__setitem__(
                "lift", 99.0
            )
        )
    )


@pytest.mark.parametrize("month_index", range(4))
def test_inconsistent_positive_monthly_lift_is_rejected(month_index: int) -> None:
    assert_invalid(
        mutate(
            lambda p: p["evaluation"]["monthly"][month_index][
                "top_10_percent"
            ].__setitem__("lift", 99.0)
        )
    )


def test_lift_value_inside_six_decimal_tolerance_is_accepted() -> None:
    payload = snapshot_payload()
    evaluation = payload["evaluation"]
    top = evaluation["top_10_percent"]
    expected = (
        top["true_positives"] * evaluation["population"]["total_orders"]
    ) / (top["alerts"] * evaluation["population"]["delayed_orders"])
    top["lift"] = expected + 0.00000049
    assert validate_payload(payload).evaluation.top_10_percent.lift == top["lift"]


def test_lift_value_outside_six_decimal_tolerance_is_rejected() -> None:
    payload = snapshot_payload()
    evaluation = payload["evaluation"]
    top = evaluation["top_10_percent"]
    expected = (
        top["true_positives"] * evaluation["population"]["total_orders"]
    ) / (top["alerts"] * evaluation["population"]["delayed_orders"])
    top["lift"] = expected + 0.00000051
    assert_invalid(payload)


@pytest.mark.parametrize(
    ("alerts", "delayed_orders"),
    [(0, 1), (1, 0)],
)
def test_lift_zero_denominator_is_rejected(
    alerts: int,
    delayed_orders: int,
) -> None:
    with pytest.raises(ValueError, match="lift denominator counts must be positive"):
        _rounded_lift_matches(
            0.0,
            true_positives=0,
            total_orders=10,
            alerts=alerts,
            delayed_orders=delayed_orders,
        )


def test_zero_lift_is_valid_with_positive_denominators() -> None:
    row = MonthlyEvaluation.model_validate_json(
        json.dumps(
            {
                "period": "2018-05",
                "total_orders": 10,
                "delayed_orders": 1,
                "prevalence": 0.1,
                "average_precision": 0.0,
                "roc_auc": 0.5,
                "brier_score": 0.1,
                "ece": 0.0,
                "top_10_percent": {
                    "alerts": 1,
                    "true_positives": 0,
                    "precision": 0.0,
                    "recall": 0.0,
                    "lift": 0.0,
                },
            }
        )
    )
    assert row.top_10_percent.lift == 0.0


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["feature_contract"]["features"].pop(),
        lambda p: p["feature_contract"]["features"].__setitem__(1, deepcopy(p["feature_contract"]["features"][0])),
        lambda p: p["feature_contract"]["features"].reverse(),
        lambda p: p["feature_contract"]["features"][0].__setitem__("dtype", "int64"),
        lambda p: p["feature_contract"]["features"][0].__setitem__("nullable", True),
        lambda p: p["feature_contract"]["features"][0].__setitem__("operational_availability_validated", True),
    ],
)
def test_invalid_feature_contract_is_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["evaluation"]["monthly"].pop(),
        lambda p: p["evaluation"]["monthly"].__setitem__(1, deepcopy(p["evaluation"]["monthly"][0])),
        lambda p: p["evaluation"]["monthly"].reverse(),
        lambda p: p["evaluation"]["monthly"][0].__setitem__("period", "2018-04"),
        lambda p: p["evaluation"]["monthly"][0].__setitem__("period", "2018/05"),
    ],
)
def test_invalid_month_collection_is_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["populations"]["supervised"].__setitem__("on_time_orders", 89935),
        lambda p: p["populations"]["final_training"].__setitem__("delayed_orders", 50000),
        lambda p: p["populations"]["final_training"].__setitem__("total_orders", 97000),
        lambda p: p["evaluation"]["population"].__setitem__("on_time_orders", 24236),
        lambda p: p["evaluation"]["monthly"][0].__setitem__("total_orders", 6748),
        lambda p: p["evaluation"]["monthly"][0].__setitem__("delayed_orders", 442),
    ],
)
def test_inconsistent_population_aggregates_are_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["evaluation"]["monthly"][0]["top_10_percent"].__setitem__("alerts", 674),
        lambda p: p["evaluation"]["monthly"][0]["top_10_percent"].__setitem__("true_positives", 676),
        lambda p: p["evaluation"]["top_10_percent"].__setitem__("alerts", 2536),
        lambda p: p["evaluation"]["top_10_percent"].__setitem__("false_positives", 2371),
        lambda p: p["evaluation"]["top_10_percent"].__setitem__("false_negatives", 949),
    ],
)
def test_inconsistent_alert_or_confusion_counts_are_rejected(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("experimental_evaluation", "NO-GO"),
        ("generalization", "GO"),
        ("production_readiness", "GO"),
        ("holdout_locked", False),
        ("inference_enabled", True),
        ("operational_use_allowed", True),
    ],
)
def test_each_governance_invariant_is_enforced(field: str, value: object) -> None:
    assert_invalid(mutate(lambda p: p["governance"].__setitem__(field, value)))


@pytest.mark.parametrize(
    "mutator",
    [
        lambda p: p["warnings"].pop(),
        lambda p: p["warnings"].__setitem__(1, deepcopy(p["warnings"][0])),
        lambda p: p["warnings"].reverse(),
        lambda p: p["warnings"][0].__setitem__("message", ""),
    ],
)
def test_warning_contract_is_enforced(
    mutator: Callable[[dict[str, Any]], None],
) -> None:
    assert_invalid(mutate(mutator))


def test_holdout_prohibition_limitation_is_required() -> None:
    def remove_limitation(payload: dict[str, Any]) -> None:
        payload["limitations"] = [
            item
            for item in payload["limitations"]
            if item["code"] != "HOLDOUT_REUSE_PROHIBITED"
        ]

    assert_invalid(mutate(remove_limitation))


def test_limitation_codes_must_be_unique() -> None:
    assert_invalid(
        mutate(lambda p: p["limitations"].append(deepcopy(p["limitations"][0])))
    )


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("phase_5_source_commit", "A" * 40),
        ("candidate_sha256", "a" * 63),
        ("protocol_sha256", "g" * 64),
    ],
)
def test_invalid_provenance_hashes_are_rejected(field: str, value: str) -> None:
    assert_invalid(mutate(lambda p: p["provenance"].__setitem__(field, value)))


@pytest.mark.parametrize(
    "path",
    [
        "C:/private/source.md",
        "C:\\private\\source.md",
        "/absolute/source.md",
        "\\\\server\\share\\source.md",
        "../outside/source.md",
        "docs/../outside.md",
        "https://example.com/source.md",
    ],
)
def test_unsafe_provenance_paths_are_rejected(path: str) -> None:
    assert_invalid(
        mutate(
            lambda p: p["provenance"]["authoritative_sources"][0].__setitem__(
                "path", path
            )
        )
    )


def test_missing_source_references_are_rejected() -> None:
    assert_invalid(
        mutate(
            lambda p: p["provenance"]["authoritative_sources"][0].__setitem__(
                "references", []
            )
        )
    )


def test_top_level_assignment_is_rejected(snapshot: FrozenMLSnapshot) -> None:
    with pytest.raises(ValidationError):
        snapshot.api_version = "v2"  # type: ignore[misc]


def test_nested_assignment_is_rejected(snapshot: FrozenMLSnapshot) -> None:
    with pytest.raises(ValidationError):
        snapshot.model.algorithm = "Other"  # type: ignore[misc]


@pytest.mark.parametrize(
    "collection_getter",
    [
        lambda snapshot: snapshot.feature_contract.features,
        lambda snapshot: snapshot.evaluation.monthly,
        lambda snapshot: snapshot.warnings,
        lambda snapshot: snapshot.provenance.authoritative_sources,
    ],
)
def test_collections_are_immutable_tuples(
    snapshot: FrozenMLSnapshot,
    collection_getter: Callable[[FrozenMLSnapshot], tuple[Any, ...]],
) -> None:
    collection = collection_getter(snapshot)
    assert isinstance(collection, tuple)
    with pytest.raises(AttributeError):
        collection.append(None)  # type: ignore[attr-defined]


def test_serialized_copy_can_change_without_mutating_model(
    snapshot: FrozenMLSnapshot,
) -> None:
    dumped = snapshot.model_dump(mode="json")
    dumped["governance"]["generalization"] = "GO"
    dumped["evaluation"]["monthly"].clear()
    assert snapshot.governance.generalization == "NO-GO"
    assert len(snapshot.evaluation.monthly) == 4


def test_four_public_response_models_expose_data_and_meta(
    snapshot: FrozenMLSnapshot,
) -> None:
    meta = response_meta(snapshot)
    metadata = MLMetadataResponse(
        data=MLMetadataData(
            model=snapshot.model,
            prediction_objective=snapshot.prediction_objective,
            feature_contract=snapshot.feature_contract,
            populations=snapshot.populations,
            alert_policy=snapshot.alert_policy,
            calibration=snapshot.calibration,
        ),
        meta=meta,
    )
    summary = MLEvaluationSummaryResponse(
        data=MLEvaluationSummaryData(
            period=snapshot.evaluation.period,
            population=snapshot.evaluation.population,
            global_metrics=snapshot.evaluation.global_metrics,
            top_10_percent=snapshot.evaluation.top_10_percent,
            alert_policy=snapshot.alert_policy,
        ),
        meta=meta,
    )
    monthly = MLMonthlyEvaluationResponse(
        data=snapshot.evaluation.monthly,
        meta=MLMonthlyResponseMeta(
            **meta.model_dump(),
            period_format="YYYY-MM",
            ordering="ascending",
        ),
    )
    limitations = MLLimitationsResponse(
        data=MLLimitationsData(limitations=snapshot.limitations),
        meta=meta,
    )
    for response in (metadata, summary, monthly, limitations):
        dumped = response.model_dump(mode="json")
        assert set(dumped) == {"data", "meta"}
        assert dumped["meta"]["governance"] == EXPECTED_GOVERNANCE
        assert len(dumped["meta"]["warnings"]) == 9
    assert metadata.data.prediction_objective == snapshot.prediction_objective
    assert monthly.meta.period_format == "YYYY-MM"
    assert monthly.meta.ordering == "ascending"


def test_response_metrics_serialize_as_numbers(snapshot: FrozenMLSnapshot) -> None:
    response = MLEvaluationSummaryResponse(
        data=MLEvaluationSummaryData(
            period=snapshot.evaluation.period,
            population=snapshot.evaluation.population,
            global_metrics=snapshot.evaluation.global_metrics,
            top_10_percent=snapshot.evaluation.top_10_percent,
            alert_policy=snapshot.alert_policy,
        ),
        meta=response_meta(snapshot),
    )
    payload = json.loads(response.model_dump_json())
    assert isinstance(payload["data"]["population"]["prevalence"], float)
    assert isinstance(payload["data"]["global_metrics"]["average_precision"], float)
    assert isinstance(payload["data"]["top_10_percent"]["lift"], float)


def _schema_property_names(value: object) -> set[str]:
    names: set[str] = set()
    if isinstance(value, dict):
        properties = value.get("properties")
        if isinstance(properties, dict):
            names.update(properties)
        for nested in value.values():
            names.update(_schema_property_names(nested))
    elif isinstance(value, list):
        for nested in value:
            names.update(_schema_property_names(nested))
    return names


def test_public_schemas_have_no_probability_field() -> None:
    schemas = (
        FrozenMLSnapshot,
        MLMetadataResponse,
        MLEvaluationSummaryResponse,
        MLMonthlyEvaluationResponse,
        MLLimitationsResponse,
    )
    for schema in schemas:
        assert "probability" not in _schema_property_names(schema.model_json_schema())
