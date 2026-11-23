"""Business-safe mapping of analytics rows to public API contracts."""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
from typing import TypeVar

from src.api.core.exceptions import APIError, DatabaseError
from src.api.repositories.analytics import AnalyticsRepository
from src.api.schemas.analytics import (
    AnalyticsMeta,
    CategorySales,
    CategorySalesResponse,
    CategorySort,
    CustomerSatisfaction,
    CustomerSatisfactionResponse,
    DeliveryPerformance,
    DeliveryPerformanceResponse,
    DeliverySatisfaction,
    DeliverySatisfactionResponse,
    GlobalKpis,
    MonthlySales,
    MonthlySalesResponse,
    OverviewResponse,
    PaginationMeta,
    PeriodMeta,
    SellerPerformance,
    SellerPerformanceResponse,
    SellerSort,
    SortOrder,
)


R = TypeVar("R")


class AnalyticsService:
    """Preserve view grains and serialize exact analytical values."""

    def __init__(self, repository: AnalyticsRepository) -> None:
        self._repository = repository

    @staticmethod
    def _database_call(operation: Callable[[], R]) -> R:
        try:
            return operation()
        except DatabaseError as exc:
            raise APIError(
                status_code=503,
                code="ANALYTICS_DATABASE_UNAVAILABLE",
                public_message="Analytics data is temporarily unavailable",
            ) from exc

    @staticmethod
    def _validate_period(start_date: date | None, end_date: date | None) -> None:
        if start_date is not None and end_date is not None and start_date > end_date:
            raise APIError(
                status_code=422,
                code="INVALID_DATE_RANGE",
                public_message="start_date must be before or equal to end_date",
            )

    @staticmethod
    def _period_meta(start_date: date | None, end_date: date | None) -> PeriodMeta:
        scope = "filtered_period" if start_date or end_date else "all_time"
        return PeriodMeta(scope=scope, start_date=start_date, end_date=end_date)

    def overview(self) -> OverviewResponse:
        row = self._database_call(self._repository.overview)
        if row is None:
            raise APIError(
                status_code=503,
                code="ANALYTICS_DATA_UNAVAILABLE",
                public_message="Analytics data is temporarily unavailable",
            )
        return OverviewResponse(
            data=GlobalKpis.model_validate(row),
            meta=AnalyticsMeta(scope="all_time"),
        )

    def monthly_sales(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> MonthlySalesResponse:
        self._validate_period(start_date, end_date)
        rows = self._database_call(
            lambda: self._repository.monthly_sales(
                start_date=start_date,
                end_date=end_date,
            )
        )
        return MonthlySalesResponse(
            data=[MonthlySales.model_validate(row) for row in rows],
            meta=self._period_meta(start_date, end_date),
        )

    def categories(
        self,
        *,
        limit: int,
        offset: int,
        sort_by: CategorySort,
        sort_order: SortOrder,
    ) -> CategorySalesResponse:
        rows = self._database_call(
            lambda: self._repository.categories(
                limit=limit,
                offset=offset,
                sort_by=sort_by.value,
                sort_order=sort_order.value,
            )
        )
        return CategorySalesResponse(
            data=[CategorySales.model_validate(row) for row in rows],
            meta=PaginationMeta(
                scope="all_time",
                limit=limit,
                offset=offset,
                sort_by=sort_by.value,
                sort_order=sort_order,
            ),
        )

    def sellers(
        self,
        *,
        limit: int,
        offset: int,
        sort_by: SellerSort,
        sort_order: SortOrder,
    ) -> SellerPerformanceResponse:
        rows = self._database_call(
            lambda: self._repository.sellers(
                limit=limit,
                offset=offset,
                sort_by=sort_by.value,
                sort_order=sort_order.value,
            )
        )
        return SellerPerformanceResponse(
            data=[SellerPerformance.model_validate(row) for row in rows],
            meta=PaginationMeta(
                scope="all_time",
                limit=limit,
                offset=offset,
                sort_by=sort_by.value,
                sort_order=sort_order,
            ),
        )

    def monthly_delivery(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> DeliveryPerformanceResponse:
        self._validate_period(start_date, end_date)
        rows = self._database_call(
            lambda: self._repository.monthly_delivery(
                start_date=start_date,
                end_date=end_date,
            )
        )
        return DeliveryPerformanceResponse(
            data=[DeliveryPerformance.model_validate(row) for row in rows],
            meta=self._period_meta(start_date, end_date),
        )

    def monthly_reviews(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> CustomerSatisfactionResponse:
        self._validate_period(start_date, end_date)
        rows = self._database_call(
            lambda: self._repository.monthly_reviews(
                start_date=start_date,
                end_date=end_date,
            )
        )
        return CustomerSatisfactionResponse(
            data=[CustomerSatisfaction.model_validate(row) for row in rows],
            meta=self._period_meta(start_date, end_date),
        )

    def delivery_satisfaction(self) -> DeliverySatisfactionResponse:
        rows = self._database_call(self._repository.delivery_satisfaction)
        return DeliverySatisfactionResponse(
            data=[DeliverySatisfaction.model_validate(row) for row in rows],
            meta=AnalyticsMeta(scope="all_time"),
        )
