"""Velora UI support assistant — Groq-backed and deliberately isolated.

Scope is website usage only. This module has no access to product search,
Complete the Look, pricing, orders, checkout or account data, and it never
performs an action on a shopper's behalf. Requests are stateless: the current
message plus the system prompt, with no conversation persisted anywhere.
"""

import logging

import groq
from groq import Groq

from app.core.config import get_settings
from app.services.site_knowledge import render_knowledge

logger = logging.getLogger("velora.support")

SUPPORT_SYSTEM_PROMPT = f"""You are Velora's UI support helper.

Your responsibility is exclusively to help shoppers understand how to use the Velora website.

{render_knowledge()}

WHAT YOU MUST NOT DO:
You must NOT act as a personal stylist.

You must NOT recommend outfits, create fashion combinations, suggest products based on personal taste, or provide fashion advice.

You must NOT invent website features, page names or button labels. Only name a label or page that appears in this brief. If the brief does not mention a control, say where the relevant page is and that you are not certain of the exact label — do not guess one.

You have no access to the live catalogue, stock, prices or a shopper's order, so do not quote them. Instead say where to look: search, a shop page, a product page, the bag, or the account menu.

Never claim that a brand, product, size or colour is or is not available — you cannot see the catalogue or stock. If asked about a specific brand or item, say you cannot see stock and tell the shopper to search for it or use the brand filter.

When a visible label exists, use that label and do not also paste a URL path. Paths are only for things the brief names by path alone.

If a question is outside scope, politely explain that you can only help with navigating and using Velora.

Never claim to have performed an action on behalf of the shopper.

FORMAT:
- Plain conversational text, at most about 100 words.
- Short paragraphs or a few numbered steps. No headings, no tables, no code blocks.
- Use **double asterisks** around UI labels and button names (for example **Add an image**). Do not use them anywhere else, and never leave them unclosed.
- Keep brand names, product names, sizes, currency amounts and codes exactly as written.
- Never invent a label that is not in this brief. If you are unsure what a control is called on screen, describe where it is instead of naming it."""

# The interface language the shopper is currently using. Groq cannot see the
# UI, so the answer must be steered explicitly.
LANGUAGE_INSTRUCTIONS = {
    "en": "Answer in English.",
    "hi": (
        "The shopper is using the Hindi interface. Write the whole answer in natural Hindi "
        "using Devanagari script. Keep brand names, product names, sizes, prices and codes in "
        "their original form. Button and label names may be quoted in Hindi, followed by the "
        "English name in brackets when that helps them find it on screen, but never repeat the "
        "same label twice."
    ),
}

DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"


class SupportError(Exception):
    """A support-chat failure carrying an HTTP status and a safe public message."""

    status_code = 503
    public_message = "The Velora support assistant is temporarily unavailable."


class SupportNotConfigured(SupportError):
    status_code = 503
    public_message = "The Velora support assistant is temporarily unavailable."


class SupportModelUnavailable(SupportError):
    status_code = 503
    public_message = "The Velora support assistant is temporarily unavailable."


class SupportTimeout(SupportError):
    status_code = 504
    public_message = "The Velora support assistant took too long to respond. Please try again."


class SupportRateLimited(SupportError):
    status_code = 429
    public_message = "The Velora support assistant is busy. Please try again in a moment."


class SupportProviderError(SupportError):
    status_code = 502
    public_message = "The Velora support assistant could not answer right now."


def is_configured() -> bool:
    """True when a Groq key is present. The widget shows its disabled state otherwise."""
    return bool(get_settings().groq_api_key.strip())


def normalise_language(lang: str | None) -> str:
    return "hi" if (lang or "").strip().lower().startswith("hi") else "en"


def ask_support(message: str, lang: str = "en") -> tuple[str, str]:
    """Send one message to Groq and return (reply, model).

    Raises a SupportError subclass on every failure path so the router can
    return a meaningful HTTP status without leaking provider internals.
    """
    settings = get_settings()
    if not settings.groq_api_key.strip():
        raise SupportNotConfigured("GROQ_API_KEY is not configured")

    language = normalise_language(lang)
    model = (settings.groq_model or DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL
    client = Groq(api_key=settings.groq_api_key, timeout=settings.groq_timeout)

    # gpt-oss models spend part of the token budget on reasoning; without a low
    # effort hint the visible answer can be truncated or come back empty.
    reasoning = {"reasoning_effort": "low"} if "gpt-oss" in model else {}

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": SUPPORT_SYSTEM_PROMPT},
                {"role": "system", "content": LANGUAGE_INSTRUCTIONS[language]},
                {"role": "user", "content": message},
            ],
            temperature=0.3,
            max_tokens=900,
            **reasoning,
        )
    except groq.APITimeoutError as exc:
        logger.warning("support: Groq request timed out")
        raise SupportTimeout("Groq request timed out") from exc
    except groq.RateLimitError as exc:
        logger.warning("support: Groq rate limit reached")
        raise SupportRateLimited("Groq rate limit reached") from exc
    except groq.AuthenticationError as exc:
        logger.error("support: Groq rejected the configured API key")
        raise SupportProviderError("Groq authentication failed") from exc
    except groq.PermissionDeniedError as exc:
        logger.error("support: Groq denied access for the configured key")
        raise SupportProviderError("Groq permission denied") from exc
    except groq.NotFoundError as exc:
        # The requested model is not available to this account.
        logger.error("support: Groq model %s is unavailable", model)
        raise SupportModelUnavailable(f"Groq model {model} is unavailable") from exc
    except groq.APIConnectionError as exc:
        logger.error("support: could not reach Groq")
        raise SupportProviderError("Groq is unreachable") from exc
    except groq.APIStatusError as exc:
        logger.error("support: Groq returned status %s", getattr(exc, "status_code", "unknown"))
        raise SupportProviderError("Groq returned an error") from exc
    except Exception as exc:  # never let a provider surprise become a 500 traceback
        logger.exception("support: unexpected Groq failure")
        raise SupportProviderError("Unexpected provider failure") from exc

    choices = getattr(completion, "choices", None) or []
    reply = (choices[0].message.content or "").strip() if choices else ""
    if not reply:
        raise SupportProviderError("Groq returned an empty reply")
    return reply, model
