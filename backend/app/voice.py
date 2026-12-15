"""Builds the spoken dose sentences and turns them into cached MP3 clips."""
import hashlib
import json
import logging
import os
from pathlib import Path

import requests

AUDIO_DIR = Path(__file__).resolve().parent.parent / "data" / "audio"
SLOTS = ("morning", "noon", "night")
PROMPTS = json.loads((Path(__file__).with_name("prompts.json")).read_text(encoding="utf-8"))

WORDS = {
    "en": {
        "colour": {"blue": "blue", "orange": "orange", "black": "black", "yellow": "yellow", "pink": "pink"},
        "shape": {"circle": "circle", "square": "square", "triangle": "triangle", "star": "star", "diamond": "diamond"},
        "count": {0.5: "half a", 1: "one", 1.5: "one and a half", 2: "two", 2.5: "two and a half", 3: "three", 3.5: "three and a half", 4: "four"},
        "food": {"before": "before food", "after": "after food"},
        "time": {"morning": "in the morning", "noon": "in the afternoon", "night": "at night"},
    },
    "ta": {
        "colour": {"blue": "நீல", "orange": "ஆரஞ்சு", "black": "கருப்பு", "yellow": "மஞ்சள்", "pink": "ரோஸ்"},
        "shape": {"circle": "வட்ட", "square": "சதுர", "triangle": "முக்கோண", "star": "நட்சத்திர", "diamond": "வைர"},
        "count": {0.5: "அரை", 1: "ஒரு", 1.5: "ஒன்றரை", 2: "இரண்டு", 2.5: "இரண்டரை", 3: "மூன்று", 3.5: "மூன்றரை", 4: "நான்கு"},
        "food": {"before": "சாப்பாட்டுக்கு முன்", "after": "சாப்பாட்டுக்குப் பிறகு"},
        "time": {"morning": "காலையில்", "noon": "மதியம்", "night": "இரவில்"},
    },
    "hi": {
        "colour": {"blue": "नीले", "orange": "नारंगी", "black": "काले", "yellow": "पीले", "pink": "गुलाबी"},
        "shape": {"circle": "गोल", "square": "चौकोर", "triangle": "तिकोने", "star": "तारे जैसे", "diamond": "हीरे जैसे"},
        "count": {0.5: "आधी", 1: "एक", 1.5: "डेढ़", 2: "दो", 2.5: "ढाई", 3: "तीन", 3.5: "साढ़े तीन", 4: "चार"},
        "food": {"before": "खाने से पहले", "after": "खाने के बाद"},
        "time": {"morning": "सुबह", "noon": "दोपहर को", "night": "रात को"},
    },
}

# (word for one or less than two, word for two or more)
UNITS = {
    "en": {"tablet": ("tablet", "tablets"), "capsule": ("capsule", "capsules"),
           "syrup": ("spoon of syrup", "spoons of syrup"), "drops": ("drop", "drops")},
    "ta": {"tablet": ("மாத்திரை", "மாத்திரைகள்"), "capsule": ("கேப்சூல்", "கேப்சூல்கள்"),
           "syrup": ("ஸ்பூன் சிரப்", "ஸ்பூன் சிரப்"), "drops": ("சொட்டு", "சொட்டுகள்")},
    "hi": {"tablet": ("गोली", "गोलियाँ"), "capsule": ("कैप्सूल", "कैप्सूल"),
           "syrup": ("चम्मच सिरप", "चम्मच सिरप"), "drops": ("बूँद", "बूँदें")},
}
BOTTLE_FORMS = {"syrup", "drops"}

