"""Backend search contract tests.

These pin two things without needing a database:
  * the endpoint forwards every structured constraint to the repository, and
  * the SQL filters are parameterized hard constraints, never string-built.
"""

from contextlib import contextmanager

import app.repositories.product as product_repo
from app.api import search as search_api


def test_endpoint_forwards_structured_constraints(monkeypatch):
    captured = {}

    def fake_repository(**kwargs):
        captured.update(kwargs)
        return []

    monkeypatch.setattr(search_api, "search_product_rows", fake_repository)

    result = search_api.search_products(
        q="  kurtas  ",
        category="Ethnic Wear",
        subcategory="Kurta Sets",
        gender="Women",
        colour_family="Yellow",
        occasion="Festive",
        max_price=3000,
        min_price=500,
        in_stock=True,
        limit=40,
    )

    assert captured == {
        "q": "kurtas",
        "category": "Ethnic Wear",
        "subcategory": "Kurta Sets",
        "gender": "Women",
        "colour_family": "Yellow",
        "occasion": "Festive",
        "max_price": 3000,
        "min_price": 500,
        "in_stock": True,
        "limit": 40,
    }
    assert result["count"] == 0
    assert result["query"] == "  kurtas  "


def test_search_sql_is_parameterized_and_applies_hard_filters(monkeypatch):
    captured = {"sql": [], "params": []}

    class FakeCursor:
        def execute(self, sql, params=None):
            captured["sql"].append(sql)
            captured["params"].append(params)

        def fetchall(self):
            return []

    @contextmanager
    def fake_db_cursor(commit=False):
        yield FakeCursor()

    monkeypatch.setattr(product_repo, "db_cursor", fake_db_cursor)

    product_repo.search_products(
        q="kurtas",
        category="Ethnic Wear",
        subcategory="Kurta Sets",
        gender="Women",
        max_price=3000,
        in_stock=True,
        limit=10,
    )

    sql = captured["sql"][0]
    params = captured["params"][0]

    # Every structured constraint is applied in SQL, before the row limit.
    assert "status = %s" in sql
    assert "category = %s" in sql
    assert "subcategory = %s" in sql
    assert "(gender = %s OR gender = 'Unisex')" in sql
    assert "price <= %s" in sql
    assert "stock > 0" in sql

    # User input is bound as parameters, never interpolated into the statement.
    assert "kurtas" not in sql
    assert "3000" not in sql
    assert "%kurtas%" in params
    assert 3000 in params
    assert params[-2:] == (10, 0)  # limit, offset


def test_min_price_is_only_applied_when_supplied(monkeypatch):
    captured = {}

    class FakeCursor:
        def execute(self, sql, params=None):
            captured.setdefault("sql", sql)

        def fetchall(self):
            return []

    @contextmanager
    def fake_db_cursor(commit=False):
        yield FakeCursor()

    monkeypatch.setattr(product_repo, "db_cursor", fake_db_cursor)

    product_repo.search_products(max_price=2000, in_stock=False, limit=5)

    assert "price <= %s" in captured["sql"]
    assert "price >= %s" not in captured["sql"]
    assert "stock > 0" not in captured["sql"]
