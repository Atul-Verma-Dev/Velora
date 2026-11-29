"""Speech-to-text endpoint tests.

The Groq call is stubbed, so no account and no network are needed. Validation,
rate limiting and the empty-recording path are real.
"""

import pytest
from fastapi.testclient import TestClient

from app.api import transcribe as transcribe_api
from app.main import app
from app.services import transcribe as transcribe_service

URL = "/api/v1/transcribe"
AUDIO = {"audio": ("speech.webm", b"\x1a\x45\xdf\xa3" + b"0" * 4096, "audio/webm")}


@pytest.fixture(autouse=True)
def reset_state():
    transcribe_api._hits.clear()
    yield
    transcribe_api._hits.clear()


@pytest.fixture
def client():
    return TestClient(app)


def stub_provider(monkeypatch, text="kaala kurta"):
    calls = []

    def fake(data, filename, content_type):
        calls.append((len(data), filename, content_type))
        return text

    monkeypatch.setattr(transcribe_service, "_provider_transcribe", fake)
    return calls


def test_recording_is_transcribed(client, monkeypatch):
    calls = stub_provider(monkeypatch)

    res = client.post(URL, files=AUDIO)

    assert res.status_code == 200
    assert res.json() == {"text": "kaala kurta"}
    assert calls and calls[0][1] == "speech.webm"


def test_silence_is_reported_as_nothing_heard(client, monkeypatch):
    stub_provider(monkeypatch, text="")

    res = client.post(URL, files=AUDIO)

    assert res.status_code == 422
    assert "catch" in res.json()["detail"].lower()


def test_an_empty_upload_is_rejected_before_the_provider(client, monkeypatch):
    calls = stub_provider(monkeypatch)

    res = client.post(URL, files={"audio": ("speech.webm", b"", "audio/webm")})

    assert res.status_code == 422
    assert calls == []


def test_unsupported_audio_type_is_rejected(client, monkeypatch):
    calls = stub_provider(monkeypatch)

    res = client.post(URL, files={"audio": ("notes.txt", b"x" * 4096, "text/plain")})

    assert res.status_code == 422
    assert calls == []


def test_provider_failure_is_a_503_not_a_500(client, monkeypatch):
    def boom(data, filename, content_type):
        raise transcribe_service.TranscriptionProviderError("nope")

    monkeypatch.setattr(transcribe_service, "_provider_transcribe", boom)

    res = client.post(URL, files=AUDIO)

    assert res.status_code == 503
    assert res.json()["detail"] == transcribe_service.TranscriptionError.public_message


def test_repeated_requests_are_rate_limited(client, monkeypatch):
    stub_provider(monkeypatch)

    statuses = [client.post(URL, files=AUDIO).status_code for _ in range(transcribe_api._MAX_REQUESTS + 1)]

    assert statuses[-1] == 429
    assert statuses[0] == 200
