import re

import pytest

from app import voice

LANGS = ["en", "ta", "hi"]
STICKER = {"en": "sticker", "ta": "ஸ்டிக்கர்", "hi": "स्टिकर"}
FORBIDDEN = {"en": ["take"], "ta": ["எடு"], "hi": ["लें", "लीजिए"]}

DRUG = {"name": "Metformin", "form": "tablet", "slots": {"morning": 1, "noon": 0, "night": 1},
        "food": "before", "days": 30, "as_needed": False, "flags": []}


def extraction(drug=None, review=()):
    return {"drugs": [drug or DRUG], "needs_review": list(review)}


@pytest.fixture
def fake_audio(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(voice, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(voice, "_audio_bytes", lambda text, lang: calls.append((text, lang)) or b"mp3")
    monkeypatch.setenv("ELEVENLABS_MODEL", "m")
    for lang in LANGS:
        monkeypatch.setenv(f"ELEVENLABS_VOICE_{lang.upper()}", "v")
    return calls


@pytest.mark.parametrize("lang", LANGS)
def test_readback_starts_with_opening(lang):
    assert voice.readback_text(extraction(), lang).startswith(voice.READBACK[lang]["open"])


@pytest.mark.parametrize("lang", LANGS)
def test_readback_never_says_take(lang):
    text = voice.readback_text(extraction(), lang)
    for word in FORBIDDEN[lang]:
        assert word not in text.lower()


@pytest.mark.parametrize("lang", LANGS)
def test_readback_has_no_markers(lang):
    text = voice.readback_text(extraction({**DRUG, "marker_colour": "blue", "marker_shape": "circle"}), lang)
    assert STICKER[lang] not in text
    for word in voice.WORDS[lang]["colour"].values():
        assert word not in text


@pytest.mark.parametrize("lang", LANGS)
def test_flagged_slots_are_not_spoken(lang):
    text = voice.readback_text(extraction(review=["drugs[0].slots"]), lang)
    assert voice.READBACK[lang]["times_unclear"] in text
    for slot in ("morning", "night"):
        assert voice.WORDS[lang]["time"][slot] not in text
    assert "packet" not in text and "பாக்கெட்" not in text and "पैकेट" not in text


@pytest.mark.parametrize("flag", ["qid", "sos", "stat"])
def test_special_flags_are_never_a_schedule(flag):
    text = voice.readback_text(extraction({**DRUG, "flags": [flag]}), "en")
    assert "could not read the times" in text
    assert "in the morning" not in text


def test_flagged_food_and_days_are_not_spoken():
    text = voice.readback_text(extraction(review=["drugs[0].food", "drugs[0].days"]), "en")
    assert "before food" not in text and "thirty" not in text
    assert "could not read the food" in text and "could not read the number of days" in text


def test_flagged_name_is_not_spoken():
    text = voice.readback_text(extraction(review=["drugs[0].name"]), "en")
    assert "Metformin" not in text and "could not read the name" in text


def test_review_of_another_drug_does_not_hide_this_one():
    text = voice.readback_text(extraction(review=["drugs[1].slots"]), "en")
    assert "one tablet in the morning, and one tablet at night" in text


def test_missing_wording_is_unclear_not_invented():
    for drug in ({**DRUG, "form": "injection"}, {**DRUG, "slots": {"morning": 9, "noon": 0, "night": 0}},
                 {**DRUG, "days": 31}, {**DRUG, "name": None}):
        text = voice.readback_text(extraction(drug), "en")
        assert "could not read" in text


def test_same_input_same_text():
    assert voice.readback_text(extraction(), "ta") == voice.readback_text(extraction(), "ta")


def test_no_drugs_no_readback():
    assert voice.readback_text({"drugs": [], "needs_review": []}, "en") is None


@pytest.mark.parametrize("lang", ["ta", "hi"])
def test_tamil_and_hindi_text_has_no_stray_english(lang):
    text = voice.readback_text(extraction({**DRUG, "name": "Metformin"}), lang)
    assert re.sub(r"[A-Za-z]+", "", text) != text  # only the drug name is in Latin letters
    assert re.findall(r"[A-Za-z]+", text) == ["Metformin"]


def test_readback_clip_is_cached(fake_audio):
    first = voice.make_readback_clip(extraction(), "en")
    second = voice.make_readback_clip(extraction(), "en")
    assert first == second and len(fake_audio) == 1


def test_unspoken_dose_gets_the_ask_pharmacist_clip(fake_audio):
    drug = {**DRUG, "form": "injection", "marker_colour": "blue", "marker_shape": "circle"}
    clips = voice.make_clips(drug, "en")
    assert clips["morning"] and clips["night"] and clips["noon"] is None
    assert fake_audio[0][0] == "For the medicine with the blue circle sticker, please ask the pharmacist how to take it."


def test_example_prefix_only_when_asked(fake_audio):
    drug = {**DRUG, "marker_colour": "blue", "marker_shape": "circle", "slots": {"morning": 1, "noon": 0, "night": 0}}
    voice.make_clips(drug, "en")
    voice.make_clips(drug, "en", example=True)
    assert not fake_audio[0][0].startswith("This is an example.")
    assert fake_audio[1][0].startswith("This is an example. From the packet")


def test_as_needed_gets_a_clip_naming_the_sticker(fake_audio):
    drug = {**DRUG, "slots": None, "as_needed": True, "flags": ["sos"],
            "marker_colour": "orange", "marker_shape": "star"}
    clips = voice.make_clips(drug, "en")
    assert clips["morning"] is None and clips["noon"] is None and clips["night"] is None
    assert clips["as_needed"]
    assert fake_audio[0][0] == "Take the medicine from the packet with the orange star sticker only when you need it."


def test_as_needed_without_wording_names_the_sticker_and_asks_the_pharmacist(fake_audio):
    drug = {**DRUG, "form": "injection", "slots": None, "as_needed": True, "flags": ["sos"],
            "marker_colour": "orange", "marker_shape": "star"}
    assert voice.make_clips(drug, "en")["as_needed"]
    assert fake_audio[0][0] == "For the medicine with the orange star sticker, please ask the pharmacist how to take it."


def test_scheduled_drugs_have_only_the_three_slot_keys(fake_audio):
    drug = {**DRUG, "marker_colour": "blue", "marker_shape": "circle"}
    assert set(voice.make_clips(drug, "en")) == {"morning", "noon", "night"}


def test_readback_copes_with_null_slots():
    text = voice.readback_text(extraction({**DRUG, "slots": None, "as_needed": True, "flags": ["sos"]}), "en")
    assert "could not read the times" in text


def test_voice_failure_gives_none_not_a_crash(monkeypatch, tmp_path):
    monkeypatch.setattr(voice, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(voice, "_audio_bytes", lambda *a: None)
    monkeypatch.setenv("ELEVENLABS_MODEL", "m")
    monkeypatch.setenv("ELEVENLABS_VOICE_EN", "v")
    drug = {**DRUG, "marker_colour": "blue", "marker_shape": "circle"}
    assert voice.make_clips(drug, "en") == {"morning": None, "noon": None, "night": None}


def test_every_prompt_exists_in_every_language():
    for prompt_id, texts in voice.PROMPTS.items():
        assert set(texts) == set(LANGS) and all(texts.values()), prompt_id


def test_warning_wording_is_exact():
    assert voice.PROMPTS["warning"]["en"] == (
        "This prescription has been interpreted using AI and has not been verified by a pharmacist. "
        "Please cross-check all medication names, strengths and instructions with a qualified pharmacist "
        "before following this schedule.")


def test_scheduled_drugs_have_only_the_three_slot_keys(fake_audio):
    drug = {**DRUG, "marker_colour": "blue", "marker_shape": "circle"}
    assert {k for k, v in voice.make_clips(drug, "en").items() if v} <= {"morning", "noon", "night"}


def test_readback_copes_with_null_slots():
    text = voice.readback_text(extraction({**DRUG, "slots": None, "as_needed": True, "flags": ["sos"]}), "en")
    assert "could not read the times" in text
