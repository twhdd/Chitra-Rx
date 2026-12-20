"""Turns what Gemini read into the contract's extracted medicines and their needs_review paths.

The shorthand table (Person 4's normalise) decides slots, food and days. Gemini's own values are
only a second opinion: a difference is flagged, never trusted. An unclear value is null, never 0 or "any".
"""
import logging
import re

from . import qwen
from .models import ExtractedDrug, Food, Form
from .shorthand import normalise

logger = logging.getLogger(__name__)

# An unreadable duration marker such as "x ?" or "x --": punctuation only, no letters or digits.
# It leaves the dosing part of the instruction readable; only `days` stays unresolved (FR-21).
UNREADABLE_DURATION = re.compile(r"(?<!\S)x\s*[^\w\s]+(?!\S)", re.IGNORECASE)
LOW_CONFIDENCE = 0.8
FLAG_ORDER = ("qid", "sos", "stat")
FIELD_ORDER = ("name", "form", "slots", "food", "days")
SLOT_NAMES = ("morning", "noon", "night")
UNSPOKEN_FORMS = {"injection", "other"}
WHOLE_ONLY_FORMS = {"capsule", "drops"}


def _model_prediction(sig_text: str | None) -> dict | None:
    """Person 5's classifier, when it is installed. A missing model never changes the result."""
    if not sig_text:
        return None
    try:
        from model.predict import model_predict
    except ModuleNotFoundError as error:
        if error.name not in {"model", "model.predict"}:
            raise
        return None
    return model_predict(sig_text)


def _enum_or_none(enum, value):
    try:
        return enum(value).value if value is not None else None
    except ValueError:
        return None


def _gemini_slots(raw: dict | None) -> dict | None:
    """Gemini's schedule only when all three slots were read."""
    if not raw or any(raw.get(slot) is None for slot in SLOT_NAMES):
        return None
    return {slot: raw[slot] for slot in SLOT_NAMES}


def _confidence(raw: dict | None) -> dict:
    raw = raw or {}
    return {key: min(1.0, max(0.0, raw.get(key) or 0.0)) for key in ("name", "slots", "food", "days")}


def _review_drug(raw: dict, index: int) -> tuple[dict, set[str]]:
    sig = (raw.get("sig_text") or "").strip() or None
    dosing = UNREADABLE_DURATION.sub(" ", sig) if sig else sig
    parsed, table_review = normalise({"sig_text": dosing})

    given = {str(flag).lower() for flag in raw.get("flags") or []} | set(parsed["flags"])
    flags = [flag for flag in FLAG_ORDER if flag in given]
    as_needed = bool(parsed["as_needed"] or raw.get("as_needed") or "sos" in flags)

    table_slots = tuple(parsed["slots"].values())
    # normalise() answers (0, 0, 0) when it could not understand the instruction
    readable = sig is not None and any(table_slots)
    schedulable = readable and not ({"qid", "stat"} & set(flags)) and not as_needed
    slots = dict(parsed["slots"]) if schedulable else None
    # "any" means the prescription gave no food instruction. When Gemini could not read the food
    # field and the table sees nothing, we cannot tell "none written" from "unreadable": null.
    food = None if sig is None or "food" in table_review else parsed["food"]
    if food == "any" and raw.get("food") is None:
        food = None
    days = None if "stat" in flags else parsed["days"]

    drug = {
        "name": (raw.get("name") or "").strip() or None,
        "strength": raw.get("strength"),
        "form": _enum_or_none(Form, raw.get("form")),
        "sig_text": sig,
        "slots": slots,
        "food": food,
        "days": days,
        "as_needed": as_needed,
        "flags": flags,
        "notes": raw.get("notes") or "",
        "confidence": _confidence(raw.get("confidence")),
    }

    review = set(table_review)
    for field, confidence in drug["confidence"].items():
        if confidence < LOW_CONFIDENCE:
            review.add(field)
    review |= {field for field in ("name", "form", "food") if drug[field] is None}
    if slots is None and not as_needed:
        review.add("slots")
    if days is None and not as_needed:
        review.add("days")
    if flags or (as_needed and readable):
        review.add("slots")
    if "stat" in flags:
        review.add("days")
    # No spoken dose exists for these, so the pharmacist must look at them before confirming (BE-03).
    if drug["form"] in UNSPOKEN_FORMS:
        review.add("form")
    if slots and drug["form"] in WHOLE_ONLY_FORMS and any(v != int(v) for v in slots.values()):
        review.add("slots")

    # second opinions: a difference is flagged, and the table's value stays
    opinion = _gemini_slots(raw.get("slots"))
    if opinion is not None and opinion != slots:
        review.add("slots")
    if raw.get("food") is not None and raw["food"] != food:
        review.add("food")
    if raw.get("days") is not None and raw["days"] != days:
        review.add("days")
    prediction = _model_prediction(sig)
    for field in ("slots", "food", "days", "form"):
        if prediction and field in prediction and prediction[field] != drug[field]:
            review.add(field)
    # The local Qwen model is a second opinion: it can add flags, never change a value or clear a flag.
    review |= qwen.cross_check(drug).fields

    ExtractedDrug.model_validate(drug)
    return drug, review


def review_extraction(raw_drugs: list[dict]) -> tuple[list[dict], list[str]]:
    drugs, needs_review = [], []
    for index, raw in enumerate(raw_drugs):
        drug, review = _review_drug(raw, index)
        drugs.append(drug)
        needs_review += [f"drugs[{index}].{field}" for field in FIELD_ORDER if field in review]
    return drugs, needs_review
