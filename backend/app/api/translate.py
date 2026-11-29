"""Dynamic translation endpoint for seller/shopper authored text.

Product titles, descriptions and reviews change whenever a seller publishes or
edits a listing, so they cannot be shipped in the static frontend dictionary.
The browser asks for the strings it is about to show and gets Hindi back.
"""

import logging
import time
from collections import defaultdict, deque

from fastapi import APIRouter, HTTPException, Request

from app.schemas.translate import TranslateRequest, TranslateResponse
from app.services.translate import TranslateError, translate_texts

logger = logging.getLogger("velora.translate")

router = APIRouter()

_WINDOW_SECONDS = 60.0
_MAX_REQUESTS = 60
_hits: dict[str, deque] = defaultdict(deque)


def _is_rate_limited(client_key: str) -> bool:
    now = time.monotonic()
    hits = _hits[client_key]
    while hits and now - hits[0] > _WINDOW_SECONDS:
        hits.popleft()
    if len(hits) >= _MAX_REQUESTS:
        return True
    hits.append(now)
    return False


@router.post("/translate", response_model=TranslateResponse)
def translate(req: TranslateRequest, request: Request) -> TranslateResponse:
    texts = [text.strip() for text in req.texts if isinstance(text, str) and text.strip()]
    if not texts:
        raise HTTPException(status_code=422, detail="There is no text to translate.")

    client_key = request.client.host if request.client else "unknown"
    if _is_rate_limited(client_key):
        raise HTTPException(
            status_code=429,
            detail="Too many translation requests. Please try again in a moment.",
        )

    try:
        translations = translate_texts(texts, req.target)
    except TranslateError as exc:
        logger.warning("translate failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=exc.status_code, detail=exc.public_message) from exc
    except Exception:
        logger.exception("translate failed unexpectedly")
        raise HTTPException(
            status_code=503,
            detail="Translation is temporarily unavailable.",
        ) from None

    return TranslateResponse(translations=translations)
