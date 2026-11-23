"""Database dependency bound to the current application lifecycle."""

from fastapi import Depends, Request

from src.api.core.database import DatabaseResource
from src.api.core.exceptions import DatabaseNotConfiguredError
from src.api.repositories.analytics import AnalyticsRepository
from src.api.services.analytics import AnalyticsService


def get_database(request: Request) -> DatabaseResource:
    """Return the application-scoped database resource."""

    database = getattr(request.app.state, "database", None)
    if database is None:
        raise DatabaseNotConfiguredError("Database lifecycle is not initialized")
    return database


def get_analytics_repository(
    database: DatabaseResource = Depends(get_database),
) -> AnalyticsRepository:
    """Build a request-scoped repository over the application pool."""

    return AnalyticsRepository(database)


def get_analytics_service(
    repository: AnalyticsRepository = Depends(get_analytics_repository),
) -> AnalyticsService:
    """Build the analytics service without creating a new engine."""

    return AnalyticsService(repository)
