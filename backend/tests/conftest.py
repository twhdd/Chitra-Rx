"""Shared fixtures: every test gets an empty data folder and no network."""
import json
from pathlib import Path

import jsonschema
import pytest
from fastapi.testclient import TestClient

from app import main, store, voice

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "fixtures"
SCHEMA = json.loads((ROOT / "schema.json").read_text(encoding="utf-8"))


def fixture(name):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def assert_matches(definition, body):
    """The body must satisfy the named definition in the frozen schema.json."""
    schema = {"$schema": SCHEMA["$schema"], "$defs": SCHEMA["$defs"], "$ref": f"#/$defs/{definition}"}
    jsonschema.Draft202012Validator(schema).validate(body)


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    for key in ("DEMO_MODE", "GEMINI_API_KEY", "GEMINI_MODEL", "ELEVENLABS_API_KEY", "KAGGLE_QWEN_URL",
                "KAGGLE_QWEN_ENABLED", "KAGGLE_QWEN_TIMEOUT", "KAGGLE_QWEN_MAX_RETRIES", "KAGGLE_QWEN_COOLDOWN"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(store, "DATA_DIR", tmp_path / "data")
    monkeypatch.setattr(voice, "AUDIO_DIR", tmp_path / "audio")
    monkeypatch.setattr(main, "FIXTURE_DIR", tmp_path / "fixtures")
    store.EXTRACTIONS.clear()
    monkeypatch.setenv("ELEVENLABS_MODEL", "test-model")
    for lang in ("TA", "HI", "EN"):
        monkeypatch.setenv(f"ELEVENLABS_VOICE_{lang}", "test-voice")


@pytest.fixture
def spoken(monkeypatch):
    """Replaces ElevenLabs. Records every (language, text) that would be spoken."""
    calls = []
    monkeypatch.setattr(voice, "_audio_bytes", lambda text, lang: calls.append((lang, text)) or b"MP3")
    return calls


@pytest.fixture
def client():
    return TestClient(main.app, raise_server_exceptions=False)
