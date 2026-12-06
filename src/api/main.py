"""FastAPI application factory and import-safe ASGI entry point."""

from __future__ import annotations

from collections.abc import Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request
from starlette.middleware.cors import CORSMiddleware

from src.api.core.config import Settings
from src.api.core.database import DatabaseManager, DatabaseResource
from src.api.core.exceptions import register_exception_handlers
from src.api.core.logging import configure_logging, get_logger
from src.api.routers.analytics import router as analytics_router
from src.api.routers.health import router as health_router
from src.api.routers.ml import router as ml_router
from src.api.services.ml import (
    MLSnapshotLoadError,
    MLInsightsService,
    load_ml_snapshot,
)


DatabaseFactory = Callable[[Settings], DatabaseResource]


def create_app(
    settings: Settings | None = None,
    database_factory: DatabaseFactory = DatabaseManager,
) -> FastAPI:
    """Build an application with injectable settings and database lifecycle."""

    app_settings = settings or Settings()
    configure_logging(app_settings.log_level)
    logger = get_logger(__name__)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        database = database_factory(app_settings)
        app.state.database = database
        app.state.ml_insights_service = None
        database.start()
        try:
            try:
                snapshot = load_ml_snapshot()
                app.state.ml_insights_service = MLInsightsService(snapshot)
            except MLSnapshotLoadError:
                logger.warning(
                    "ML insights initialization failed; historical ML endpoints "
                    "are unavailable.",
                    extra={"event": "ml_insights_initialization_failed"},
                )
            logger.info(
                "Application started",
                extra={"event": "application_started"},
            )
            yield
        finally:
            app.state.ml_insights_service = None
            database.dispose()
            logger.info(
                "Application stopped",
                extra={"event": "application_stopped"},
            )

    app = FastAPI(
        title="E-Commerce Data Intelligence API",
        description=(
            "Local, read-only API for validated analytics and frozen historical "
            "experimental ML insights. The ML endpoints do not serve a model, "
            "score orders, or perform inference. ML generalization and production "
            "readiness remain NO-GO."
        ),
        version=app_settings.app_version,
        lifespan=lifespan,
    )
    app.state.settings = app_settings
    app.state.ml_insights_service = None

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(app_settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "OPTIONS"],
        allow_headers=["Accept", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next):
        request_id = str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    register_exception_handlers(app)
    app.include_router(health_router, prefix=app_settings.api_v1_prefix)
    app.include_router(analytics_router, prefix=app_settings.api_v1_prefix)
    app.include_router(ml_router, prefix=app_settings.api_v1_prefix)
    return app


app = create_app()