SENTENCE = {
    "en": "From the {box} with the {colour} {shape} sticker, take {dose}{food}, {time}.",
    "ta": "{colour} {shape} ஸ்டிக்கர் ஒட்டிய {box}, {time}{food} {dose} எடுத்துக்கொள்ளுங்கள்.",
    "hi": "{colour} {shape} स्टिकर {box} से, {time}{food} {dose} लें।",
}
AS_NEEDED = {
    "en": "Take the medicine from the {box} with the {colour} {shape} sticker only when you need it.",
    "ta": "{colour} {shape} ஸ்டிக்கர் ஒட்டிய {box} உள்ள மருந்தை, தேவைப்படும்போது மட்டும் எடுத்துக்கொள்ளுங்கள்.",
    "hi": "{colour} {shape} स्टिकर {box} की दवा सिर्फ़ ज़रूरत पड़ने पर ही लें।",
}
# A dose we have no safe sentence for (injection, other, half a capsule or half a drop): name the
# sticker so the patient knows which medicine, and send them to the pharmacist. No dose is spoken.
UNSUPPORTED = {
    "en": "For the medicine with the {colour} {shape} sticker, please ask the pharmacist how to take it.",
    "ta": "{colour} {shape} ஸ்டிக்கர் ஒட்டிய மருந்தை எப்படி எடுப்பது என்று மருந்தாளரிடம் கேளுங்கள்.",
    "hi": "{colour} {shape} स्टिकर वाली दवा कैसे लेनी है, यह फ़ार्मासिस्ट से पूछिए।",
}
# (packet, bottle) as written in the dose sentence and in the as-needed sentence
BOX = {"en": ("packet", "bottle"), "ta": ("பாக்கெட்டிலிருந்து", "பாட்டிலிலிருந்து"), "hi": ("वाले पैकेट", "वाली बोतल")}
BOX_AS_NEEDED = {"en": ("packet", "bottle"), "ta": ("பாக்கெட்டில்", "பாட்டிலில்"), "hi": ("वाले पैकेट", "वाली बोतल")}


def _dose(count, form, language):
    """'two tablets' and so on. None when we have no safe wording."""
    words = WORDS[language]["count"]
    if count not in words or form not in UNITS[language]:
        return None
    if form in ("capsule", "drops") and count != int(count):
        return None  # half a capsule or half a drop makes no sense
    number = words[count]
    if language == "hi" and count == 0.5 and form == "syrup":
        number = "आधा"  # चम्मच is masculine, गोली is feminine
    return f"{number} {UNITS[language][form][count >= 2]}"


def sentence(drug: dict, slot: str | None, language: str) -> str | None:
    """The sentence for one time of day. slot=None means the as-needed sentence."""
    words = WORDS[language]
    colour = words["colour"].get(drug.get("marker_colour"))
    shape = words["shape"].get(drug.get("marker_shape"))
    form = drug.get("form")
    if not colour or not shape or form not in UNITS[language]:
        return None
    bottle = form in BOTTLE_FORMS

    if slot is None:
        return AS_NEEDED[language].format(colour=colour, shape=shape, box=BOX_AS_NEEDED[language][bottle])

    dose = _dose(drug["slots"][slot], form, language)
    if dose is None:
        return None
    food = words["food"].get(drug.get("food"), "")
    if food:
        food = " " + food
    return SENTENCE[language].format(
        colour=colour, shape=shape, box=BOX[language][bottle],
        dose=dose, food=food, time=words["time"][slot],
    )



