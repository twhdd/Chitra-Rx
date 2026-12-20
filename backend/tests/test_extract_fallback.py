"""POST /extract falls back to the backup reader for pharmacist uploads when Gemini cannot read the photo."""
import pytest

from app import fallback, main, ocr
from app.extract import ExtractionError

from conftest import assert_matches
from test_contract_api import PNG, upload

FALLBACK_DRUG = {
    "name": "Dolo 650", "strength": None, "form": "tablet", "sig_text": "1-0-1 AC x 5d",
    "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "before", "days": 5,
    "as_needed": False, "flags": [], "notes": fallback.BACKUP_READER_NOTE,
    "confidence": {"name": 0.0, "slots": 0.0, "food": 0.0, "days": 0.0},
}
ALL_PATHS = [f"drugs[0].{field}" for field in ("name", "form", "slots", "food", "days")]


@pytest.fixture
def reader(monkeypatch):
    """Replaces Gemini and the backup reader, and records whether the backup reader ran."""
    class Stub:
        gemini_error = None
        gemini_drugs = []
        backup_error = None
        backup_calls = 0
    stub = Stub()

    def gemini(image, mime="image/jpeg"):
        if stub.gemini_error:
            raise ExtractionError(stub.gemini_error)
        return list(stub.gemini_drugs)

    def backup(image):
        stub.backup_calls += 1
        if stub.backup_error:
            raise stub.backup_error
        return [dict(FALLBACK_DRUG)], list(ALL_PATHS)

    monkeypatch.setattr(main, "extract", gemini)
    monkeypatch.setattr(main.fallback, "read_prescription", backup)
    return stub


def test_gemini_error_uses_the_fallback_for_a_pharmacist(client, reader):
    reader.gemini_error = "The reading service could not read the image."
    response = upload(client)
    body = response.json()
    assert response.status_code == 200
    assert_matches("ExtractionResponse", body)
    assert body["source"] == "pharmacist_upload"
    assert body["drugs"][0]["notes"].startswith(fallback.BACKUP_READER_NOTE)
    assert body["needs_review"] == ALL_PATHS


def test_gemini_empty_result_uses_the_fallback(client, reader):
    reader.gemini_drugs = []
    response = upload(client)
    assert response.status_code == 200 and reader.backup_calls == 1
    assert response.json()["drugs"][0]["name"] == "Dolo 650"


def test_gemini_success_does_not_call_the_fallback(client, reader, monkeypatch):
    monkeypatch.setattr(main, "review_extraction", lambda raw: (raw, []))
    reader.gemini_drugs = [dict(FALLBACK_DRUG, notes="")]
    assert upload(client).status_code == 200
    assert reader.backup_calls == 0


@pytest.mark.parametrize("failure", [fallback.NoMedicinesFound(), ocr.OcrError("The backup reader could not read the image.")])
def test_fallback_failure_is_a_502_with_extraction_id(client, reader, failure):
    reader.gemini_error = "down"
    reader.backup_error = failure
    response = upload(client)
    assert response.status_code == 502
    assert "extraction_id" in response.json()


def test_unexpected_fallback_error_is_still_a_502_with_extraction_id(client, reader):
    reader.gemini_error = "down"
    reader.backup_error = ValueError("Tab Dolo secret")
    response = upload(client)
    assert response.status_code == 502
    assert "extraction_id" in response.json() and "secret" not in response.text


def test_patient_upload_never_uses_the_fallback(client, reader):
    reader.gemini_error = "down"
    response = upload(client, mode="patient")
    assert response.status_code == 502
    assert "extraction_id" not in response.json() and reader.backup_calls == 0


def test_demo_mode_never_uses_the_fallback(client, reader, monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")
    reader.gemini_error = "down"
    upload(client)
    assert reader.backup_calls == 0
