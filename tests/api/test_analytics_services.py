"""Analytics service contracts, exact decimals and view-grain metadata."""

from datetime import date
from decimal import Decimal

import pytest

from src.api.core.exceptions import APIError, DatabaseUnavailableError
from src.api.schemas.analytics import CategorySort, SellerSort, SortOrder
from src.api.services.analytics import AnalyticsService


class FakeRepository:
    def __init__(self) -> None:
        self.fail = False

    def overview(self):
        if self.fail:
            raise DatabaseUnavailableError("secret DSN must not escape")
        return {
            "total_orders": 99441,
            "delivered_orders": 96478,
            "orders_with_items": 98666,
            "total_sales": Decimal("15843553.240000000000000001"),
            "total_product_revenue": Decimal("13591643.7000"),
            "total_freight": Decimal("2251909.5400"),
            "avg_order_value": Decimal("160.5800"),
            "total_payments": Decimal("16008872.1200"),
            "delayed_orders": 6535,
            "delay_rate": Decimal("6.77"),
            "avg_delivery_days": None,
            "total_reviews": 99224,
            "avg_review_score": Decimal("4.09"),
            "satisfaction_rate": Decimal("77.07"),
        }

    def monthly_sales(self, **kwargs):
        return [
            {
                "sales_month": date(2018, 1, 1),
                "total_orders": 100,
                "delivered_orders": 95,
                "orders_with_items": 99,
                "product_revenue": Decimal("1000.10"),
                "freight_revenue": Decimal("100.20"),
                "total_sales": Decimal("1100.30"),
                "avg_order_value": Decimal("11.114141414141"),
                "sales_growth_pct": None,
            }
        ]

    def categories(self, **kwargs):
        return [
            {
                "category_name": "health_beauty",
                "items_sold": 10,
                "total_orders": 9,
                "distinct_products": 8,
                "product_revenue": Decimal("100.01"),
                "freight_revenue": Decimal("10.02"),
                "total_sales": Decimal("110.03"),
                "avg_item_price": Decimal("10.001"),
                "sales_share_pct": Decimal("1.234567"),
                "sales_rank": 1,
            }
        ]

    def sellers(self, **kwargs):
        return [
            {
                "seller_id": "seller-1",
                "seller_city": "sao paulo",
                "seller_state": "SP",
                "total_orders": 10,
                "items_sold": Decimal("12"),
                "product_revenue": Decimal("100.00"),
                "freight_revenue": Decimal("10.00"),
                "total_sales": Decimal("110.00"),
                "avg_order_value": Decimal("11.00"),
                "delivered_orders": 9,
                "evaluated_orders": 8,
                "delayed_orders": 1,
                "delay_rate": Decimal("12.50"),
                "sales_share_pct": Decimal("0.000001"),
                "sales_rank": 1,
            }
        ]

    def monthly_delivery(self, **kwargs):
        return [
            {
                "purchase_month": date(2018, 1, 1),
                "total_orders": 10,
                "delivered_orders": 9,
                "evaluated_orders": 8,
                "delayed_orders": 1,
                "on_time_orders": 7,
                "unknown_delivery_status": 2,
                "delay_rate": Decimal("12.50"),
                "on_time_rate": Decimal("87.50"),
                "avg_delivery_days": Decimal("10.25"),
                "avg_delivery_delay_days": None,
            }
        ]

    def monthly_reviews(self, **kwargs):
        return [
            {
                "review_month": date(2018, 2, 1),
                "total_reviews": 10,
                "reviewed_orders": 10,
                "positive_reviews": 8,
                "negative_reviews": 1,
                "neutral_reviews": 1,
                "avg_review_score": Decimal("4.10"),
                "avg_response_days": Decimal("2.50"),
                "reviews_with_message": 4,
                "reviews_for_delayed_orders": 1,
                "reviews_for_on_time_orders": 8,
                "satisfaction_rate": Decimal("80.00"),
                "dissatisfaction_rate": Decimal("10.00"),
                "message_rate": Decimal("40.00"),
            }
        ]

    def delivery_satisfaction(self):
        return [
            {
                "delivery_status": "delayed",
                "total_reviews": 10,
                "reviewed_orders": 10,
                "avg_review_score": Decimal("2.50"),
                "positive_reviews": 3,
                "negative_reviews": 6,
                "satisfaction_rate": Decimal("30.00"),
                "dissatisfaction_rate": Decimal("60.00"),
            }
        ]


def test_overview_preserves_decimal_precision_percentage_scale_and_null() -> None:
    service = AnalyticsService(FakeRepository())
    payload = service.overview().model_dump(mode="json")

    assert payload["data"]["total_sales"] == "15843553.240000000000000001"
    assert payload["data"]["delay_rate"] == "6.77"
    assert payload["data"]["satisfaction_rate"] == "77.07"
    assert payload["data"]["avg_delivery_days"] is None
    assert payload["meta"]["scope"] == "all_time"
    assert payload["meta"]["percentage_scale"] == "0-100"


def test_monthly_sales_uses_iso_dates_and_filtered_scope() -> None:
    service = AnalyticsService(FakeRepository())
    response = service.monthly_sales(
        start_date=date(2018, 1, 1),
        end_date=date(2018, 2, 1),
    ).model_dump(mode="json")

    assert response["data"][0]["sales_month"] == "2018-01-01"
    assert response["data"][0]["sales_growth_pct"] is None
    assert response["meta"]["scope"] == "filtered_period"


def test_invalid_period_is_rejected_before_repository_call() -> None:
    service = AnalyticsService(FakeRepository())
    with pytest.raises(APIError) as exc_info:
        service.monthly_delivery(
            start_date=date(2018, 2, 1),
            end_date=date(2018, 1, 1),
        )
    assert exc_info.value.status_code == 422
    assert exc_info.value.code == "INVALID_DATE_RANGE"


def test_paginated_resources_are_all_time_and_deterministic_contracts() -> None:
    service = AnalyticsService(FakeRepository())
    categories = service.categories(
        limit=20,
        offset=0,
        sort_by=CategorySort.TOTAL_SALES,
        sort_order=SortOrder.DESC,
    ).model_dump(mode="json")
    sellers = service.sellers(
        limit=10,
        offset=5,
        sort_by=SellerSort.SALES_RANK,
        sort_order=SortOrder.ASC,
    ).model_dump(mode="json")

    assert categories["data"][0]["sales_share_pct"] == "1.234567"
    assert categories["meta"]["scope"] == "all_time"
    assert categories["meta"]["limit"] == 20
    assert sellers["data"][0]["items_sold"] == 12
    assert sellers["meta"]["offset"] == 5


def test_delivery_review_and_status_grains_remain_separate() -> None:
    service = AnalyticsService(FakeRepository())
    delivery = service.monthly_delivery(start_date=None, end_date=None)
    reviews = service.monthly_reviews(start_date=None, end_date=None)
    statuses = service.delivery_satisfaction()

    assert delivery.data[0].purchase_month == date(2018, 1, 1)
    assert reviews.data[0].review_month == date(2018, 2, 1)
    assert statuses.data[0].delivery_status == "delayed"
    assert statuses.meta.scope == "all_time"


def test_database_failure_is_mapped_without_secret_details() -> None:
    repository = FakeRepository()
    repository.fail = True
    service = AnalyticsService(repository)

    with pytest.raises(APIError) as exc_info:
        service.overview()
    assert exc_info.value.status_code == 503
    assert "secret" not in exc_info.value.public_message
