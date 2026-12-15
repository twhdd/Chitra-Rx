"""Gemini wrapper behaviour with the SDK call replaced. No network."""
import pytest

from app import extract as ex

DRUG = {"name": "X", "strength": None, "form": None, "sig_text": None, "slots": None, "food": None,
        "days": None, "as_needed": False, "flags": [], "notes": "",
        "confidence": {"name": None, "slots": None, "food": None, "days": None}}


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setenv("GEMINI_MODEL", "m")


def test_nulls_stay_null(monkeypatch):
    monkeypatch.setattr(ex, "_client_result", lambda *a: ex.GeminiResult(drugs=[ex.GeminiDrug(**DRUG)]))
    raw = ex.extract(b"x", "image/png")[0]
    assert raw["slots"] is None and raw["food"] is None and raw["days"] is None


def test_malformed_output_is_retried_once_then_fails_without_provider_text(monkeypatch):
    calls = []

    def bad(*args):
        calls.append(1)
        raise ValueError("secret provider detail")
    monkeypatch.setattr(ex, "_client_result", bad)
    with pytest.raises(ex.ExtractionError) as error:
        ex.extract(b"x", "image/png")
    assert len(calls) == 2 and "secret" not in str(error.value)


def test_one_bad_answer_then_a_good_one_succeeds(monkeypatch):
    answers = [ValueError("bad"), ex.GeminiResult(drugs=[])]

    def flaky(*args):
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer
    monkeypatch.setattr(ex, "_client_result", flaky)
    assert ex.extract(b"x", "image/png") == []


def test_not_configured_and_bad_type_are_extraction_errors(monkeypatch):
    with pytest.raises(ex.ExtractionError):
        ex.extract(b"x", "application/pdf")
    monkeypatch.delenv("GEMINI_API_KEY")
    with pytest.raises(ex.ExtractionError):
        ex.extract(b"x", "image/png")
