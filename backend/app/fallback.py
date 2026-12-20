"""Backup reader pipeline: OCR text -> medicine dicts -> the normal review, with every field flagged.

The splitter only cuts the text into pieces (name, strength, form, instruction). It never produces a dose,
food or duration value: the shorthand parser still does that, exactly as it does for Gemini's reading.
"""
import re

from . import ocr
from .review import FIELD_ORDER, review_extraction
from .shorthand import FREQUENCY

BACKUP_READER_NOTE = "Read by the backup reader. Check against the photo."

FORMS = {
    "tab": "tablet", "tabs": "tablet", "tablet": "tablet", "tablets": "tablet",
    "cap": "capsule", "caps": "capsule", "capsule": "capsule", "capsules": "capsule",
    "syp": "syrup", "syrup": "syrup",
    "inj": "injection", "injection": "injection",
    "drop": "drops", "drops": "drops",
    "cream": "other", "oint": "other", "ointment": "other", "inhaler": "other",
}

LIST_NUMBER = re.compile(r"^\d+\s*[.)]\s+")
LEADING_FORM = re.compile(rf"^({'|'.join(FORMS)})\b\.?\s*", re.IGNORECASE)
STRENGTH = re.compile(r"(?<!\S)(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))(?!\w)", re.IGNORECASE)
# Where the instruction starts. Strong tokens identify a dose line on their own.
# One dose is a single digit, a half or a mixed half (1, 0.5, 1/2, 1½). Longer numbers are dates and phone numbers.
DOSE = r"(?:\d(?:\.\d)?(?:/\d)?|½|1½)"
STRONG = re.compile(
    rf"(?<!\S)(?:{DOSE}-{DOSE}-{DOSE}|" + "|".join(FREQUENCY) + r"|x\s*(?:\d+\s*(?:d|days?|wks?|weeks?)|\d+\s*/\s*\d+|[^\w\s]+))(?!\S)", re.IGNORECASE
)
WEAK = re.compile(r"(?<!\S)(?:sos|prn|stat|qid)(?!\S)", re.IGNORECASE)
# "1 tab" or "1/2 tab" right before the instruction belongs to it, not to the name. A bare number stays in the name.
TRAILING_COUNT = re.compile(
    r"\s+((?:1 1/2|1½|½|\d+(?:/\d+)?)\s*(?:tabs?|tablets?|caps?|capsules?|spoons?|drops?)"
    r"|1 1/2|1½|½|1/2)$",
    re.IGNORECASE,
)


class NoMedicinesFound(Exception):
    """The text on the photo had no line that looks like a medicine."""


def _first(pattern: re.Pattern, text: str) -> re.Match | None:
    return pattern.search(text)


def _raw_drug(name, strength, form, sig_text) -> dict:
    return {
        "name": name, "strength": strength, "form": form, "sig_text": sig_text,
        "slots": None, "food": None, "days": None, "as_needed": False, "flags": [],
        "notes": BACKUP_READER_NOTE,
        "confidence": {"name": 0.0, "slots": 0.0, "food": 0.0, "days": 0.0},
    }


def _parse_line(line: str) -> dict | None:
    """One medicine from one line, or None when the line does not look like one."""
    text = " ".join(line.split())
    numbered = bool(LIST_NUMBER.match(text))
    text = LIST_NUMBER.sub("", text)
    leading = LEADING_FORM.match(text)
    form = FORMS[leading.group(1).lower()] if leading else None
    if leading:
        text = text[leading.end():]

    strong_match, weak_match = _first(STRONG, text), _first(WEAK, text)
    strong = strong_match is not None
    dose = min(filter(None, (strong_match, weak_match)), key=lambda match: match.start(), default=None)
    if not (leading or strong or (numbered and dose)):
        return None

    head, sig = (text[: dose.start()], text[dose.start():]) if dose else (text, None)
    strength_match = _first(STRENGTH, head)
    strength = strength_match.group(1) if strength_match else None
    if strength_match:
        head = head[: strength_match.start()] + head[strength_match.end():]
    count = TRAILING_COUNT.search(head.rstrip())
    if count and sig is not None:
        sig = f"{count.group(1).strip()} {sig}"
        head = head.rstrip()[: count.start()]
    name = " ".join(head.split()).strip(" .,:;-") or None
    return _raw_drug(name, strength, form, " ".join(sig.split()) if sig else None)


def split_medicines(lines: list[str]) -> list[dict]:
    """Raw medicine dicts in the shape Gemini's reading has, with every decision field left empty."""
    drugs: list[dict] = []
    for line in lines:
        drug = _parse_line(line)
        if drug is None:
            continue
        previous = drugs[-1] if drugs else None
        if drug["name"] is None and previous and previous["sig_text"] is None and drug["sig_text"]:
            previous["sig_text"] = drug["sig_text"]  # the instruction was on the line below the name
            continue
        if drug["name"] is None and drug["sig_text"] is None:
            continue
        drugs.append(drug)
    return drugs


def read_prescription(image_bytes: bytes) -> tuple[list[dict], list[str]]:
    """OCR the photo and run it through the normal review. Every field of every drug stays flagged."""
    raw = split_medicines(ocr.read_lines(image_bytes))
    if not raw:
        raise NoMedicinesFound
    drugs, needs_review = review_extraction(raw)
    forced = [f"drugs[{index}].{field}" for index in range(len(drugs)) for field in FIELD_ORDER]
    return drugs, list(dict.fromkeys([*needs_review, *forced]))
