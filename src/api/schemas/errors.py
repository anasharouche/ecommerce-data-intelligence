"""Stable public error contracts."""

from pydantic import BaseModel, ConfigDict


class ErrorDetail(BaseModel):
    """Sanitized validation detail without submitted values."""

    model_config = ConfigDict(extra="forbid")

    location: str
    type: str


class ErrorBody(BaseModel):
    """Public error payload."""

    model_config = ConfigDict(extra="forbid")

    code: str
    message: str
    request_id: str
    details: list[ErrorDetail] | None = None


class ErrorResponse(BaseModel):
    """Top-level error envelope."""

    model_config = ConfigDict(extra="forbid")

    error: ErrorBody
