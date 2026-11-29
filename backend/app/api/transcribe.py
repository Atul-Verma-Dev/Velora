"""Speech-to-text endpoint used by voice search and the support chat.

The browser records a short clip, uploads it here, and receives plain text. The
clip is held in memory for the single provider call and is not persisted.
"""

import logging
from collections import defaultdict, deque

from fastapi import APIRouter, File, HTTPException, Request, UploadFile

from app.schemas.transcribe import TranscriptionResponse
from app.services.transcribe import (
    ALLOWED_AUDIO_TYPES,
    MAX_AUDIO_BYTES,
    TranscriptionError,
    transcribe_audio,
)

logger = logging.getLogger("velora.transcribe")

router = APIRouter()

# A shopper cannot speak faster than this, and it keeps one client from spending
# the whole account's transcription budget.
_WINDOW_SECONDS = 60.0
_MAX_REQUESTS = 20
_hits: dict[str, deque] = defaultdict(deque)

# Anything smaller than this is a click, not speech.
_MIN_AUDIO_BYTES = 512


def _is_rate_limited(client_key: str) -> bool:
    import time

    now = time.monotonic()
    hits = _hits[client_key]
    while hits and now - hits[0] > _WINDOW_SECONDS:
        hits.popleft()
    if len(hits) >= _MAX_REQUESTS:
        return True
    hits.append(now)
    return False


@router.post("", response_model=TranscriptionResponse)
async def transcribe(request: Request, audio: UploadFile = File(...)) -> TranscriptionResponse:
    client_key = request.client.host if request.client else "unknown"
    if _is_rate_limited(client_key):
        raise HTTPException(
            status_code=429,
            detail="Too many voice requests. Please try again in a moment.",
        )

    content_type = (audio.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(status_code=422, detail="That audio format is not supported.")

    data = await audio.read()
    if len(data) < _MIN_AUDIO_BYTES:
        raise HTTPException(status_code=422, detail="Nothing was recorded. Try again.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="That recording is too long.")

    try:
        text = transcribe_audio(data, audio.filename or "speech.webm", content_type)
    except TranscriptionError as exc:
        logger.warning("transcribe failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=exc.status_code, detail=exc.public_message) from exc
    except Exception:
        logger.exception("transcribe failed unexpectedly")
        raise HTTPException(
            status_code=503,
            detail="Speech recognition is temporarily unavailable.",
        ) from None

    if not text:
        raise HTTPException(status_code=422, detail="I didn't catch that. Try again.")
    return TranscriptionResponse(text=text)
