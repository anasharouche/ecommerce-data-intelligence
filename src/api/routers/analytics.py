"""Synchronous REST routes for the seven approved analytics views."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from src.api.dependencies.database import get_analytics_service
from src.api.schemas.analytics import (
    CategorySalesResponse,
    CategorySort,
    CustomerSatisfactionResponse,
    DeliveryPerformanceResponse,
    DeliverySatisfactionResponse,
    MonthlySalesResponse,
    OverviewResponse,
    SellerPerformanceResponse,
    SellerSort,
    SortOrder,
)
from src.api.services.analytics import AnalyticsService


router = APIRouter(prefix="/analytics", tags=["analytics"])

StartDate = Annotated[
    date | None,
    Query(description="Inclusive first month in ISO YYYY-MM-DD format"),
]
EndDate = Annotated[
    date | None,
    Query(description="Inclusive last month in ISO YYYY-MM-DD format"),
]
PageLimit = Annotated[
    int,
    Query(ge=1, le=100, description="Number of rows, from 1 through 100"),
]
PageOffset = Annotated[
    int,
    Query(ge=0, description="Number of rows to skip"),
]


@router.get("/overview", response_model=OverviewResponse)
def overview(
    service: AnalyticsService = Depends(get_analytics_service),
) -> OverviewResponse:
    """Return the single global KPI snapshot."""

    return service.overview()


@router.get("/sales/monthly", response_model=MonthlySalesResponse)
def monthly_sales(
    start_date: StartDate = None,
    end_date: EndDate = None,
    service: AnalyticsService = Depends(get_analytics_service),
) -> MonthlySalesResponse:
    """Return sales months ordered chronologically."""

    return service.monthly_sales(start_date=start_date, end_date=end_date)


@router.get("/categories", response_model=CategorySalesResponse)
def categories(
    limit: PageLimit = 20,
    offset: PageOffset = 0,
    sort_by: CategorySort = CategorySort.TOTAL_SALES,
    sort_order: SortOrder = SortOrder.DESC,
    service: AnalyticsService = Depends(get_analytics_service),
) -> CategorySalesResponse:
    """Return a deterministic, bounded all-time category ranking."""

    return service.categories(
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get("/sellers", response_model=SellerPerformanceResponse)
def sellers(
    limit: PageLimit = 20,
    offset: PageOffset = 0,
    sort_by: SellerSort = SellerSort.TOTAL_SALES,
    sort_order: SortOrder = SortOrder.DESC,
    service: AnalyticsService = Depends(get_analytics_service),
) -> SellerPerformanceResponse:
    """Return a deterministic, bounded all-time seller ranking."""

    return service.sellers(
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get("/delivery/monthly", response_model=DeliveryPerformanceResponse)
def monthly_delivery(
    start_date: StartDate = None,
    end_date: EndDate = None,
    service: AnalyticsService = Depends(get_analytics_service),
) -> DeliveryPerformanceResponse:
    """Return purchase-month delivery performance."""

    return service.monthly_delivery(start_date=start_date, end_date=end_date)


@router.get("/reviews/monthly", response_model=CustomerSatisfactionResponse)
def monthly_reviews(
    start_date: StartDate = None,
    end_date: EndDate = None,
    service: AnalyticsService = Depends(get_analytics_service),
) -> CustomerSatisfactionResponse:
    """Return review-creation-month satisfaction metrics."""

    return service.monthly_reviews(start_date=start_date, end_date=end_date)


@router.get(
    "/delivery-satisfaction",
    response_model=DeliverySatisfactionResponse,
)
def delivery_satisfaction(
    service: AnalyticsService = Depends(get_analytics_service),
) -> DeliverySatisfactionResponse:
    """Return the all-time satisfaction split by delivery status."""

    return service.delivery_satisfaction()
