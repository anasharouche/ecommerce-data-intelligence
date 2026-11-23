"""Minimal structured logging without sensitive configuration values."""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from typing import Any


LOGGER_NAME = "ecommerce_api"


class JsonFormatter(logging.Formatter):
    """Format application records as compact JSON objects."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key in ("event", "request_id", "exception_type"):
            value = getattr(record, key, None)
            if value is not None:
                payload[key] = value
        return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def configure_logging(level: str) -> None:
    """Configure only the application logger and avoid root logger side effects."""

    logger = logging.getLogger(LOGGER_NAME)
    logger.setLevel(level)
    logger.propagate = False

    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
    else:
        for handler in logger.handlers:
            handler.setFormatter(JsonFormatter())


def get_logger(name: str) -> logging.Logger:
    """Return a child of the application logger."""

    return logging.getLogger(f"{LOGGER_NAME}.{name}")
