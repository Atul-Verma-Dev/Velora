"""Shopper product reviews with an optional photo.

Reviews are stored in Postgres and the photo is kept as bytes in the same row,
so there is no writable-filesystem dependency. Only published reviews are
listed; a shopper can post one review per product.

Note: Velora has no real authentication — the browser sends its demo user id and
display name. That id is used to enforce one review per product and to decide
the "verified purchase" badge from a delivered order.
"""

import uuid
from datetime import datetime

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from app.repositories import review as repo
from app.repositories.product import get_product_by_sku

router = APIRouter()

MAX_IMAGE_BYTES = 2 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MIN_BODY = 12
MAX_BODY = 1200
MAX_TITLE = 80
FIT_VALUES = {"Just right", "Slightly tight", "Slightly loose", "Very tight", "Very loose"}


def _public(row: dict) -> dict:
    created = row.get("created_at")
    if isinstance(created, datetime):
        created = created.strftime("%d %b %Y")
    return {
        "id": row["id"],
        "productId": row["sku"],
        "userId": row["user_id"],
        "name": "Anonymous shopper" if row["anonymous"] else row["author_name"],
        "rating": int(row["rating"]),
        "title": row["title"] or "My review",
        "body": row["body"],
        "fit": row["fit"] or "Just right",
        "sizeWorn": row["size_worn"] or "",
        "photo": f"/api/v1/reviews/{row['id']}/image" if row["has_image"] else "",
        "date": created or "",
        "verified": bool(row["verified"]),
        "status": row["status"],
        "helpful": 0,
    }


@router.get("/{review_id}/image")
def review_image(review_id: str):
    found = repo.get_review_image(review_id)
    if not found:
        raise HTTPException(status_code=404, detail="Review image not found")
    data, media_type = found
    return Response(
        content=data,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.get("/{sku}")
def list_reviews(sku: str):
    rows = repo.list_reviews(sku)
    return {"items": [_public(row) for row in rows], "count": len(rows)}


@router.post("", status_code=201)
async def create_review(
    sku: str = Form(..., min_length=1, max_length=64),
    rating: int = Form(...),
    body: str = Form(...),
    user_id: str = Form(..., min_length=1, max_length=64),
    author_name: str = Form(..., min_length=1, max_length=80),
    title: str = Form("", max_length=MAX_TITLE),
    fit: str = Form("Just right", max_length=32),
    size_worn: str = Form("", max_length=16),
    anonymous: bool = Form(False),
    image: UploadFile | None = File(None),
):
    if not 1 <= rating <= 5:
        raise HTTPException(status_code=422, detail="Rating must be between 1 and 5")
    text = body.strip()
    if not MIN_BODY <= len(text) <= MAX_BODY:
        raise HTTPException(
            status_code=422,
            detail=f"Review must be between {MIN_BODY} and {MAX_BODY} characters",
        )
    if fit not in FIT_VALUES:
        raise HTTPException(status_code=422, detail="Unknown fit option")
    if not get_product_by_sku(sku):
        raise HTTPException(status_code=404, detail="Product not found")

    image_bytes: bytes | None = None
    image_type: str | None = None
    if image is not None and image.filename:
        if image.content_type not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(
                status_code=422,
                detail="Photo must be a JPEG, PNG or WebP image",
            )
        image_bytes = await image.read()
        if len(image_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=422, detail="Photo must be 2 MB or smaller")
        if not image_bytes:
            raise HTTPException(status_code=422, detail="Photo could not be read")
        image_type = image.content_type

    row = repo.create_review(
        review_id=f"rv-{uuid.uuid4().hex[:12]}",
        sku=sku,
        user_id=user_id.strip(),
        author_name=author_name.strip(),
        rating=rating,
        title=title.strip(),
        body=text,
        fit=fit,
        size_worn=size_worn.strip(),
        anonymous=anonymous,
        verified=repo.has_delivered_order(user_id.strip(), sku),
        image=image_bytes,
        image_type=image_type,
    )
    if row is None:
        raise HTTPException(status_code=409, detail="You have already reviewed this product")
    return _public(row)
