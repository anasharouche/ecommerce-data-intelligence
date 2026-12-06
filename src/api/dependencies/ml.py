"""ML Insights dependency bound to the current application lifecycle."""

from fastapi import Request

from src.api.core.exceptions import APIError
from src.api.services.ml import MLInsightsService


def get_ml_insights_service(request: Request) -> MLInsightsService:
    """Return the validated application-scoped historical ML service."""

    service = getattr(request.app.state, "ml_insights_service", None)
    if not isinstance(service, MLInsightsService):
        raise APIError(
            status_code=503,
            code="ML_INSIGHTS_UNAVAILABLE",
            public_message="ML insights are temporarily unavailable",
        )
    return service
