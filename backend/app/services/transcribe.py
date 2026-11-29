"""Speech-to-text for voice search and the support chat.

The browser's built-in Web Speech API is not dependable: several Chromium
builds expose the constructor but have no reachable speech service, so
recognition starts and then silently returns nothing. The storefront therefore
records a short clip with MediaRecorder and has it transcribed here, using the
same server-side Groq account as the support assistant.

The audio is passed straight to the provider and is never stored, logged or
written to disk.
"""

import logging

import groq
from groq import Groq

from app.core.config import get_settings

logger = logging.getLogger("velora.transcribe")

MAX_AUDIO_BYTES = 8 * 1024 * 1024
ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/aac",
    "video/webm",
}

# Biasing the decoder with the storefront's own vocabulary keeps garment names
# and Hinglish spellings close to the catalogue instead of inventing lookalikes.
VOCABULARY_HINT = (
    "Velora fashion storefront. Kurta, kurti, saree, lehenga, anarkali, sharara, "
    "dupatta, chikankari, handloom, haldi, mehendi, sangeet, shaadi, festive. "
    "Kaala, safed, laal, neela, hara, peela, gulabi, rupees, hazaar."
)


class TranscriptionError(Exception):
    """A transcription failure; the caller shows a retry message."""

    status_code = 503
    public_message = "Speech recognition is temporarily unavailable."


class TranscriptionNotConfigured(TranscriptionError):
    pass


class TranscriptionProviderError(TranscriptionError):
    pass


def is_configured() -> bool:
    return bool(get_settings().groq_api_key.strip())


def _provider_transcribe(data: bytes, filename: str, content_type: str) -> str:
    """One Groq round trip. Split out so tests can stub it."""
    settings = get_settings()
    if not settings.groq_api_key.strip():
        raise TranscriptionNotConfigured("GROQ_API_KEY is not configured")

    model = (settings.groq_stt_model or "whisper-large-v3-turbo").strip() or "whisper-large-v3-turbo"
    client = Groq(api_key=settings.groq_api_key, timeout=settings.groq_stt_timeout)

    try:
        result = client.audio.transcriptions.create(
            file=(filename, data, content_type),
            model=model,
            response_format="json",
            temperature=0.0,
            prompt=VOCABULARY_HINT,
        )
    except (groq.APITimeoutError, groq.APIConnectionError) as exc:
        logger.warning("transcribe: Groq unreachable or slow")
        raise TranscriptionProviderError("Groq is unreachable") from exc
    except groq.APIStatusError as exc:
        logger.error("transcribe: Groq returned status %s", getattr(exc, "status_code", "unknown"))
        raise TranscriptionProviderError("Groq returned an error") from exc
    except Exception as exc:  # never leak a provider surprise to the shopper
        logger.exception("transcribe: unexpected Groq failure")
        raise TranscriptionProviderError("Unexpected provider failure") from exc

    return str(getattr(result, "text", "") or "").strip()


def transcribe_audio(data: bytes, filename: str = "speech.webm", content_type: str = "audio/webm") -> str:
    """Transcribe a recorded clip. Returns the text, possibly empty."""
    if not is_configured():
        raise TranscriptionNotConfigured("GROQ_API_KEY is not configured")
    return _provider_transcribe(data, filename or "speech.webm", content_type or "audio/webm")
