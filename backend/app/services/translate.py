"""Dynamic translation for catalogue text that sellers can change.

Product titles, descriptions and review text are written by sellers and
shoppers, so they cannot live in the static frontend dictionary. This service
translates them on demand through the same Groq account the support assistant
uses, and caches every result in-process: the shopper pays one model call per
unique string, not per page view.

Isolated on purpose — it has no database access and no knowledge of the
catalogue, so a translation can never alter a product record.
"""

import json
import logging
import re
import threading
from collections import OrderedDict

import groq
from groq import Groq

from app.core.config import get_settings

logger = logging.getLogger("velora.translate")

SUPPORTED_TARGETS = {"hi"}
MAX_BATCH = 24
MAX_TEXT_CHARS = 600
MAX_TEXTS = 40
_CACHE_LIMIT = 4000

_CACHE: "OrderedDict[tuple[str, str], str]" = OrderedDict()
_LOCK = threading.Lock()

TRANSLATE_SYSTEM_PROMPT = """You translate Velora storefront text into Hindi (Devanagari) for Indian shoppers.

Rules:
1. Translate the meaning naturally and concisely, in the register of an Indian fashion storefront.
2. Keep brand names, SKU codes, sizes (XS, S, M, L, XL), currency amounts (₹1,999), percentages, coupon codes and model numbers exactly as written.
2b. Write Indian garment terms in their common Devanagari spelling, never in Latin letters: kurta → कुर्ता, dupatta → दुपट्टा, lehenga → लहंगा, saree → साड़ी, chikankari → चिकनकारी.
3. Do not add, drop or merge entries. Return exactly one translation per input, in the same order.
4. If a string is already Hindi, return it unchanged.
5. Product titles and descriptions may be translated; nothing may be summarised.
6. Return ONLY JSON in this shape, with no prose and no code fences:
{"translations": [{"i": 0, "text": "..."}]}"""


class TranslateError(Exception):
    """A translation failure; the caller falls back to the original text."""

    status_code = 503
    public_message = "Translation is temporarily unavailable."


class TranslateNotConfigured(TranslateError):
    pass


class TranslateProviderError(TranslateError):
    pass


def is_configured() -> bool:
    return bool(get_settings().groq_api_key.strip())


def normalise_target(target: str | None) -> str:
    value = (target or "hi").strip().lower()
    if value == "en":
        return "en"
    return value if value in SUPPORTED_TARGETS else "hi"


def _cache_get(key: tuple[str, str]) -> str | None:
    with _LOCK:
        value = _CACHE.get(key)
        if value is not None:
            _CACHE.move_to_end(key)
        return value


def _cache_put(key: tuple[str, str], value: str) -> None:
    with _LOCK:
        _CACHE[key] = value
        _CACHE.move_to_end(key)
        while len(_CACHE) > _CACHE_LIMIT:
            _CACHE.popitem(last=False)


def clear_cache() -> None:
    with _LOCK:
        _CACHE.clear()


def _strip_code_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_translations(raw: str, expected: int) -> list[str]:
    data = json.loads(_strip_code_fences(raw))
    items = data.get("translations")
    if not isinstance(items, list):
        raise ValueError("provider did not return a translations array")

    out = [""] * expected
    for item in items:
        if not isinstance(item, dict):
            continue
        try:
            index = int(item["i"])
        except (KeyError, TypeError, ValueError):
            continue
        if 0 <= index < expected:
            out[index] = str(item.get("text") or "").strip()

    if any(not value for value in out):
        raise ValueError("provider returned an incomplete translation set")
    return out


def _provider_translate(texts: list[str], target: str) -> list[str]:
    """One Groq round trip. Split out so tests can stub it."""
    settings = get_settings()
    if not settings.groq_api_key.strip():
        raise TranslateNotConfigured("GROQ_API_KEY is not configured")

    model = (settings.groq_model or "openai/gpt-oss-20b").strip() or "openai/gpt-oss-20b"
    client = Groq(api_key=settings.groq_api_key, timeout=settings.groq_timeout)

    payload = json.dumps(
        [{"i": i, "text": text} for i, text in enumerate(texts)],
        ensure_ascii=False,
    )

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": TRANSLATE_SYSTEM_PROMPT},
                {"role": "user", "content": payload},
            ],
            temperature=0.2,
            max_tokens=2400,
        )
    except (groq.APITimeoutError, groq.APIConnectionError) as exc:
        logger.warning("translate: Groq unreachable or slow")
        raise TranslateProviderError("Groq is unreachable") from exc
    except groq.APIStatusError as exc:
        logger.error("translate: Groq returned status %s", getattr(exc, "status_code", "unknown"))
        raise TranslateProviderError("Groq returned an error") from exc
    except Exception as exc:  # never leak a provider surprise to the shopper
        logger.exception("translate: unexpected Groq failure")
        raise TranslateProviderError("Unexpected provider failure") from exc

    choices = getattr(completion, "choices", None) or []
    raw = (choices[0].message.content or "") if choices else ""
    try:
        return _parse_translations(raw, len(texts))
    except (ValueError, json.JSONDecodeError) as exc:
        logger.warning("translate: could not parse provider output (%s)", exc)
        raise TranslateProviderError("Translator returned an unusable answer") from exc


def translate_texts(texts: list[str], target: str = "hi") -> dict[str, str]:
    """Translate shopper-visible strings, reusing the in-process cache.

    Returns a mapping keyed by the original string. Anything the provider could
    not handle is simply absent, and the caller keeps showing the original.
    """
    target = normalise_target(target)
    if target == "en":
        return {text: text for text in texts if isinstance(text, str) and text.strip()}

    cleaned: list[str] = []
    for text in texts:
        if not isinstance(text, str):
            continue
        value = text.strip()
        if not value or len(value) > MAX_TEXT_CHARS:
            continue
        if value not in cleaned:
            cleaned.append(value)

    result: dict[str, str] = {}
    missing: list[str] = []
    for value in cleaned:
        cached = _cache_get((target, value))
        if cached is None:
            missing.append(value)
        else:
            result[value] = cached

    for start in range(0, len(missing), MAX_BATCH):
        chunk = missing[start : start + MAX_BATCH]
        try:
            translated = _provider_translate(chunk, target)
        except TranslateError:
            raise
        if len(translated) != len(chunk):
            raise TranslateProviderError("Translator returned the wrong number of strings")
        for source, value in zip(chunk, translated):
            _cache_put((target, source), value)
            result[source] = value

    return result
