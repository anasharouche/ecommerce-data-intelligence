"""Load and project frozen historical ML publication insights."""

from __future__ import annotations

from dataclasses import dataclass
from importlib import resources
from importlib.resources.abc import Traversable

from pydantic import ValidationError

from src.api.schemas.ml import (
    FrozenMLSnapshot,
    MLEvaluationSummaryData,
    MLEvaluationSummaryResponse,
    MLLimitationsData,
    MLLimitationsResponse,
    MLMetadataData,
    MLMetadataResponse,
    MLMonthlyEvaluationResponse,
    MLMonthlyResponseMeta,
    MLResponseMeta,
)


RESOURCE_PACKAGE = "src.api.resources"
RESOURCE_NAME = "phase_5_publication_v1.json"
_LOAD_ERROR_MESSAGE = "Frozen ML publication snapshot could not be loaded"


class MLSnapshotLoadError(RuntimeError):
    """Controlled failure while reading or validating the publication snapshot."""


def _packaged_snapshot_resource() -> Traversable:
    return resources.files(RESOURCE_PACKAGE).joinpath(RESOURCE_NAME)


def load_ml_snapshot(*, resource: Traversable | None = None) -> FrozenMLSnapshot:
    """Read and strictly validate one frozen snapshot without retaining file state."""

    try:
        source = resource if resource is not None else _packaged_snapshot_resource()
        payload = source.read_bytes()
    except (OSError, ModuleNotFoundError) as exc:
        raise MLSnapshotLoadError(_LOAD_ERROR_MESSAGE) from exc

    try:
        text = payload.decode("utf-8")
        return FrozenMLSnapshot.model_validate_json(text)
    except (UnicodeDecodeError, ValidationError) as exc:
        raise MLSnapshotLoadError(_LOAD_ERROR_MESSAGE) from exc


@dataclass(frozen=True, slots=True)
class MLInsightsService:
    """Immutable projections over an already validated historical snapshot."""

    _snapshot: FrozenMLSnapshot

    def _response_meta(self) -> MLResponseMeta:
        snapshot = self._snapshot
        return MLResponseMeta(
            historical=True,
            api_version=snapshot.api_version,
            snapshot_schema_version=snapshot.snapshot_schema_version,
            ratio_scale="0-1",
            numeric_serialization="number",
            governance=snapshot.governance,
            warnings=snapshot.warnings,
            provenance=snapshot.provenance,
        )

    def _monthly_response_meta(self) -> MLMonthlyResponseMeta:
        return MLMonthlyResponseMeta(
            **self._response_meta().model_dump(),
            period_format="YYYY-MM",
            ordering="ascending",
        )

    def get_metadata(self) -> MLMetadataResponse:
        snapshot = self._snapshot
        return MLMetadataResponse(
            data=MLMetadataData(
                model=snapshot.model,
                prediction_objective=snapshot.prediction_objective,
                feature_contract=snapshot.feature_contract,
                populations=snapshot.populations,
                alert_policy=snapshot.alert_policy,
                calibration=snapshot.calibration,
            ),
            meta=self._response_meta(),
        )

    def get_evaluation_summary(self) -> MLEvaluationSummaryResponse:
        snapshot = self._snapshot
        evaluation = snapshot.evaluation
        return MLEvaluationSummaryResponse(
            data=MLEvaluationSummaryData(
                period=evaluation.period,
                population=evaluation.population,
                global_metrics=evaluation.global_metrics,
                top_10_percent=evaluation.top_10_percent,
                alert_policy=snapshot.alert_policy,
            ),
            meta=self._response_meta(),
        )

    def get_monthly_evaluation(self) -> MLMonthlyEvaluationResponse:
        return MLMonthlyEvaluationResponse(
            data=self._snapshot.evaluation.monthly,
            meta=self._monthly_response_meta(),
        )

    def get_limitations(self) -> MLLimitationsResponse:
        return MLLimitationsResponse(
            data=MLLimitationsData(limitations=self._snapshot.limitations),
            meta=self._response_meta(),
        )
