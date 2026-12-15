"""BE-02 spoken warning tells the patient to consult a pharmacist before taking medicine.
BE-03 unsupported dose types name the sticker and never imply a dose."""
import pytest

from app import review, voice

CONSULT = {
    "en": "Please consult a qualified pharmacist before taking any medicine.",
    "ta": "எந்த மருந்தையும் சாப்பிடுவதற்கு முன் தகுதியான மருந்தாளரிடம் கேளுங்கள்.",
    "hi": "कोई भी दवा खाने से पहले कृपया योग्य फ़ार्मासिस्ट से पूछिए।",
}
EXTRACTION = {"drugs": [{"name": "Metformin", "form": "tablet", "slots": {"morning": 1, "noon": 0, "night": 1},
                         "food": "before", "days": 30, "as_needed": False, "flags": []}], "needs_review": []}


@pytest.mark.parametrize("language", ["en", "ta", "hi"])
def test_readback_tells_the_patient_to_consult_a_pharmacist_before_taking_medicine(language):
    text = voice.readback_text(EXTRACTION, language)
    assert CONSULT[language] in text
    assert text.index(CONSULT[language]) > text.index(voice.READBACK[language]["open"])


@pytest.mark.parametrize("language", ["en", "ta", "hi"])
def test_readback_with_flagged_values_still_ends_with_the_consult_instruction(language):
    flagged = {"drugs": [{"name": None, "form": None, "slots": None, "days": None, "flags": ["qid"]}],
               "needs_review": ["drugs[0].name"]}
    assert voice.readback_text(flagged, language).endswith(voice.READBACK[language]["end"])
    assert CONSULT[language] in voice.readback_text(flagged, language)


@pytest.fixture
def spoken_texts(monkeypatch):
    texts = []
    monkeypatch.setattr(voice, "_audio_bytes", lambda text, lang: texts.append(text) or b"MP3")
    monkeypatch.setenv("ELEVENLABS_MODEL", "m")
    for lang in ("EN", "TA", "HI"):
        monkeypatch.setenv(f"ELEVENLABS_VOICE_{lang}", "v")
    return texts


def planned(form, slots, **extra):
    return {"name": "X", "form": form, "slots": slots, "as_needed": False, "flags": [],
            "marker_colour": "blue", "marker_shape": "star", **extra}


@pytest.mark.parametrize("language", ["en", "ta", "hi"])
@pytest.mark.parametrize("drug", [
    planned("injection", {"morning": 1, "noon": 0, "night": 0}),
    planned("other", {"morning": 1, "noon": 0, "night": 0}),
    planned("capsule", {"morning": 0.5, "noon": 0, "night": 0}),
    planned("drops", {"morning": 0, "noon": 0.5, "night": 0}),
])
def test_unsupported_dose_names_the_sticker_and_never_gives_a_dose(spoken_texts, drug, language):
    clips = voice.make_clips(drug, language)
    spoken = [clips[s] for s in voice.SLOTS if drug["slots"][s] > 0]
    assert all(spoken)
    text = spoken_texts[-1]
    assert text == voice.UNSUPPORTED[language].format(
        colour=voice.WORDS[language]["colour"]["blue"], shape=voice.WORDS[language]["shape"]["star"])
    assert text != voice.PROMPTS["ask_pharmacist"][language]


def test_unsupported_as_needed_names_the_sticker(spoken_texts):
    drug = planned("other", None, as_needed=True)
    assert voice.make_clips(drug, "en")["as_needed"]
    assert "blue star sticker" in spoken_texts[-1]


def test_without_a_marker_the_generic_clip_is_still_used(spoken_texts):
    voice.make_clips({**planned("other", {"morning": 1, "noon": 0, "night": 0}), "marker_colour": None}, "en")
    assert spoken_texts[-1] == voice.PROMPTS["ask_pharmacist"]["en"]


@pytest.mark.parametrize("form,slots", [("injection", None), ("other", None), ("capsule", 0.5), ("drops", 0.5)])
def test_pharmacist_is_told_before_confirming_that_audio_is_unsupported(form, slots):
    raw = {"name": "X", "form": form, "sig_text": "0.5-0-0" if slots else "1-0-0", "confidence":
           {"name": 1, "slots": 1, "food": 1, "days": 1}}
    _, needs_review = review.review_extraction([raw])
    assert any(path.endswith(".form") or path.endswith(".slots") for path in needs_review)
