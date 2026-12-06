"""Strict immutable contracts for frozen historical ML insights."""

from __future__ import annotations

import math
import re
from datetime import date
from pathlib import PurePosixPath, PureWindowsPath
from typing import Annotated, Literal
from urllib.parse import urlparse

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    StrictStr,
    field_validator,
    model_validator,
)


SNAPSHOT_SCHEMA_VERSION = "1.0.0"
API_VERSION = "v1"
MODEL_VERSION = "strict_v1_logistic_top10_v1"
FEATURE_CONTRACT_VERSION = "strict_v1.0.0"

EXPECTED_FEATURES = (
    ("purchase_hour", "int8", False, "available_at_order_creation"),
    ("purchase_day_of_week", "int8", False, "available_at_order_creation"),
    ("purchase_month", "int8", False, "available_at_order_creation"),
    ("purchase_quarter", "int8", False, "available_at_order_creation"),
    ("purchase_is_weekend", "bool", False, "available_at_order_creation"),
    ("customer_state", "string", False, "available_at_order_creation"),
    (
        "customer_latitude",
        "Float64",
        True,
        "deterministic_shipping_zip_prefix_lookup",
    ),
    (
        "customer_longitude",
        "Float64",
        True,
        "deterministic_shipping_zip_prefix_lookup",
    ),
    (
        "customer_has_gps",
        "bool",
        False,
        "deterministic_shipping_zip_prefix_lookup",
    ),
)

EXPECTED_MONTHS = ("2018-05", "2018-06", "2018-07", "2018-08")

CANONICAL_WARNINGS = (
    (
        "HISTORICAL_EXPERIMENT_ONLY",
        "This API exposes frozen historical experimental results only.",
    ),
    (
        "EXPERIMENTAL_GO_SCOPE",
        "Experimental Evaluation GO means that the frozen evaluation procedure "
        "is technically interpretable; it is not approval of model performance, "
        "generalization, or production use.",
    ),
    (
        "UNCALIBRATED_RAW_SCORES",
        "The recorded raw scores are uncalibrated ranking scores and must not be "
        "interpreted as reliable delay estimates.",
    ),
    (
        "RETROSPECTIVE_MONTHLY_POLICY",
        "The recorded Top 10% policy was evaluated retrospectively on complete "
        "monthly batches and does not support single-order decisions.",
    ),
    (
        "WEAK_TEMPORAL_GENERALIZATION",
        "Generalization was weak and temporally unstable; the final decision is "
        "NO-GO.",
    ),
    (
        "DELIVERED_ORDER_SELECTION_BIAS",
        "The supervised population includes only orders that were ultimately "
        "delivered and evaluable.",
    ),
    (
        "NO_OPERATIONAL_VALIDATION",
        "No business-cost, live-environment, or operational intervention "
        "validation was completed.",
    ),
    (
        "NO_REAL_TIME_INFERENCE",
        "This API does not load a model and does not provide real-time or batch "
        "inference.",
    ),
    (
        "NO_PRODUCTION_AUTHORIZATION",
        "The historical candidate is not authorized for production use, "
        "automated alerts, or operational decisions.",
    ),
)

PHASE_5_SOURCE_COMMIT = "fc4ebdd9a72ab196987de4fa693b4f262773a7b6"
CANDIDATE_SHA256 = (
    "92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48"
)
PROTOCOL_SHA256 = (
    "435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22"
)


def _strict_finite_float(value: object) -> object:
    if type(value) is not float:
        raise ValueError("value must be a JSON number with a fractional form")
    if not math.isfinite(value):
        raise ValueError("value must be finite")
    return value


def _strict_bool(value: object) -> object:
    if type(value) is not bool:
        raise ValueError("value must be a JSON boolean")
    return value


FiniteFloat = Annotated[float, BeforeValidator(_strict_finite_float)]
Ratio = Annotated[
    FiniteFloat,
    Field(ge=0.0, le=1.0, description="Numeric fraction on the 0-1 scale"),
]
NonNegativeMetric = Annotated[
    FiniteFloat,
    Field(ge=0.0, description="Finite non-negative historical metric"),
]
NonNegativeInt = Annotated[StrictInt, Field(ge=0)]
PositiveInt = Annotated[StrictInt, Field(gt=0)]
NonEmptyString = Annotated[StrictStr, Field(min_length=1)]
StrictTrue = Annotated[Literal[True], BeforeValidator(_strict_bool)]
StrictFalse = Annotated[Literal[False], BeforeValidator(_strict_bool)]


