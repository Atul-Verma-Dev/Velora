"""Repository for shopper product reviews (Postgres, parameterized SQL)."""

from app.core.db import db_cursor

LIST_COLUMNS = """
    id, sku, user_id, author_name, rating, title, body, fit, size_worn,
    anonymous, verified, status, (image IS NOT NULL) AS has_image, created_at
"""


def list_reviews(sku: str, limit: int = 60) -> list[dict]:
    """Published reviews for one product, newest first."""
    with db_cursor() as cur:
        cur.execute(
            f"""
            SELECT {LIST_COLUMNS}
            FROM product_reviews
            WHERE sku = %s AND status = 'approved'
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (sku, limit),
        )
        return cur.fetchall()


def get_review(review_id: str) -> dict | None:
    with db_cursor() as cur:
        cur.execute(
            f"SELECT {LIST_COLUMNS} FROM product_reviews WHERE id = %s",
            (review_id,),
        )
        return cur.fetchone()


def create_review(
    *,
    review_id: str,
    sku: str,
    user_id: str,
    author_name: str,
    rating: int,
    title: str,
    body: str,
    fit: str,
    size_worn: str,
    anonymous: bool,
    verified: bool,
    image: bytes | None,
    image_type: str | None,
) -> dict | None:
    """Insert a review. Returns None when this shopper already reviewed the SKU."""
    with db_cursor(commit=True) as cur:
        cur.execute(
            f"""
            INSERT INTO product_reviews (
                id, sku, user_id, author_name, rating, title, body, fit, size_worn,
                anonymous, verified, image, image_type
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (sku, user_id) DO NOTHING
            RETURNING {LIST_COLUMNS}
            """,
            (
                review_id, sku, user_id, author_name, rating, title, body,
                fit, size_worn, anonymous, verified, image, image_type,
            ),
        )
        return cur.fetchone()


def get_review_image(review_id: str) -> tuple[bytes, str] | None:
    with db_cursor() as cur:
        cur.execute(
            "SELECT image, image_type FROM product_reviews WHERE id = %s AND image IS NOT NULL",
            (review_id,),
        )
        row = cur.fetchone()
        if not row:
            return None
        return bytes(row["image"]), row["image_type"] or "image/jpeg"


def has_delivered_order(user_id: str, sku: str) -> bool:
    """True when this shopper has a delivered order containing the SKU."""
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT 1
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            WHERE o.user_id = %s AND o.status = 'Delivered' AND oi.sku = %s
            LIMIT 1
            """,
            (user_id, sku),
        )
        return cur.fetchone() is not None


def delete_review(review_id: str) -> bool:
    with db_cursor(commit=True) as cur:
        cur.execute("DELETE FROM product_reviews WHERE id = %s RETURNING id", (review_id,))
        return cur.fetchone() is not None
