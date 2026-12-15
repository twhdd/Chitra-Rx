import hashlib
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main, store
from app.extract import (
    GeminiConfidence,
    GeminiDrug,
    GeminiResult,
    GeminiSlots,
    _client_result,
    _to_drug,
)
from app.models import Drug


client = TestClient(main.app)
FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


@pytest.fixture(autouse=True)
def isolated_data_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "DATA_DIR", tmp_path / "data")
    monkeypatch.setattr(main, "AUDIO_DIR", tmp_path / "audio")
    main.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    yield


def plan_payload():
    fixture = json.loads((FIXTURES / "prescription.json").read_text(encoding="utf-8"))
    return {"drugs": fixture["drugs"]}


def test_valid_plan_returns_unique_markers():
    payload = plan_payload()
    payload["language"] = "ta"
    payload["drugs"] = payload["drugs"][:2]
    response = client.post("/plan", json=payload)

    assert response.status_code == 200
    drugs = response.json()["drugs"]
    assert [(drug["marker_colour"], drug["marker_shape"]) for drug in drugs] == [
        ("blue", "circle"),
        ("orange", "square"),
    ]


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda payload: payload.update(drugs=payload["drugs"] * 2), "at most 5"),
        (
            lambda payload: payload["drugs"][0].update(flags=["qid"]),
            "not supported",
        ),
        (
            lambda payload: payload["drugs"][0].update(days=None),
            "duration",
        ),
    ],
)
def test_invalid_plan_returns_422(mutate, message):
    payload = plan_payload()
    payload["language"] = "ta"
    mutate(payload)

    response = client.post("/plan", json=payload)

    assert response.status_code == 422
    assert message in response.text


def test_voice_failure_does_not_lose_plan(monkeypatch):
    payload = plan_payload()
    payload["language"] = "ta"
    payload["drugs"] = payload["drugs"][:1]

    def fail_voice(drug, language):
        raise RuntimeError("voice provider unavailable")

    monkeypatch.setattr(main, "_voice_clips", fail_voice)

    response = client.post("/plan", json=payload)

    assert response.status_code == 200
    assert response.json()["drugs"][0]["audio"] == {
        "morning": None,
        "noon": None,
        "night": None,
    }


def test_plan_can_be_retrieved():
    payload = plan_payload()
    payload["language"] = "en"
    payload["drugs"] = payload["drugs"][:1]
    created = client.post("/plan", json=payload).json()

    response = client.get(f"/plan/{created['plan_id']}")

    assert response.status_code == 200
    assert response.json() == created


def test_demo_mode_uses_exact_image_hash_and_returns_saved_response(monkeypatch, tmp_path):
    image = b"synthetic test image"
    digest = hashlib.sha256(image).hexdigest()
    registry = tmp_path / "demo_responses.json"
    registry.write_text(
        json.dumps({digest: json.loads((FIXTURES / "prescription.json").read_text())}),
        encoding="utf-8",
    )
    monkeypatch.setattr(main, "FIXTURE_DIR", tmp_path)
    monkeypatch.setenv("DEMO_MODE", "1")

    response = client.post(
        "/extract",
        files={"image": ("prescription.jpg", image, "image/jpeg")},
    )

    assert response.status_code == 200
    assert len(response.json()["drugs"]) == 3
    assert "drugs[1].slots" in response.json()["needs_review"]


def test_normalisation_replaces_schedule_and_deduplicates_review_paths(monkeypatch):
    fixture = json.loads((FIXTURES / "prescription.json").read_text(encoding="utf-8"))
    drug = Drug.model_validate(fixture["drugs"][0])
    normalised_slots = {"morning": 0, "noon": 1, "night": 0}
    monkeypatch.setattr(
        main,
        "_normalise",
        lambda value: (
            {
                "slots": normalised_slots,
                "food": "after",
                "days": 30,
                "as_needed": False,
                "flags": [],
            },
            ["slots", "food", "slots"],
        ),
    )
    monkeypatch.setattr(main, "_model_prediction", lambda sig_text: None)

    extraction = main._review_extraction([drug])

    assert extraction.drugs[0].slots.model_dump() == normalised_slots
    assert extraction.drugs[0].food == "after"
    assert extraction.needs_review == ["drugs[0].slots", "drugs[0].food"]


def test_model_disagreement_adds_review_path(monkeypatch):
    fixture = json.loads((FIXTURES / "prescription.json").read_text(encoding="utf-8"))
    drug = Drug.model_validate(fixture["drugs"][0])
    monkeypatch.setattr(
        main,
        "_normalise",
        lambda value: (value, []),
    )
    monkeypatch.setattr(
        main,
        "_model_prediction",
        lambda sig_text: {
            "slots": {"morning": 0, "noon": 1, "night": 0},
            "food": "before",
            "days": 30,
        },
    )

    extraction = main._review_extraction([drug])

    assert extraction.needs_review == ["drugs[0].slots"]


def test_unknown_demo_image_does_not_return_another_response(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")

    response = client.post(
        "/extract",
        files={"image": ("unknown.jpg", b"unregistered", "image/jpeg")},
    )

    assert response.status_code == 404


def test_extract_openapi_declares_multipart_image_upload():
    operation = client.get("/openapi.json").json()["paths"]["/extract"]["post"]

    upload_schema = operation["requestBody"]["content"]["multipart/form-data"]["schema"]
    assert upload_schema["required"] == ["image"]
    assert upload_schema["properties"]["image"] == {
        "type": "string",
        "format": "binary",
    }


def test_gemini_response_schema_omits_unsupported_additional_properties():
    schema = GeminiResult.model_json_schema()

    def contains_additional_properties(value):
        if isinstance(value, dict):
            return "additionalProperties" in value or any(
                contains_additional_properties(child) for child in value.values()
            )
        if isinstance(value, list):
            return any(contains_additional_properties(child) for child in value)
        return False

    assert not contains_additional_properties(schema)


def test_unreadable_gemini_fields_become_reviewable_values():
    result = GeminiDrug(
        name=None,
        strength=None,
        form=None,
        sig_text=None,
        slots=GeminiSlots(morning=None, noon=None, night=None),
        food=None,
        days=None,
        as_needed=False,
        flags=[],
        notes="",
        confidence=GeminiConfidence(name=None, slots=None, food=None, days=None),
    )

    drug = _to_drug(result)

    assert drug.slots.model_dump() == {"morning": 0, "noon": 0, "night": 0}
    assert drug.food == "any"
    assert drug.confidence.model_dump() == {
        "name": 0,
        "slots": 0,
        "food": 0,
        "days": 0,
    }


def test_gemini_client_uses_json_text_when_sdk_parsing_is_empty(monkeypatch):
    class FakeModels:
        def generate_content(self, **kwargs):
            return type("Response", (), {"parsed": None, "text": '{"drugs": []}'})()

    class FakeClient:
        models = FakeModels()

    monkeypatch.setattr("app.extract.genai.Client", lambda **kwargs: FakeClient())
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "test-model")

    result = _client_result(b"synthetic-image", "image/jpeg", GeminiResult)

    assert result.drugs == []


def test_uploaded_photo_is_not_written_to_disk(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")

    response = client.post(
        "/extract",
        files={"image": ("unknown.jpg", b"not-saved", "image/jpeg")},
    )

    assert response.status_code == 404
    assert list(store.DATA_DIR.glob("*")) == []
