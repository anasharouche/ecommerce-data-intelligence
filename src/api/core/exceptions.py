"""Centralized exceptions and public FastAPI error handlers."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from src.api.core.logging import get_logger
from src.api.schemas.errors import ErrorBody, ErrorDetail, ErrorResponse


logger = get_logger(__name__)


class DatabaseError(RuntimeError):
    """Base class for database readiness failures."""


class DatabaseNotConfiguredError(DatabaseError):
    """Raised when readiness is requested without database configuration."""


class DatabaseUnavailableError(DatabaseError):
    """Raised when a configured database cannot answer the health query."""


@dataclass(slots=True)
class APIError(Exception):
    """An expected application error with a safe public message."""

    status_code: int
    code: str
    public_message: str


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unavailable")


def _error_response(
    *,
    request: Request,
    status_code: int,
    code: str,
    message: str,
    details: list[ErrorDetail] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorBody(
            code=code,
            message=message,
            request_id=_request_id(request),
            details=details,
        )
    )
    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(mode="json", exclude_none=True),
        headers=headers,
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register consistent handlers without exposing internal exceptions."""

    @app.exception_handler(APIError)
    async def handle_api_error(request: Request, exc: APIError) -> JSONResponse:
        return _error_response(
            request=request,
            status_code=exc.status_code,
            code=exc.code,
            message=exc.public_message,
        )

    @app.exception_handler(HTTPException)
    async def handle_http_error(request: Request, exc: HTTPException) -> JSONResponse:
        message = exc.detail if isinstance(exc.detail, str) else "HTTP request failed"
        return _error_response(
            request=request,
            status_code=exc.status_code,
            code=f"HTTP_{exc.status_code}",
            message=message,
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        details = [
            ErrorDetail(
                location=".".join(str(part) for part in item["loc"]),
                type=item["type"],
            )
            for item in exc.errors()
        ]
        return _error_response(
            request=request,
            status_code=422,
            code="VALIDATION_ERROR",
            message="Request validation failed",
            details=details,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error(
            "Unhandled application error",
            extra={
                "event": "unhandled_error",
                "request_id": _request_id(request),
                "exception_type": type(exc).__name__,
            },
        )
        return _error_response(
            request=request,
            status_code=500,
            code="INTERNAL_SERVER_ERROR",
            message="Internal server error",
        )
