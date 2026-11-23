"""SQLAlchemy Core access limited to the seven approved analytics views."""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import BigInteger, Date, Numeric, String, column, select, table
from sqlalchemy.sql import Select

from src.api.core.database import DatabaseResource


def _view(name: str, *columns):
    return table(name, *columns, schema="analytics")


GLOBAL_KPIS = _view(
    "vw_global_kpis",
    column("total_orders", BigInteger),
    column("delivered_orders", BigInteger),
    column("orders_with_items", BigInteger),
    column("total_sales", Numeric),
    column("total_product_revenue", Numeric),
    column("total_freight", Numeric),
    column("avg_order_value", Numeric),
    column("total_payments", Numeric),
    column("delayed_orders", BigInteger),
    column("delay_rate", Numeric),
    column("avg_delivery_days", Numeric),
    column("total_reviews", BigInteger),
    column("avg_review_score", Numeric),
    column("satisfaction_rate", Numeric),
)

MONTHLY_SALES = _view(
    "vw_monthly_sales",
    column("sales_month", Date),
    column("total_orders", BigInteger),
    column("delivered_orders", BigInteger),
    column("orders_with_items", BigInteger),
    column("product_revenue", Numeric),
    column("freight_revenue", Numeric),
    column("total_sales", Numeric),
    column("avg_order_value", Numeric),
    column("sales_growth_pct", Numeric),
)

CATEGORY_SALES = _view(
    "vw_category_sales",
    column("category_name", String),
    column("items_sold", BigInteger),
    column("total_orders", BigInteger),
    column("distinct_products", BigInteger),
    column("product_revenue", Numeric),
    column("freight_revenue", Numeric),
    column("total_sales", Numeric),
    column("avg_item_price", Numeric),
    column("sales_share_pct", Numeric),
    column("sales_rank", BigInteger),
)

SELLER_PERFORMANCE = _view(
    "vw_seller_performance",
    column("seller_id", String),
    column("seller_city", String),
    column("seller_state", String),
    column("total_orders", BigInteger),
    column("items_sold", Numeric),
    column("product_revenue", Numeric),
    column("freight_revenue", Numeric),
    column("total_sales", Numeric),
    column("avg_order_value", Numeric),
    column("delivered_orders", BigInteger),
    column("evaluated_orders", BigInteger),
    column("delayed_orders", BigInteger),
    column("delay_rate", Numeric),
    column("sales_share_pct", Numeric),
    column("sales_rank", BigInteger),
)

DELIVERY_PERFORMANCE = _view(
    "vw_delivery_performance",
    column("purchase_month", Date),
    column("total_orders", BigInteger),
    column("delivered_orders", BigInteger),
    column("evaluated_orders", BigInteger),
    column("delayed_orders", BigInteger),
    column("on_time_orders", BigInteger),
    column("unknown_delivery_status", BigInteger),
    column("delay_rate", Numeric),
    column("on_time_rate", Numeric),
    column("avg_delivery_days", Numeric),
    column("avg_delivery_delay_days", Numeric),
)

CUSTOMER_SATISFACTION = _view(
    "vw_customer_satisfaction",
    column("review_month", Date),
    column("total_reviews", BigInteger),
    column("reviewed_orders", BigInteger),
    column("positive_reviews", BigInteger),
    column("negative_reviews", BigInteger),
    column("neutral_reviews", BigInteger),
    column("avg_review_score", Numeric),
    column("avg_response_days", Numeric),
    column("reviews_with_message", BigInteger),
    column("reviews_for_delayed_orders", BigInteger),
    column("reviews_for_on_time_orders", BigInteger),
    column("satisfaction_rate", Numeric),
    column("dissatisfaction_rate", Numeric),
    column("message_rate", Numeric),
)

DELIVERY_SATISFACTION = _view(
    "vw_delivery_satisfaction",
    column("delivery_status", String),
    column("total_reviews", BigInteger),
    column("reviewed_orders", BigInteger),
    column("avg_review_score", Numeric),
    column("positive_reviews", BigInteger),
    column("negative_reviews", BigInteger),
    column("satisfaction_rate", Numeric),
    column("dissatisfaction_rate", Numeric),
)


CATEGORY_SORT_COLUMNS = {
    name: CATEGORY_SALES.c[name]
    for name in (
        "total_sales",
        "items_sold",
        "total_orders",
        "avg_item_price",
        "sales_rank",
        "category_name",
    )
}

SELLER_SORT_COLUMNS = {
    name: SELLER_PERFORMANCE.c[name]
    for name in (
        "total_sales",
        "items_sold",
        "total_orders",
        "avg_order_value",
        "delay_rate",
        "sales_rank",
        "seller_id",
    )
}