READBACK = {
    "en": {
        "open": "This is what the computer read. A pharmacist has not checked it.",
        "medicine": "Medicine {n}.",
        "name": "The computer read the name {name}.",
        "name_unclear": "The computer could not read the name clearly.",
        "times": "It read {items}.",
        "item": "{dose} {time}",
        "join": ", and ",
        "times_unclear": "It could not read the times clearly.",
        "food": "It read: {food}.",
        "food_unclear": "It could not read the food clearly.",
        "days": "It read a course of {days} {unit}.",
        "days_unclear": "It could not read the number of days clearly.",
        "end": "Please consult a qualified pharmacist before taking any medicine. Show this paper to the pharmacist.",
    },
    "ta": {
        "open": "இதைத்தான் கணினி படித்தது. மருந்தாளர் இன்னும் சரிபார்க்கவில்லை.",
        "medicine": "மருந்து {n}.",
        "name": "கணினி படித்த பெயர் {name}.",
        "name_unclear": "பெயரைக் கணினியால் தெளிவாகப் படிக்க முடியவில்லை.",
        "times": "கணினி படித்தது: {items}.",
        "item": "{time} {dose}",
        "join": ", ",
        "times_unclear": "நேரங்களைக் கணினியால் தெளிவாகப் படிக்க முடியவில்லை.",
        "food": "கணினி படித்தது: {food}.",
        "food_unclear": "சாப்பாட்டு நேரத்தைக் கணினியால் தெளிவாகப் படிக்க முடியவில்லை.",
        "days": "கணினி படித்தது: {days} {unit} கொண்ட சிகிச்சை.",
        "days_unclear": "எத்தனை நாட்கள் என்று கணினியால் தெளிவாகப் படிக்க முடியவில்லை.",
        "end": "எந்த மருந்தையும் சாப்பிடுவதற்கு முன் தகுதியான மருந்தாளரிடம் கேளுங்கள். இந்தத் தாளை மருந்தாளரிடம் காட்டுங்கள்.",
    },
    "hi": {
        "open": "कंप्यूटर ने यह पढ़ा है। फ़ार्मासिस्ट ने इसे अभी जाँचा नहीं है।",
        "medicine": "दवा {n}।",
        "name": "कंप्यूटर ने नाम पढ़ा: {name}।",
        "name_unclear": "कंप्यूटर नाम साफ़ नहीं पढ़ सका।",
        "times": "कंप्यूटर ने पढ़ा: {items}।",
        "item": "{time} {dose}",
        "join": ", और ",
        "times_unclear": "कंप्यूटर समय साफ़ नहीं पढ़ सका।",
        "food": "कंप्यूटर ने पढ़ा: {food}।",
        "food_unclear": "कंप्यूटर खाने का समय साफ़ नहीं पढ़ सका।",
        "days": "कंप्यूटर ने पढ़ा: {days} {unit} का कोर्स।",
        "days_unclear": "कंप्यूटर दिनों की संख्या साफ़ नहीं पढ़ सका।",
        "end": "कोई भी दवा खाने से पहले कृपया योग्य फ़ार्मासिस्ट से पूछिए। यह पर्चा फ़ार्मासिस्ट को दिखाइए।",
    },
}
# Spoken numbers for the medicine number and for course lengths. Anything else is "unclear".
NUMBERS = {
    "en": {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 10: "ten", 14: "fourteen",
           15: "fifteen", 20: "twenty", 21: "twenty one", 28: "twenty eight", 30: "thirty", 60: "sixty", 90: "ninety"},
    "ta": {1: "ஒன்று", 2: "இரண்டு", 3: "மூன்று", 4: "நான்கு", 5: "ஐந்து", 6: "ஆறு", 7: "ஏழு", 10: "பத்து",
           14: "பதினான்கு", 15: "பதினைந்து", 20: "இருபது", 21: "இருபத்தொன்று", 28: "இருபத்தெட்டு",
           30: "முப்பது", 60: "அறுபது", 90: "தொண்ணூறு"},
    "hi": {1: "एक", 2: "दो", 3: "तीन", 4: "चार", 5: "पाँच", 6: "छह", 7: "सात", 10: "दस", 14: "चौदह",
           15: "पंद्रह", 20: "बीस", 21: "इक्कीस", 28: "अट्ठाईस", 30: "तीस", 60: "साठ", 90: "नब्बे"},
}
ONE_BEFORE_NOUN = {"en": "one", "ta": "ஒரு", "hi": "एक"}
DAY_UNITS = {"en": ("day", "days"), "ta": ("நாள்", "நாட்கள்"), "hi": ("दिन", "दिन")}
MAX_READBACK_DRUGS = 5


def _audio_bytes(text: str, language: str) -> bytes | None:
    """Ask ElevenLabs to speak the text. None on any failure."""
    try:
        voice = os.environ[f"ELEVENLABS_VOICE_{language.upper()}"]
        response = requests.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
            headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
            json={"text": text, "model_id": os.environ["ELEVENLABS_MODEL"]},
            timeout=30,
        )
        if not response.ok:
            logging.warning("ElevenLabs %s: %s", response.status_code, response.text[:300])
            return None
        return response.content
    except (KeyError, requests.RequestException) as error:
        logging.warning("No clip made: %r", error)
        return None


