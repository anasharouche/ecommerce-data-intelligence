"""Read-only routes for frozen historical ML insights."""

from fastapi import APIRouter, Depends

from src.api.dependencies.ml import get_ml_insights_service
from src.api.schemas.errors import ErrorResponse
from src.api.schemas.ml import (
    MLEvaluationSummaryResponse,
    MLLimitationsResponse,
    MLMetadataResponse,
    MLMonthlyEvaluationResponse,
)
from src.api.services.ml import MLInsightsService


router = APIRouter(prefix="/ml", tags=["ml-insights"])

_UNAVAILABLE_RESPONSE = {
    503: {
        "model": ErrorResponse,
        "description": "ML insights are temporarily unavailable",
    }
}


@router.get(
    "/metadata",
    response_model=MLMetadataResponse,
    responses=_UNAVAILABLE_RESPONSE,
    summary="Get frozen historical ML metadata",
    description=(
        "Return historical model metadata, prediction objective, feature contract, "
        "populations, calibration, and retrospective policy. No model is loaded and "
        "no inference is performed."
    ),
)
def metadata(
    service: MLInsightsService = Depends(get_ml_insights_service),
) -> MLMetadataResponse:
    return service.get_metadata()


@router.get(
    "/evaluation/summary",
    response_model=MLEvaluationSummaryResponse,
    responses=_UNAVAILABLE_RESPONSE,
    summary="Get frozen historical ML evaluation summary",
    description=(
        "Return frozen aggregate historical evaluation results from the approved "
        "snapshot. Metrics are not recomputed at request time."
    ),
)
def evaluation_summary(
    service: MLInsightsService = Depends(get_ml_insights_service),
) -> MLEvaluationSummaryResponse:
    return service.get_evaluation_summary()


@router.get(
    "/evaluation/monthly",
    response_model=MLMonthlyEvaluationResponse,
    responses=_UNAVAILABLE_RESPONSE,
    summary="Get frozen monthly ML evaluation results",
    description=(
        "Return frozen historical aggregate results for May through August 2018, "
        "evaluated on retrospective complete monthly batches. This is not a "
        "real-time alert policy."
    ),
)
def monthly_evaluation(
    service: MLInsightsService = Depends(get_ml_insights_service),
) -> MLMonthlyEvaluationResponse:
    return service.get_monthly_evaluation()


@router.get(
    "/limitations",
    response_model=MLLimitationsResponse,
    responses=_UNAVAILABLE_RESPONSE,
    summary="Get ML governance limitations and warnings",
    description=(
        "Return approved ML governance limitations and warnings. The historical "
        "candidate is not approved for generalization, production, or operational "
        "decisions."
    ),
)
def limitations(
    service: MLInsightsService = Depends(get_ml_insights_service),
) -> MLLimitationsResponse:
    return service.get_limitations()