def _rounded_ratio_matches(value: float, numerator: int, denominator: int) -> bool:
    if denominator == 0:
        return False
    return abs(value - (numerator / denominator)) <= 0.0000005 + 1e-15


def _rounded_lift_matches(
    value: float,
    *,
    true_positives: int,
    total_orders: int,
    alerts: int,
    delayed_orders: int,
) -> bool:
    if alerts <= 0 or delayed_orders <= 0:
        raise ValueError("lift denominator counts must be positive")
    expected = (true_positives * total_orders) / (alerts * delayed_orders)
    return abs(value - expected) <= 0.0000005 + 1e-15


class FrozenMLModel(BaseModel):
    """Deeply immutable-by-convention Pydantic model for trusted app use."""

    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


class ModelConfiguration(FrozenMLModel):
    class_weight: Literal["balanced"]
    random_state: Literal[42]


class HistoricalModel(FrozenMLModel):
    version: Literal[MODEL_VERSION]
    algorithm: Literal["LogisticRegression"]
    configuration: ModelConfiguration
    score_type: Literal["uncalibrated_raw_ranking_score"]


class ClassMeaning(FrozenMLModel):
    value: StrictInt
    meaning: NonEmptyString


class PredictionObjective(FrozenMLModel):
    target: Literal["is_delayed"]
    task_type: Literal["binary_classification_for_risk_ranking"]
    positive_class: ClassMeaning
    negative_class: ClassMeaning
    intended_prediction_time: Literal["order_creation"]
    target_definition: Literal[
        "1 when the actual delivery calendar date is after the estimated "
        "delivery calendar date, otherwise 0."
    ]

    @model_validator(mode="after")
    def validate_class_semantics(self) -> PredictionObjective:
        if self.positive_class.value != 1 or self.positive_class.meaning != (
            "Delivered after the estimated delivery calendar date."
        ):
            raise ValueError("positive class semantics differ from the frozen contract")
        if self.negative_class.value != 0 or self.negative_class.meaning != (
            "Delivered on or before the estimated delivery calendar date."
        ):
            raise ValueError("negative class semantics differ from the frozen contract")
        return self


class HistoricalFeature(FrozenMLModel):
    name: NonEmptyString
    dtype: NonEmptyString
    source_description: NonEmptyString
    transformation: NonEmptyString
    theoretical_availability: Literal[
        "available_at_order_creation",
        "deterministic_shipping_zip_prefix_lookup",
    ]
    operational_availability_validated: StrictFalse
    nullable: StrictBool
    missing_value_policy: NonEmptyString


class FeatureContract(FrozenMLModel):
    version: Literal[FEATURE_CONTRACT_VERSION]
    grain: Literal["one_order"]
    feature_count: Literal[9]
    availability_scope: Literal[
        "Available or computable at order creation under the documented "
        "historical assumptions; operational availability has not been validated."
    ]
    features: tuple[HistoricalFeature, ...] = Field(min_length=9, max_length=9)

    @model_validator(mode="after")
    def validate_contractual_features(self) -> FeatureContract:
        actual = tuple(
            (
                feature.name,
                feature.dtype,
                feature.nullable,
                feature.theoretical_availability,
            )
            for feature in self.features
        )
        if actual != EXPECTED_FEATURES:
            raise ValueError("features differ from the ordered strict V1 contract")
        if len({feature.name for feature in self.features}) != len(self.features):
            raise ValueError("feature names must be unique")
        if any(feature.operational_availability_validated for feature in self.features):
            raise ValueError("operational feature availability is not validated")
        return self


class SupervisedPopulation(FrozenMLModel):
    total_orders: NonNegativeInt
    on_time_orders: NonNegativeInt
    delayed_orders: NonNegativeInt
    excluded_orders: NonNegativeInt
    selection: Literal["delivered_and_evaluable_orders_only"]

    @model_validator(mode="after")
    def validate_population(self) -> SupervisedPopulation:
        if self.total_orders != self.on_time_orders + self.delayed_orders:
            raise ValueError("supervised population counts are inconsistent")
        return self


class FinalTrainingPopulation(FrozenMLModel):
    total_orders: PositiveInt
    delayed_orders: NonNegativeInt
    purchase_cutoff_exclusive: date
    label_cutoff_exclusive: date
    label_maturity_rule: Literal[
        "Purchase and delivery label were both observed before the cutoff."
    ]

    @model_validator(mode="after")
    def validate_training_population(self) -> FinalTrainingPopulation:
        expected_cutoff = date(2018, 2, 1)
        if self.delayed_orders > self.total_orders:
            raise ValueError("training delayed orders exceed total orders")
        if self.purchase_cutoff_exclusive != expected_cutoff:
            raise ValueError("unexpected training purchase cutoff")
        if self.label_cutoff_exclusive != expected_cutoff:
            raise ValueError("unexpected training label cutoff")
        return self