def _clip(text: str, language: str) -> str | None:
    """URL path of the MP3 for this text. Reuses the saved file when there is one."""
    try:
        key = f"{os.environ['ELEVENLABS_MODEL']}|{os.environ[f'ELEVENLABS_VOICE_{language.upper()}']}|{text}"
        name = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16] + ".mp3"
        path = AUDIO_DIR / name
        if not path.exists():
            audio = _audio_bytes(text, language)
            if audio is None:
                return None
            AUDIO_DIR.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
        return f"/audio/{name}"
    except (KeyError, OSError) as error:
        logging.warning("No clip made: %r", error)
        return None


def make_clips(drug: dict, language: str, example: bool = False) -> dict:
    """Dose clips for a verified plan, including as_needed for an as-needed medicine.

    A dose we have no sentence for gets a clip that names the sticker and sends the patient to the
    pharmacist (the generic "ask the pharmacist" clip only when there is no marker). Never silence.
    example=True puts "This is an example." in front of every dose sentence (sample plan).
    """
    clips = dict.fromkeys(SLOTS)
    fallback_text = PROMPTS["ask_pharmacist"][language]
    prefix = PROMPTS["example"][language] + " " if example else ""

    words = WORDS[language]
    colour = words["colour"].get(drug.get("marker_colour"))
    shape = words["shape"].get(drug.get("marker_shape"))
    marker_fallback = UNSUPPORTED[language].format(colour=colour, shape=shape) if colour and shape else fallback_text

    def speak(slot_key, text):
        clips[slot_key] = _clip(prefix + text, language) if text else _clip(marker_fallback, language)

    if drug.get("as_needed"):
        speak("as_needed", sentence(drug, None, language))
        return clips
    for slot in SLOTS:
        if drug["slots"][slot] > 0:
            speak(slot, sentence(drug, slot, language))
    return clips


# ---- Patient Mode: what the computer read. Never an instruction. ----

def _readback_drug(drug: dict, index: int, review: set, language: str) -> list[str]:
    t = READBACK[language]
    words = WORDS[language]
    parts = [t["medicine"].format(n=NUMBERS[language][index + 1])]

    name = (drug.get("name") or "").strip()
    parts.append(t["name"].format(name=name) if name and "name" not in review else t["name_unclear"])

    # Times: only when nothing about them is flagged and every word exists
    slots = drug.get("slots") or {}
    form = drug.get("form")
    items = []
    speakable = (
        "slots" not in review and not drug.get("as_needed")
        and not set(drug.get("flags") or []) & {"qid", "sos", "stat"}
    )
    if speakable:
        for slot in SLOTS:
            count = slots.get(slot, 0)
            if count:
                dose = _dose(count, form, language)
                if dose is None:
                    speakable = False
                    break
                items.append(t["item"].format(dose=dose, time=words["time"][slot]))
    if speakable and items:
        parts.append(t["times"].format(items=t["join"].join(items)))
    else:
        parts.append(t["times_unclear"])

    # Food: "any" is simply left out
    food = drug.get("food")
    if "food" in review:
        parts.append(t["food_unclear"])
    elif food in words["food"]:
        parts.append(t["food"].format(food=words["food"][food]))

    # Days
    days = drug.get("days")
    unspoken_ok = days is None and (drug.get("as_needed") or "sos" in (drug.get("flags") or []))
    if not unspoken_ok:
        if "days" in review or days not in NUMBERS[language]:
            parts.append(t["days_unclear"])
        else:
            unit = DAY_UNITS[language][days > 1]
            number = ONE_BEFORE_NOUN[language] if days == 1 else NUMBERS[language][days]
            parts.append(t["days"].format(days=number, unit=unit))
    return parts


def readback_text(extraction: dict, language: str) -> str | None:
    """The whole readback as text. None when nothing was read at all."""
    drugs = (extraction.get("drugs") or [])[:MAX_READBACK_DRUGS]
    if not drugs or language not in READBACK:
        return None
    needs_review = extraction.get("needs_review") or []
    parts = [READBACK[language]["open"]]
    for i, drug in enumerate(drugs):
        prefix = f"drugs[{i}]."
        review = {path[len(prefix):] for path in needs_review if path.startswith(prefix)}
        parts += _readback_drug(drug, i, review, language)
    parts.append(READBACK[language]["end"])
    return " ".join(parts)


def make_readback_clip(extraction: dict, language: str) -> str | None:
    text = readback_text(extraction, language)
    return _clip(text, language) if text else None
