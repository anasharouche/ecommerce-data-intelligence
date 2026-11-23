"""Static SQLAlchemy Core guarantees for analytics repositories."""

from contextlib import contextmanager
from datetime import date

import pytest

from src.api.repositories.analytics import AnalyticsRepository


class FakeResult:
    def __init__(self, rows):
        self.rows = rows

    def mappings(self):
        return self

    def all(self):
        return self.rows

    def one_or_none(self):
        return self.rows[0] if self.rows else None


class FakeConnection:
    def __init__(self, database) -> None:
        self.database = database

    def execute(self, statement):
        self.database.statements.append(statement)
        return FakeResult(self.database.rows)


class FakeDatabase:
    def __init__(self, rows=None) -> None:
        self.rows = rows or []
        self.statements = []

    @contextmanager
    def connection(self):
        yield FakeConnection(self)


def test_all_repository_methods_select_only_the_seven_approved_views() -> None:
    database = FakeDatabase(rows=[{}])
    repository = AnalyticsRepository(database)

    repository.overview()
    database.rows = []
    repository.monthly_sales(start_date=None, end_date=None)
    repository.categories(
        limit=20,
        offset=0,
        sort_by="total_sales",
        sort_order="desc",
    )
    repository.sellers(
        limit=20,
        offset=0,
        sort_by="sales_rank",
        sort_order="asc",
    )
    repository.monthly_delivery(start_date=None, end_date=None)
    repository.monthly_reviews(start_date=None, end_date=None)
    repository.delivery_satisfaction()

    sql = "\n".join(str(statement) for statement in database.statements)
    expected_views = {
        "analytics.vw_global_kpis",
        "analytics.vw_monthly_sales",
        "analytics.vw_category_sales",
        "analytics.vw_seller_performance",
        "analytics.vw_delivery_performance",
        "analytics.vw_customer_satisfaction",
        "analytics.vw_delivery_satisfaction",
    }
    assert len(database.statements) == 7
    assert all(view in sql for view in expected_views)
    assert "SELECT *" not in sql.upper()
    assert not any(
        keyword in sql.upper()
        for keyword in (" INSERT ", " UPDATE ", " DELETE ", " ALTER ", " DROP ")
    )


def test_temporal_filters_are_bound_and_months_are_ordered() -> None:
    database = FakeDatabase()
    repository = AnalyticsRepository(database)
    start = date(2018, 1, 1)
    end = date(2018, 3, 1)

    repository.monthly_sales(start_date=start, end_date=end)
    statement = database.statements[0]
    sql = str(statement)

    assert "sales_month >=" in sql
    assert "sales_month <=" in sql
    assert "ORDER BY analytics.vw_monthly_sales.sales_month ASC" in sql
    assert start in statement.compile().params.values()
    assert end in statement.compile().params.values()
    assert "2018-01-01" not in sql


def test_category_sort_uses_allowlist_and_stable_secondary_order() -> None:
    database = FakeDatabase()
    repository = AnalyticsRepository(database)
    repository.categories(
        limit=25,
        offset=10,
        sort_by="total_sales",
        sort_order="desc",
    )

    sql = str(database.statements[0])
    assert "total_sales DESC" in sql
    assert "category_name ASC" in sql
    assert "LIMIT" in sql and "OFFSET" in sql


@pytest.mark.parametrize(
    ("sort_by", "sort_order"),
    [("unsafe;drop table", "desc"), ("total_sales", "sideways")],
)
def test_repository_rejects_non_allowlisted_sorting(
    sort_by: str,
    sort_order: str,
) -> None:
    repository = AnalyticsRepository(FakeDatabase())
    with pytest.raises(ValueError, match="Unsupported sort"):
        repository.categories(
            limit=20,
            offset=0,
            sort_by=sort_by,
            sort_order=sort_order,
        )