class HistoricalPopulations(FrozenMLModel):
    supervised: SupervisedPopulation
    final_training: FinalTrainingPopulation

    @model_validator(mode="after")
    def validate_population_scope(self) -> HistoricalPopulations:
        if self.final_training.total_orders > self.supervised.total_orders:
            raise ValueError("training population exceeds supervised population")
        return self


class EvaluationPeriod(FrozenMLModel):
    start: date
    end_exclusive: date
    months: tuple[StrictStr, ...] = Field(min_length=4, max_length=4)

    @model_validator(mode="after")
    def validate_period(self) -> EvaluationPeriod:
        if self.start != date(2018, 5, 1):
            raise ValueError("unexpected evaluation start date")
        if self.end_exclusive != date(2018, 9, 1):
            raise ValueError("unexpected evaluation end date")
        if self.months != EXPECTED_MONTHS:
            raise ValueError("evaluation months must be May through August 2018")
        return self


class EvaluationPopulation(FrozenMLModel):
    total_orders: PositiveInt
    delayed_orders: NonNegativeInt
    on_time_orders: NonNegativeInt
    prevalence: Ratio

    @model_validator(mode="after")
    def validate_population(self) -> EvaluationPopulation:
        if self.total_orders != self.delayed_orders + self.on_time_orders:
            raise ValueError("evaluation population counts are inconsistent")
        if not _rounded_ratio_matches(
            self.prevalence,
            self.delayed_orders,
            self.total_orders,
        ):
            raise ValueError("evaluation prevalence is inconsistent at six decimals")
        return self


class GlobalMetrics(FrozenMLModel):
    average_precision: Ratio
    roc_auc: Ratio
    brier_score: Ratio
    log_loss: NonNegativeMetric
    ece: Ratio


class MonthlyTopTenPercent(FrozenMLModel):
    alerts: NonNegativeInt
    true_positives: NonNegativeInt
    precision: Ratio
    recall: Ratio
    lift: NonNegativeMetric


class MonthlyEvaluation(FrozenMLModel):
    period: StrictStr
    total_orders: PositiveInt
    delayed_orders: NonNegativeInt
    prevalence: Ratio
    average_precision: Ratio
    roc_auc: Ratio
    brier_score: Ratio
    ece: Ratio
    top_10_percent: MonthlyTopTenPercent

    @field_validator("period")
    @classmethod
    def validate_month_format(cls, value: str) -> str:
        if re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", value) is None:
            raise ValueError("period must use YYYY-MM")
        return value

    @model_validator(mode="after")
    def validate_monthly_counts_and_ratios(self) -> MonthlyEvaluation:
        top = self.top_10_percent
        expected_alerts = math.ceil(self.total_orders * 0.10)
        if top.alerts != expected_alerts:
            raise ValueError("monthly alert count violates the historical Top 10% rule")
        if top.true_positives > top.alerts:
            raise ValueError("monthly true positives exceed alerts")
        if top.true_positives > self.delayed_orders:
            raise ValueError("monthly true positives exceed delayed orders")
        if not _rounded_lift_matches(
            top.lift,
            true_positives=top.true_positives,
            total_orders=self.total_orders,
            alerts=top.alerts,
            delayed_orders=self.delayed_orders,
        ):
            raise ValueError("monthly lift is inconsistent at six decimals")
        checks = (
            (self.prevalence, self.delayed_orders, self.total_orders, "prevalence"),
            (top.precision, top.true_positives, top.alerts, "precision"),
            (top.recall, top.true_positives, self.delayed_orders, "recall"),
        )
        for value, numerator, denominator, name in checks:
            if not _rounded_ratio_matches(value, numerator, denominator):
                raise ValueError(f"monthly {name} is inconsistent at six decimals")
        return self


class GlobalTopTenPercent(FrozenMLModel):
    aggregation: Literal["retrospective_monthly_selections_concatenated"]
    alerts: NonNegativeInt
    alert_rate: Ratio
    true_positives: NonNegativeInt
    false_positives: NonNegativeInt
    false_negatives: NonNegativeInt
    precision: Ratio
    recall: Ratio
    lift: NonNegativeMetric

    @model_validator(mode="after")
    def validate_confusion_counts(self) -> GlobalTopTenPercent:
        if self.alerts != self.true_positives + self.false_positives:
            raise ValueError("global alerts differ from TP + FP")
        return self