class AnalyticsRepository:
    """Execute fixed SELECT statements against approved analytics views only."""

    def __init__(self, database: DatabaseResource) -> None:
        self._database = database

    def _all(self, statement: Select[Any]) -> list[dict[str, Any]]:
        with self._database.connection() as connection:
            result = connection.execute(statement)
            return [dict(row) for row in result.mappings().all()]

    def _one_or_none(self, statement: Select[Any]) -> dict[str, Any] | None:
        with self._database.connection() as connection:
            row = connection.execute(statement).mappings().one_or_none()
            return dict(row) if row is not None else None

    def overview(self) -> dict[str, Any] | None:
        statement = select(*GLOBAL_KPIS.c).select_from(GLOBAL_KPIS).limit(1)
        return self._one_or_none(statement)

    def monthly_sales(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> list[dict[str, Any]]:
        statement = select(*MONTHLY_SALES.c).select_from(MONTHLY_SALES)
        if start_date is not None:
            statement = statement.where(MONTHLY_SALES.c.sales_month >= start_date)
        if end_date is not None:
            statement = statement.where(MONTHLY_SALES.c.sales_month <= end_date)
        statement = statement.order_by(MONTHLY_SALES.c.sales_month.asc())
        return self._all(statement)

    def categories(
        self,
        *,
        limit: int,
        offset: int,
        sort_by: str,
        sort_order: str,
    ) -> list[dict[str, Any]]:
        statement = select(*CATEGORY_SALES.c).select_from(CATEGORY_SALES)
        statement = self._apply_order(
            statement,
            columns=CATEGORY_SORT_COLUMNS,
            sort_by=sort_by,
            sort_order=sort_order,
            stable_column=CATEGORY_SALES.c.category_name,
        )
        return self._all(statement.limit(limit).offset(offset))

    def sellers(
        self,
        *,
        limit: int,
        offset: int,
        sort_by: str,
        sort_order: str,
    ) -> list[dict[str, Any]]:
        statement = select(*SELLER_PERFORMANCE.c).select_from(SELLER_PERFORMANCE)
        statement = self._apply_order(
            statement,
            columns=SELLER_SORT_COLUMNS,
            sort_by=sort_by,
            sort_order=sort_order,
            stable_column=SELLER_PERFORMANCE.c.seller_id,
        )
        return self._all(statement.limit(limit).offset(offset))

    def monthly_delivery(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> list[dict[str, Any]]:
        statement = select(*DELIVERY_PERFORMANCE.c).select_from(
            DELIVERY_PERFORMANCE
        )
        if start_date is not None:
            statement = statement.where(
                DELIVERY_PERFORMANCE.c.purchase_month >= start_date
            )
        if end_date is not None:
            statement = statement.where(
                DELIVERY_PERFORMANCE.c.purchase_month <= end_date
            )
        statement = statement.order_by(DELIVERY_PERFORMANCE.c.purchase_month.asc())
        return self._all(statement)

    def monthly_reviews(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
    ) -> list[dict[str, Any]]:
        statement = select(*CUSTOMER_SATISFACTION.c).select_from(
            CUSTOMER_SATISFACTION
        )
        if start_date is not None:
            statement = statement.where(
                CUSTOMER_SATISFACTION.c.review_month >= start_date
            )
        if end_date is not None:
            statement = statement.where(
                CUSTOMER_SATISFACTION.c.review_month <= end_date
            )
        statement = statement.order_by(CUSTOMER_SATISFACTION.c.review_month.asc())
        return self._all(statement)

    def delivery_satisfaction(self) -> list[dict[str, Any]]:
        statement = (
            select(*DELIVERY_SATISFACTION.c)
            .select_from(DELIVERY_SATISFACTION)
            .order_by(DELIVERY_SATISFACTION.c.delivery_status.asc())
        )
        return self._all(statement)

    @staticmethod
    def _apply_order(
        statement: Select[Any],
        *,
        columns: dict[str, Any],
        sort_by: str,
        sort_order: str,
        stable_column: Any,
    ) -> Select[Any]:
        if sort_by not in columns:
            raise ValueError("Unsupported sort column")
        if sort_order not in {"asc", "desc"}:
            raise ValueError("Unsupported sort order")

        primary_column = columns[sort_by]
        primary = (
            primary_column.asc() if sort_order == "asc" else primary_column.desc()
        )
        if primary_column is stable_column:
            return statement.order_by(primary)
        return statement.order_by(primary, stable_column.asc())
