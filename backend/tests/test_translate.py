"""Dynamic translation tests.

The Groq call is stubbed, so no account and no network are needed. The cache is
real, because that is what keeps repeated page views free.
"""

import pytest
from fastapi.testclient import TestClient

from app.api import translate as translate_api
from app.main import app
from app.services import translate as translate_service

URL = "/api/v1/i18n/translate"


@pytest.fixture(autouse=True)
def reset_state():
    translate_service.clear_cache()
    translate_api._hits.clear()
    yield
    translate_service.clear_cache()
    translate_api._hits.clear()


def stub_provider(monkeypatch, prefix="हिं"):
    calls = []

    def fake(texts, target):
        calls.append(list(texts))
        return [f"{prefix}:{text}" for text in texts]

    monkeypatch.setattr(translate_service, "_provider_translate", fake)
    return calls


def test_english_target_never_calls_the_provider(monkeypatch):
    calls = stub_provider(monkeypatch)
    out = translate_service.translate_texts(["Silk kurta", "Zari dupatta"], "en")
    assert out == {"Silk kurta": "Silk kurta", "Zari dupatta": "Zari dupatta"}
    assert calls == []


def test_translates_and_deduplicates(monkeypatch):
    calls = stub_provider(monkeypatch)
    out = translate_service.translate_texts(["Silk kurta", "  Silk kurta  ", "", "  "], "hi")
    assert out == {"Silk kurta": "हिं:Silk kurta"}
    assert calls == [["Silk kurta"]]


def test_cached_strings_do_not_reach_the_provider_twice(monkeypatch):
    calls = stub_provider(monkeypatch)
    translate_service.translate_texts(["Genda Phool Lehenga"], "hi")
    out = translate_service.translate_texts(["Genda Phool Lehenga"], "hi")

    assert out == {"Genda Phool Lehenga": "हिं:Genda Phool Lehenga"}
    assert len(calls) == 1


def test_large_requests_are_batched(monkeypatch):
    calls = stub_provider(monkeypatch)
    texts = [f"Product title {i}" for i in range(50)]
    out = translate_service.translate_texts(texts, "hi")

    assert len(out) == 50
    assert all(len(call) <= translate_service.MAX_BATCH for call in calls)
    assert sum(len(call) for call in calls) == 50


def test_over_long_strings_are_left_alone(monkeypatch):
    calls = stub_provider(monkeypatch)
    out = translate_service.translate_texts(["x" * 900], "hi")
    assert out == {}
    assert calls == []


def test_provider_failure_is_reported_not_swallowed(monkeypatch):
    def boom(texts, target):
        raise translate_service.TranslateProviderError("nope")

    monkeypatch.setattr(translate_service, "_provider_translate", boom)
    with pytest.raises(translate_service.TranslateProviderError):
        translate_service.translate_texts(["Silk kurta"], "hi")


def test_parse_accepts_code_fenced_json():
    raw = '```json\n{"translations": [{"i": 0, "text": "रेशम कुर्ता"}]}\n```'
    assert translate_service._parse_translations(raw, 1) == ["रेशम कुर्ता"]


def test_parse_rejects_incomplete_sets():
    raw = '{"translations": [{"i": 0, "text": "रेशम कुर्ता"}]}'
    with pytest.raises(ValueError):
        translate_service._parse_translations(raw, 2)


def test_endpoint_returns_the_mapping(monkeypatch):
    monkeypatch.setattr(
        translate_api,
        "translate_texts",
        lambda texts, target: {text: f"हिं:{text}" for text in texts},
    )
    res = TestClient(app).post(URL, json={"texts": ["Silk kurta"], "target": "hi"})

    assert res.status_code == 200
    assert res.json() == {"translations": {"Silk kurta": "हिं:Silk kurta"}}


def test_endpoint_rejects_blank_input():
    res = TestClient(app).post(URL, json={"texts": ["   "], "target": "hi"})
    assert res.status_code == 422


def test_endpoint_rejects_too_many_strings():
    res = TestClient(app).post(URL, json={"texts": ["a"] * 41, "target": "hi"})
    assert res.status_code == 422


def test_endpoint_maps_provider_failure_to_503(monkeypatch):
    def boom(texts, target):
        raise translate_service.TranslateProviderError("down")

    monkeypatch.setattr(translate_api, "translate_texts", boom)
    res = TestClient(app).post(URL, json={"texts": ["Silk kurta"]})

    assert res.status_code == 503
    assert "Traceback" not in res.json()["detail"]
