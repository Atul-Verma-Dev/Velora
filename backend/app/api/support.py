"""UI support chat endpoint.

Isolated from product search, Complete the Look, pricing and orders: this
router only forwards a single message to the Groq-backed support service.
"""

import logging
import time
from collections import defaultdict, deque

from fastapi import APIRouter, HTTPException, Request

from app.schemas.support import SupportChatRequest, SupportChatResponse
from app.services.support import SupportError, ask_support

logger = logging.getLogger("velora.support")

router = APIRouter()

# This demo has no real authentication, so the endpoint is protected by a
# per-client sliding window rather than pretending to have user sessions.
_WINDOW_SECONDS = 60.0
_MAX_REQUESTS = 20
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


@router.post("/chat", response_model=SupportChatResponse)
def support_chat(req: SupportChatRequest, request: Request) -> SupportChatResponse:
    message = req.message.strip()
    if not message:
        raise HTTPException(status_code=422, detail="Please type a question for Velora support.")

    client_key = request.client.host if request.client else "unknown"
    if _is_rate_limited(client_key):
        raise HTTPException(status_code=429, detail="Too many messages. Please wait a moment and try again.")

    try:
        reply, model = ask_support(message, req.lang)
    except SupportError as exc:
        # Only the safe class-level message is returned; provider details stay in logs.
        logger.warning("support chat failed (%s): %s", type(exc).__name__, exc)
        raise HTTPException(status_code=exc.status_code, detail=exc.public_message) from exc
    except Exception:
        logger.exception("support chat failed unexpectedly")
        raise HTTPException(
            status_code=502,
            detail="The Velora support assistant is temporarily unavailable.",
        ) from None

    return SupportChatResponse(reply=reply, model=model)