class HistoricalEvaluation(FrozenMLModel):
    period: EvaluationPeriod
    population: EvaluationPopulation
    global_metrics: GlobalMetrics
    top_10_percent: GlobalTopTenPercent
    monthly: tuple[MonthlyEvaluation, ...] = Field(min_length=4, max_length=4)

    @model_validator(mode="after")
    def validate_evaluation_aggregates(self) -> HistoricalEvaluation:
        months = self.monthly
        if tuple(row.period for row in months) != EXPECTED_MONTHS:
            raise ValueError("monthly evaluations are missing, duplicated, or unordered")
        if sum(row.total_orders for row in months) != self.population.total_orders:
            raise ValueError("monthly total orders do not match evaluation population")
        if sum(row.delayed_orders for row in months) != self.population.delayed_orders:
            raise ValueError("monthly delayed orders do not match evaluation population")
        top = self.top_10_percent
        if sum(row.top_10_percent.alerts for row in months) != top.alerts:
            raise ValueError("monthly alerts do not match global alerts")
        if sum(row.top_10_percent.true_positives for row in months) != top.true_positives:
            raise ValueError("monthly true positives do not match global true positives")
        if self.population.delayed_orders != top.true_positives + top.false_negatives:
            raise ValueError("delayed orders differ from TP + FN")
        if not _rounded_lift_matches(
            top.lift,
            true_positives=top.true_positives,
            total_orders=self.population.total_orders,
            alerts=top.alerts,
            delayed_orders=self.population.delayed_orders,
        ):
            raise ValueError("global lift is inconsistent at six decimals")
        checks = (
            (top.alert_rate, top.alerts, self.population.total_orders, "alert rate"),
            (top.precision, top.true_positives, top.alerts, "precision"),
            (top.recall, top.true_positives, self.population.delayed_orders, "recall"),
        )
        for value, numerator, denominator, name in checks:
            if not _rounded_ratio_matches(value, numerator, denominator):
                raise ValueError(f"global {name} is inconsistent at six decimals")
        return self


class HistoricalAlertPolicy(FrozenMLModel):
    name: Literal["monthly_top_10_percent"]
    capacity_fraction: Ratio
    scope: Literal["retrospective_complete_monthly_batch"]
    selection_count_rule: Literal["ceil(batch_size * 0.10)"]
    score_order: Literal["descending"]
    tie_breaker: Literal["order_id_ascending"]
    single_order_decision_supported: StrictFalse
    real_time_supported: StrictFalse

    @model_validator(mode="after")
    def validate_capacity(self) -> HistoricalAlertPolicy:
        if self.capacity_fraction != 0.10:
            raise ValueError("historical alert capacity must be exactly 0.10")
        return self


class HistoricalCalibration(FrozenMLModel):
    status: Literal["uncalibrated_raw"]
    score_interpretation: Literal["ranking_score_only_not_a_reliable_probability"]


class MLGovernance(FrozenMLModel):
    experimental_evaluation: Literal["GO"]
    generalization: Literal["NO-GO"]
    production_readiness: Literal["NO-GO"]
    holdout_locked: StrictTrue
    inference_enabled: StrictFalse
    operational_use_allowed: StrictFalse


class PublicationNotice(FrozenMLModel):
    code: NonEmptyString
    message: NonEmptyString

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        if re.fullmatch(r"[A-Z][A-Z0-9_]*", value) is None:
            raise ValueError("notice code must use upper snake case")
        return value


class AuthoritativeSource(FrozenMLModel):
    path: NonEmptyString
    references: tuple[NonEmptyString, ...] = Field(min_length=1)

    @field_validator("path")
    @classmethod
    def validate_repository_path(cls, value: str) -> str:
        parsed = urlparse(value)
        windows = PureWindowsPath(value)
        posix = PurePosixPath(value)
        if parsed.scheme or parsed.netloc:
            raise ValueError("source path must not be a URL")
        if windows.is_absolute() or windows.drive or value.startswith(("\\\\", "//")):
            raise ValueError("source path must not be absolute or UNC")
        if posix.is_absolute() or ".." in posix.parts or ".." in windows.parts:
            raise ValueError("source path must remain inside the repository")
        if "\\" in value:
            raise ValueError("source path must use repository-relative POSIX syntax")
        return value


