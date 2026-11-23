"""Typed contracts for the seven read-only analytics resources."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import StrEnum
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer


def _decimal_as_string(value: Decimal) -> str:
    """Serialize an exact PostgreSQL numeric without a float conversion."""

    return format(value, "f")


DecimalString = Annotated[
    Decimal,
    PlainSerializer(_decimal_as_string, return_type=str, when_used="json"),
]
PercentageString = Annotated[
    Decimal,
    Field(ge=Decimal("0"), le=Decimal("100")),
    PlainSerializer(_decimal_as_string, return_type=str, when_used="json"),
]


class SortOrder(StrEnum):
    ASC = "asc"
    DESC = "desc"


class CategorySort(StrEnum):
    TOTAL_SALES = "total_sales"
    ITEMS_SOLD = "items_sold"
    TOTAL_ORDERS = "total_orders"
    AVG_ITEM_PRICE = "avg_item_price"
    SALES_RANK = "sales_rank"
    CATEGORY_NAME = "category_name"


class SellerSort(StrEnum):
    TOTAL_SALES = "total_sales"
    ITEMS_SOLD = "items_sold"
    TOTAL_ORDERS = "total_orders"
    AVG_ORDER_VALUE = "avg_order_value"
    DELAY_RATE = "delay_rate"
    SALES_RANK = "sales_rank"
    SELLER_ID = "seller_id"


class AnalyticsModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AnalyticsMeta(AnalyticsModel):
    scope: Literal["all_time", "filtered_period"]
    percentage_scale: Literal["0-100"] = "0-100"
    decimal_serialization: Literal["string"] = "string"


class PeriodMeta(AnalyticsMeta):
    start_date: date | None = None
    end_date: date | None = None


class PaginationMeta(AnalyticsMeta):
    limit: int
    offset: int
    sort_by: str
    sort_order: SortOrder


T = TypeVar("T")
M = TypeVar("M", bound=AnalyticsMeta)


class AnalyticsResponse(AnalyticsModel, Generic[T, M]):
    data: T
    meta: M


class GlobalKpis(AnalyticsModel):
    total_orders: int
    delivered_orders: int
    orders_with_items: int
    total_sales: DecimalString = Field(description="Exact BRL amount as a string")
    total_product_revenue: DecimalString = Field(
        description="Exact BRL amount as a string"
    )
    total_freight: DecimalString = Field(description="Exact BRL amount as a string")
    avg_order_value: DecimalString | None = Field(
        description="Exact BRL amount as a string"
    )
    total_payments: DecimalString = Field(description="Exact BRL amount as a string")
    delayed_orders: int
    delay_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    avg_delivery_days: DecimalString | None = Field(
        description="Exact decimal days as a string"
    )
    total_reviews: int
    avg_review_score: DecimalString | None = Field(
        description="Exact decimal score as a string"
    )
    satisfaction_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )


class MonthlySales(AnalyticsModel):
    sales_month: date
    total_orders: int
    delivered_orders: int
    orders_with_items: int
    product_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    freight_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    total_sales: DecimalString = Field(description="Exact BRL amount as a string")
    avg_order_value: DecimalString | None = Field(
        description="Exact BRL amount as a string"
    )
    sales_growth_pct: DecimalString | None = Field(
        description="Percentage points on the 0-100 scale"
    )


class CategorySales(AnalyticsModel):
    category_name: str
    items_sold: int
    total_orders: int
    distinct_products: int
    product_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    freight_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    total_sales: DecimalString = Field(description="Exact BRL amount as a string")
    avg_item_price: DecimalString | None = Field(
        description="Exact BRL amount as a string"
    )
    sales_share_pct: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    sales_rank: int


class SellerPerformance(AnalyticsModel):
    seller_id: str
    seller_city: str
    seller_state: str
    total_orders: int
    items_sold: int
    product_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    freight_revenue: DecimalString = Field(description="Exact BRL amount as a string")
    total_sales: DecimalString = Field(description="Exact BRL amount as a string")
    avg_order_value: DecimalString | None = Field(
        description="Exact BRL amount as a string"
    )
    delivered_orders: int
    evaluated_orders: int
    delayed_orders: int
    delay_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    sales_share_pct: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    sales_rank: int


class DeliveryPerformance(AnalyticsModel):
    purchase_month: date
    total_orders: int
    delivered_orders: int
    evaluated_orders: int
    delayed_orders: int
    on_time_orders: int
    unknown_delivery_status: int
    delay_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    on_time_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    avg_delivery_days: DecimalString | None = Field(
        description="Exact decimal days as a string"
    )
    avg_delivery_delay_days: DecimalString | None = Field(
        description="Exact decimal days as a string"
    )


class CustomerSatisfaction(AnalyticsModel):
    review_month: date
    total_reviews: int
    reviewed_orders: int
    positive_reviews: int
    negative_reviews: int
    neutral_reviews: int
    avg_review_score: DecimalString | None = Field(
        description="Exact decimal score as a string"
    )
    avg_response_days: DecimalString | None = Field(
        description="Exact decimal days as a string"
    )
    reviews_with_message: int
    reviews_for_delayed_orders: int
    reviews_for_on_time_orders: int
    satisfaction_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    dissatisfaction_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    message_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )


class DeliverySatisfaction(AnalyticsModel):
    delivery_status: Literal["delayed", "on_time", "unknown"]
    total_reviews: int
    reviewed_orders: int
    avg_review_score: DecimalString | None = Field(
        description="Exact decimal score as a string"
    )
    positive_reviews: int
    negative_reviews: int
    satisfaction_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )
    dissatisfaction_rate: PercentageString | None = Field(
        description="Percentage points on the 0-100 scale"
    )


OverviewResponse = AnalyticsResponse[GlobalKpis, AnalyticsMeta]
MonthlySalesResponse = AnalyticsResponse[list[MonthlySales], PeriodMeta]
CategorySalesResponse = AnalyticsResponse[list[CategorySales], PaginationMeta]
SellerPerformanceResponse = AnalyticsResponse[list[SellerPerformance], PaginationMeta]
DeliveryPerformanceResponse = AnalyticsResponse[list[DeliveryPerformance], PeriodMeta]
CustomerSatisfactionResponse = AnalyticsResponse[list[CustomerSatisfaction], PeriodMeta]
DeliverySatisfactionResponse = AnalyticsResponse[
    list[DeliverySatisfaction], AnalyticsMeta
]
