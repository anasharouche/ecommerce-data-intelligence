"""Liveness and PostgreSQL readiness endpoints."""

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from src.api.core.database import DatabaseResource
from src.api.core.exceptions import DatabaseError
from src.api.core.logging import get_logger
from src.api.dependencies.database import get_database
from src.api.schemas.health import LivenessResponse, ReadinessResponse


logger = get_logger(__name__)

router = APIRouter(prefix="/health", tags=["health"])


@router.get("/live", response_model=LivenessResponse)
def liveness(request: Request) -> LivenessResponse:
    """Confirm that the FastAPI process can answer requests without PostgreSQL."""

    settings = request.app.state.settings
    return LivenessResponse(
        service=settings.app_name,
        version=settings.app_version,
    )


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    responses={503: {"model": ReadinessResponse}},
)
def readiness(
    request: Request,
    database: DatabaseResource = Depends(get_database),
) -> ReadinessResponse | JSONResponse:
    """Check PostgreSQL with a minimal read-only ``SELECT 1`` query."""

    try:
        database.check_connection()
    except DatabaseError as exc:
        request_id = getattr(request.state, "request_id", "unavailable")
        logger.warning(
            "Database readiness check unavailable",
            extra={
                "event": "database_readiness_failed",
                "request_id": request_id,
                "exception_type": type(exc).__name__,
            },
        )
        body = ReadinessResponse(
            status="not_ready",
            database="unavailable",
        )
        return JSONResponse(status_code=503, content=body.model_dump(mode="json"))

    return ReadinessResponse(status="ready", database="available")
