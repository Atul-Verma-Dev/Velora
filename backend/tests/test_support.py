"""Velora UI support chat tests.

No Groq account and no database are required: the provider is stubbed and the
app is exercised without its lifespan (so no connection pool is opened).
"""

import pytest
from fastapi.testclient import TestClient

from app.api import support as support_api
from app.core.config import get_settings
from app.main import app
from app.services import support as support_service

CHAT = "/api/v1/support/chat"
MODEL = "openai/gpt-oss-20b"


@pytest.fixture(autouse=True)
def reset_state():
    support_api._hits.clear()
    yield
    support_api._hits.clear()
    get_settings.cache_clear()


def post(message: str, monkeypatch, key: str | None = "test-key"):
    if key is not None:
        monkeypatch.setenv("GROQ_API_KEY", key)
    get_settings.cache_clear()
    return TestClient(app).post(CHAT, json={"message": message})


def post_with_lang(message: str, lang: str, monkeypatch, key: str | None = "test-key"):
    if key is not None:
        monkeypatch.setenv("GROQ_API_KEY", key)
    get_settings.cache_clear()
    return TestClient(app).post(CHAT, json={"message": message, "lang": lang})


def test_missing_groq_key_reports_service_unavailable(monkeypatch):
    res = post("How do I find my size?", monkeypatch, key="")
    assert res.status_code == 503
    assert res.json()["detail"] == "The Velora support assistant is temporarily unavailable."


def test_empty_message_is_rejected(monkeypatch):
    assert post("", monkeypatch).status_code == 422


def test_whitespace_only_message_is_rejected(monkeypatch):
    assert post("    ", monkeypatch).status_code == 422


def test_chat_returns_reply_and_model(monkeypatch):
    # The service is stubbed, but the HTTP contract is the real one.
    monkeypatch.setattr(
        support_api,
        "ask_support",
        lambda message, lang="en": ("Open the product page and use its size guide.", MODEL),
    )
    res = post("How do I find my size?", monkeypatch)

    assert res.status_code == 200
    assert res.json() == {"reply": "Open the product page and use its size guide.", "model": MODEL}


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (support_service.SupportNotConfigured("no key"), 503),
        (support_service.SupportModelUnavailable("model unavailable"), 503),
        (support_service.SupportTimeout("slow"), 504),
        (support_service.SupportRateLimited("busy"), 429),
        (support_service.SupportProviderError("provider broke"), 502),
    ],
)
def test_provider_failures_map_to_http_status(monkeypatch, error, expected):
    def boom(message, lang="en"):
        raise error

    monkeypatch.setattr(support_api, "ask_support", boom)
    res = post("Where is my order?", monkeypatch)

    assert res.status_code == expected
    detail = res.json()["detail"]
    # No stack traces or credentials may leak through the API.
    assert "Traceback" not in detail
    assert "test-key" not in detail


def test_repeated_messages_are_rate_limited(monkeypatch):
    monkeypatch.setattr(support_api, "ask_support", lambda message, lang="en": ("ok", MODEL))
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    get_settings.cache_clear()

    client = TestClient(app)
    statuses = [
        client.post(CHAT, json={"message": "hello"}).status_code
        for _ in range(support_api._MAX_REQUESTS + 2)
    ]

    assert set(statuses[: support_api._MAX_REQUESTS]) == {200}
    assert all(s == 429 for s in statuses[support_api._MAX_REQUESTS :])


def test_system_prompt_is_scoped_to_ui_support():
    prompt = support_service.SUPPORT_SYSTEM_PROMPT
    assert "You are Velora's UI support helper." in prompt
    assert "must NOT act as a personal stylist" in prompt
    assert "Never claim to have performed an action on behalf of the shopper." in prompt


def test_system_prompt_states_the_real_features():
    # The assistant must not deny features this site actually ships.
    prompt = support_service.SUPPORT_SYSTEM_PROMPT
    assert "Image search is supported" in prompt
    assert "language dropdown" in prompt
    assert "VELORA10" in prompt
    assert "Fit (/fit)" in prompt
    assert "**double asterisks**" in prompt


def test_system_prompt_uses_the_real_labels_and_routes():
    # The assistant used to invent "Order History" and a pincode box in the bag.
    prompt = support_service.SUPPORT_SYSTEM_PROMPT
    assert 'Orders & returns (/account/orders' in prompt
    assert 'Size guide' in prompt and '/size-guide' in prompt
    assert "There is no pincode field here" in prompt
    assert "No real payments" in prompt
    assert "No customer-care phone number" in prompt
    assert "Never claim that a brand, product, size or colour is or is not available" in prompt


def test_language_instruction_forces_hindi():
    assert "Hindi" in support_service.LANGUAGE_INSTRUCTIONS["hi"]
    assert "Devanagari" in support_service.LANGUAGE_INSTRUCTIONS["hi"]
    assert support_service.normalise_language("hi") == "hi"
    assert support_service.normalise_language("hi-IN") == "hi"
    assert support_service.normalise_language("en") == "en"
    assert support_service.normalise_language(None) == "en"


def test_language_is_forwarded_to_the_service(monkeypatch):
    seen = {}

    def capture(message, lang="en"):
        seen["lang"] = lang
        return "ठीक है", MODEL

    monkeypatch.setattr(support_api, "ask_support", capture)
    res = post_with_lang("मैं इमेज से कैसे खोजूँ?", "hi", monkeypatch)

    assert res.status_code == 200
    assert seen["lang"] == "hi"


def test_default_model_is_gpt_oss_20b():
    # Phase 3 requires this exact model; do not silently substitute.
    assert support_service.DEFAULT_GROQ_MODEL == MODEL