class HistoricalProvenance(FrozenMLModel):
    phase_5_source_commit: Literal[PHASE_5_SOURCE_COMMIT]
    candidate_sha256: Literal[CANDIDATE_SHA256]
    protocol_sha256: Literal[PROTOCOL_SHA256]
    hash_verification_scope: NonEmptyString
    authoritative_sources: tuple[AuthoritativeSource, ...] = Field(min_length=1)

    @field_validator("phase_5_source_commit")
    @classmethod
    def validate_commit(cls, value: str) -> str:
        if re.fullmatch(r"[0-9a-f]{40}", value) is None:
            raise ValueError("source commit must be 40 lowercase hexadecimal characters")
        return value

    @field_validator("candidate_sha256", "protocol_sha256")
    @classmethod
    def validate_sha256(cls, value: str) -> str:
        if re.fullmatch(r"[0-9a-f]{64}", value) is None:
            raise ValueError("SHA-256 must be 64 lowercase hexadecimal characters")
        return value


class FrozenMLSnapshot(FrozenMLModel):
    """Complete validated Phase 5 publication snapshot."""

    snapshot_schema_version: Literal[SNAPSHOT_SCHEMA_VERSION]
    api_version: Literal[API_VERSION]
    model: HistoricalModel
    prediction_objective: PredictionObjective
    feature_contract: FeatureContract
    populations: HistoricalPopulations
    evaluation: HistoricalEvaluation
    alert_policy: HistoricalAlertPolicy
    calibration: HistoricalCalibration
    governance: MLGovernance
    limitations: tuple[PublicationNotice, ...] = Field(min_length=1)
    warnings: tuple[PublicationNotice, ...] = Field(min_length=9, max_length=9)
    provenance: HistoricalProvenance

    @model_validator(mode="after")
    def validate_publication_invariants(self) -> FrozenMLSnapshot:
        limitation_codes = tuple(item.code for item in self.limitations)
        if len(set(limitation_codes)) != len(limitation_codes):
            raise ValueError("limitation codes must be unique")
        if "HOLDOUT_REUSE_PROHIBITED" not in limitation_codes:
            raise ValueError("holdout reuse prohibition limitation is required")
        warnings = tuple((item.code, item.message) for item in self.warnings)
        if warnings != CANONICAL_WARNINGS:
            raise ValueError("warnings differ from the canonical ordered contract")
        return self


class MLResponseMeta(FrozenMLModel):
    historical: StrictTrue
    api_version: Literal[API_VERSION]
    snapshot_schema_version: Literal[SNAPSHOT_SCHEMA_VERSION]
    ratio_scale: Literal["0-1"]
    numeric_serialization: Literal["number"]
    governance: MLGovernance
    warnings: tuple[PublicationNotice, ...] = Field(min_length=9, max_length=9)
    provenance: HistoricalProvenance

    @model_validator(mode="after")
    def validate_response_warnings(self) -> MLResponseMeta:
        warnings = tuple((item.code, item.message) for item in self.warnings)
        if warnings != CANONICAL_WARNINGS:
            raise ValueError("response warnings must be complete and canonical")
        return self


class MLMonthlyResponseMeta(MLResponseMeta):
    period_format: Literal["YYYY-MM"]
    ordering: Literal["ascending"]


class MLMetadataData(FrozenMLModel):
    model: HistoricalModel
    prediction_objective: PredictionObjective
    feature_contract: FeatureContract
    populations: HistoricalPopulations
    alert_policy: HistoricalAlertPolicy
    calibration: HistoricalCalibration


class MLEvaluationSummaryData(FrozenMLModel):
    period: EvaluationPeriod
    population: EvaluationPopulation
    global_metrics: GlobalMetrics
    top_10_percent: GlobalTopTenPercent
    alert_policy: HistoricalAlertPolicy


class MLLimitationsData(FrozenMLModel):
    limitations: tuple[PublicationNotice, ...] = Field(min_length=1)


class MLMetadataResponse(FrozenMLModel):
    data: MLMetadataData
    meta: MLResponseMeta


class MLEvaluationSummaryResponse(FrozenMLModel):
    data: MLEvaluationSummaryData
    meta: MLResponseMeta


class MLMonthlyEvaluationResponse(FrozenMLModel):
    data: tuple[MonthlyEvaluation, ...] = Field(min_length=4, max_length=4)
    meta: MLMonthlyResponseMeta


class MLLimitationsResponse(FrozenMLModel):
    data: MLLimitationsData
    meta: MLResponseMeta
