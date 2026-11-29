"""Search API endpoints."""

from fastapi import APIRouter, Query

from app.repositories.product import search_products as search_product_rows
from app.repositories.search import log_search_event, get_search_events, search_metrics
from app.schemas.search import SearchLogRequest

router = APIRouter()


@router.get("/products")
def search_products(
    q: str = "",
    category: str | None = None,
    subcategory: str | None = None,
    gender: str | None = None,
    colour_family: str | None = None,
    occasion: str | None = None,
    max_price: float | None = None,
    min_price: float | None = None,
    in_stock: bool = True,
    limit: int = Query(default=60, ge=1, le=100),
):
    """Server-side product search with strict constraint filtering in SQL.

    This backs the deterministic frontend parser when VITE_API_BACKEND=true. The
    frontend engine in src/lib/search.js remains the primary discovery path and
    the fallback whenever this endpoint is unavailable.
    """
    rows = search_product_rows(
        q=q.strip(),
        category=category,
        subcategory=subcategory,
        gender=gender,
        colour_family=colour_family,
        occasion=occasion,
        max_price=max_price,
        min_price=min_price,
        in_stock=in_stock,
        limit=limit,
    )
    return {"results": rows, "query": q, "count": len(rows)}


@router.post("/log")
def log_search(req: SearchLogRequest):
    """Log a search event.

    Accepts a JSON body matching SearchLogRequest. The previous scalar
    (query-parameter) signature is replaced so the frontend can POST JSON.
    """
    eid = log_search_event(
        query=req.query,
        has_image=req.has_image,
        result_count=req.result_count,
        excluded=req.excluded,
        duration_ms=req.duration_ms,
    )
    return {"id": eid}


@router.get("/events")
def search_events(limit: int = 60):
    return get_search_events(limit=limit)


@router.get("/metrics")
def search_metrics_endpoint():
    return search_metrics()
