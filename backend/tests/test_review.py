"""Gemini's reading plus the shorthand table, turned into the contract's extracted medicine."""
import pytest

from app.models import ExtractedDrug
from app.review import review_extraction

from conftest import fixture

CONF = {"name": 0.95, "slots": 0.95, "food": 0.95, "days": 0.95}


def raw(**kw):
    base = {"name": "Drug", "strength": None, "form": "tablet", "sig_text": "BD x 5 days",
            "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "any", "days": 5,
            "as_needed": False, "flags": [], "notes": "", "confidence": dict(CONF)}
    base.update(kw)
    return base


def one(**kw):
    drugs, review = review_extraction([raw(**kw)])
    return drugs[0], review


def test_clean_instruction_needs_no_review():
    drug, review = one(sig_text="1-0-1 AC x 1/12", food="before", days=30)
    assert drug["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert (drug["food"], drug["days"], review) == ("before", 30, [])


@pytest.mark.parametrize("gemini_slots", [{"morning": 1, "noon": 1, "night": 1}, None])
def test_qid_is_never_a_schedule(gemini_slots):
    drug, review = one(sig_text="QID x 5/7", slots=gemini_slots, days=5)
    assert drug["slots"] is None and drug["flags"] == ["qid"] and "drugs[0].slots" in review


def test_sos_is_as_needed_with_no_slots():
    drug, review = one(sig_text="1 tab SOS", slots={"morning": 1, "noon": 0, "night": 0}, days=None, as_needed=True)
    assert drug["slots"] is None and drug["as_needed"] is True and drug["flags"] == ["sos"]
    assert review == ["drugs[0].slots"]  # no days review for an as-needed medicine


def test_stat_has_no_slots_or_days():
    drug, review = one(sig_text="Stat", days=None)
    assert drug["slots"] is None and drug["days"] is None and drug["flags"] == ["stat"]
    assert "drugs[0].slots" in review and "drugs[0].days" in review


def test_half_dose_is_kept_and_reviewed():
    drug, review = one(sig_text="1/2 tab HS x 1/12", slots={"morning": 0, "noon": 0, "night": 0.5}, days=30)
    assert drug["slots"]["night"] == 0.5 and review == ["drugs[0].slots"]


def test_once_daily_is_reviewed():
    drug, review = one(sig_text="OD x 1/12", slots={"morning": 1, "noon": 0, "night": 0}, days=30)
    assert drug["slots"] == {"morning": 1, "noon": 0, "night": 0} and review == ["drugs[0].slots"]


@pytest.mark.parametrize("sig", ["BD TDS x 5 days", "5-0-0 x 3 days", "XYZ x 3 days", "1-0-0-1 x 3 days"])
def test_unknown_conflicting_or_large_is_null_not_zero(sig):
    drug, review = one(sig_text=sig, days=3)
    assert drug["slots"] is None and "drugs[0].slots" in review


def test_missing_sig_text_is_null_everywhere():
    drug, review = one(sig_text=None, slots=None, food=None, days=None)
    assert (drug["slots"], drug["food"], drug["days"]) == (None, None, None)
    assert review == ["drugs[0].slots", "drugs[0].food", "drugs[0].days"]


def test_gemini_cannot_override_the_table():
    drug, review = one(sig_text="1-0-1 AC x 5 days", slots={"morning": 1, "noon": 1, "night": 1}, food="after", days=9)
    assert drug["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert (drug["food"], drug["days"]) == ("before", 5)
    assert {"drugs[0].slots", "drugs[0].food", "drugs[0].days"} <= set(review)


def test_gemini_qid_flag_alone_blocks_the_schedule():
    drug, _ = one(sig_text="BD x 5 days", flags=["qid"])
    assert drug["slots"] is None and "qid" in drug["flags"]


def test_duration_fraction_collision_is_not_a_dose():
    drug, review = one(sig_text="1-0-1 x 1/2", days=None)
    assert drug["days"] is None and drug["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert review == ["drugs[0].days"]


def test_low_confidence_and_null_fields_are_reviewed():
    drug, review = one(name=None, form="powder", confidence={**CONF, "food": 0.5})
    assert drug["name"] is None and drug["form"] is None
    assert set(review) == {"drugs[0].name", "drugs[0].form", "drugs[0].food"}


def test_review_paths_are_unique_and_indexed_by_position():
    drugs, review = review_extraction([raw(), raw(sig_text="OD x 5 days", slots={"morning": 1, "noon": 0, "night": 0}), raw(sig_text="QID")])
    assert len(review) == len(set(review))
    assert "drugs[1].slots" in review and "drugs[2].slots" in review and "drugs[0].slots" not in review


def test_model_disagreement_adds_a_path_and_missing_model_adds_none(monkeypatch):
    from app import review as module
    monkeypatch.setattr(module, "_model_prediction", lambda sig: {"days": 7})
    assert one()[1] == ["drugs[0].days"]
    monkeypatch.setattr(module, "_model_prediction", lambda sig: None)
    assert one()[1] == []


def test_every_result_is_a_valid_extracted_drug():
    for sig in ("BD x 5 days", "QID", "SOS", "Stat", "", "OD", "1/2 tab BD x 3d", "1-1-1 x ?"):
        drugs, _ = review_extraction([raw(sig_text=sig)])
        ExtractedDrug.model_validate(drugs[0])


@pytest.mark.parametrize("name", ["prescription.json", "prescription_patient.json"])
def test_frozen_fixtures_are_reproduced_exactly_from_their_own_readings(name):
    frozen = fixture(name)
    drugs, review = review_extraction([dict(d) for d in frozen["drugs"]])
    assert drugs == frozen["drugs"]
    assert review == frozen["needs_review"]


@pytest.mark.parametrize("sig", ["1-1-1 x ?", "1-1-1 x ??", "1-1-1 x -", "1-1-1 X?"])
def test_unreadable_duration_keeps_the_readable_schedule(sig):
    """Amoxicillin in the frozen fixture: only days is unresolved, the 1-1-1 pattern was read."""
    drug, review = one(sig_text=sig, slots={"morning": 1, "noon": 1, "night": 1}, food=None, days=None,
                       confidence={**CONF, "food": 0.2, "days": 0.3})
    assert drug["slots"] == {"morning": 1, "noon": 1, "night": 1}
    assert (drug["food"], drug["days"]) == (None, None)
    assert review == ["drugs[0].food", "drugs[0].days"]
    assert drug["sig_text"] == sig


@pytest.mark.parametrize("sig", ["1-0-1 x bd", "BD x 2", "1-0-1 x 5 weeks", "XYZ x ?", "1-0-1 ? x 5 days"])
def test_only_a_punctuation_only_duration_is_forgiven(sig):
    """Anything else unrecognised still nulls the whole schedule."""
    drug, review = one(sig_text=sig, days=None)
    assert drug["slots"] is None and "drugs[0].slots" in review


def test_food_unreadable_to_gemini_is_null_but_written_any_is_any():
    unreadable, review = one(sig_text="BD x 5 days", food=None)
    assert unreadable["food"] is None and "drugs[0].food" in review
    written_any, review = one(sig_text="BD x 5 days", food="any")
    assert written_any["food"] == "any" and review == []
