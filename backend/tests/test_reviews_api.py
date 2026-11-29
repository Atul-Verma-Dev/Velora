"""Product review API tests.

The repository layer is stubbed, so these exercise the real HTTP contract —
validation, the one-review-per-product rule, the photo limit and the image
endpoint — without needing the Neon database.
"""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.api import reviews as reviews_api
from app.main import app

SKU = "VLR-1001"
REVIEWS = "/api/v1/reviews"


def row(**overrides):
    base = {
        "id": "rv-abc123",
        "sku": SKU,
        "user_id": "u-demo",
        "author_name": "Asha Rao",
        "rating": 5,
        "title": "Lovely cotton",
        "body": "The fabric is soft and the collar holds its shape.",
        "fit": "Just right",
        "size_worn": "M",
        "anonymous": False,
        "verified": True,
        "status": "approved",
        "has_image": True,
        "created_at": datetime(2026, 11, 29, 10, 0, 0),
    }
    base.update(overrides)
    return base


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture(autouse=True)
def product_exists(monkeypatch):
    monkeypatch.setattr(reviews_api, "get_product_by_sku", lambda sku: {"sku": sku})


def valid_form(**overrides):
    data = {
        "sku": SKU,
        "rating": "5",
        "body": "The fabric is soft and the collar holds its shape.",
        "user_id": "u-demo",
        "author_name": "Asha Rao",
        "title": "Lovely cotton",
        "fit": "Just right",
        "size_worn": "M",
        "anonymous": "false",
    }
    data.update(overrides)
    return data


def test_list_returns_reviews_shaped_for_the_ui(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "list_reviews", lambda sku: [row()])

    res = client.get(f"{REVIEWS}/{SKU}")

    assert res.status_code == 200
    body = res.json()
    assert body["count"] == 1
    item = body["items"][0]
    assert item["productId"] == SKU
    assert item["photo"] == "/api/v1/reviews/rv-abc123/image"
    assert item["date"] == "29 Nov 2026"
    assert item["verified"] is True


def test_anonymous_review_hides_the_name(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "list_reviews", lambda sku: [row(anonymous=True)])
    item = client.get(f"{REVIEWS}/{SKU}").json()["items"][0]
    assert item["name"] == "Anonymous shopper"


def test_create_review_persists_and_returns_it(client, monkeypatch):
    captured = {}

    def fake_create(**kwargs):
        captured.update(kwargs)
        return row(id=kwargs["review_id"], title=kwargs["title"])

    monkeypatch.setattr(reviews_api.repo, "create_review", fake_create)
    monkeypatch.setattr(reviews_api.repo, "has_delivered_order", lambda user_id, sku: True)

    res = client.post(REVIEWS, data=valid_form())

    assert res.status_code == 201
    assert res.json()["productId"] == SKU
    assert captured["sku"] == SKU
    assert captured["rating"] == 5
    assert captured["verified"] is True
    assert captured["image"] is None


def test_one_review_per_product(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "create_review", lambda **kwargs: None)

    res = client.post(REVIEWS, data=valid_form())

    assert res.status_code == 409
    assert "already reviewed" in res.json()["detail"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("rating", "0"),
        ("rating", "6"),
        ("body", "too short"),
        ("body", "x" * 1201),
        ("sku", ""),
    ],
)
def test_invalid_fields_are_rejected(client, monkeypatch, field, value):
    monkeypatch.setattr(reviews_api.repo, "create_review", lambda **kwargs: row())
    res = client.post(REVIEWS, data=valid_form(**{field: value}))
    assert res.status_code == 422


def test_unknown_product_is_not_found(client, monkeypatch):
    monkeypatch.setattr(reviews_api, "get_product_by_sku", lambda sku: None)
    res = client.post(REVIEWS, data=valid_form(sku="VLR-NOPE"))
    assert res.status_code == 404


def test_photo_is_stored_with_the_review(client, monkeypatch):
    captured = {}

    def fake_create(**kwargs):
        captured.update(kwargs)
        return row()

    monkeypatch.setattr(reviews_api.repo, "create_review", fake_create)
    image = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    res = client.post(
        REVIEWS,
        data=valid_form(),
        files={"image": ("photo.png", image, "image/png")},
    )

    assert res.status_code == 201
    assert captured["image"] == image
    assert captured["image_type"] == "image/png"


def test_photo_type_is_restricted(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "create_review", lambda **kwargs: row())
    res = client.post(
        REVIEWS,
        data=valid_form(),
        files={"image": ("notes.txt", b"hello", "text/plain")},
    )
    assert res.status_code == 422
    assert "JPEG" in res.json()["detail"]


def test_photo_size_is_capped(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "create_review", lambda **kwargs: row())
    big = b"0" * (reviews_api.MAX_IMAGE_BYTES + 1)
    res = client.post(
        REVIEWS,
        data=valid_form(),
        files={"image": ("big.jpg", big, "image/jpeg")},
    )
    assert res.status_code == 422


def test_image_endpoint_serves_bytes(client, monkeypatch):
    monkeypatch.setattr(
        reviews_api.repo, "get_review_image", lambda review_id: (b"png-bytes", "image/png")
    )
    res = client.get(f"{REVIEWS}/rv-abc123/image")
    assert res.status_code == 200
    assert res.content == b"png-bytes"
    assert res.headers["content-type"] == "image/png"
    assert "immutable" in res.headers["cache-control"]


def test_missing_image_is_not_found(client, monkeypatch):
    monkeypatch.setattr(reviews_api.repo, "get_review_image", lambda review_id: None)
    assert client.get(f"{REVIEWS}/rv-nope/image").status_code == 404
