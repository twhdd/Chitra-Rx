"""Turns a written dosing instruction into a schedule. It never guesses."""
import re

# Times a day as (morning, noon, night)
FREQUENCY = {
    "od": (1, 0, 0), "qd": (1, 0, 0),
    "bd": (1, 0, 1), "bid": (1, 0, 1),
    "tds": (1, 1, 1), "tid": (1, 1, 1),
    "hs": (0, 0, 1),
}
SPECIAL = {"qid": "qid", "sos": "sos", "prn": "sos", "stat": "stat"}

# The only duration forms we accept, with how many days one unit is worth
DURATIONS = [
    (r"(?:x|for) *([1-9]\d*) *(?:days?|d)", 1),
    (r"for *([1-9]\d*) *weeks?", 7),
    (r"x *([1-9]\d*) */ *7", 1),
    (r"x *([1-9]\d*) */ *52", 7),
    (r"x *([1-9]\d*) */ *12", 30),
]
FOODS = {"before": r"ac|before food", "after": r"pc|after food"}

NUMBER = r"(?:1 1/2|1½|1/2|½|\d+(?:\.\d+)?)"
FORM_WORDS = r"tabs?|tablets?|caps?|capsules?|spoons?|drops?"


def _whole(pattern):
    """Match the pattern only when it stands alone between spaces."""
    return rf"(?<!\S)(?:{pattern})(?!\S)"


def _take(pattern, text):
    """Return every match of the pattern, and the text with them removed."""
    regex = re.compile(_whole(pattern))
    found = [m for m in regex.finditer(text)]
    return found, " ".join(regex.sub(" ", text).split())


def _value(number):
    return {"1/2": 0.5, "½": 0.5, "1 1/2": 1.5, "1½": 1.5}.get(number) or float(number)


def _valid_dose(value):
    return 0 <= value <= 4 and value * 2 == int(value * 2)


def normalise(drug: dict) -> tuple[dict, list[str]]:
    text = (drug.get("sig_text") or "").lower()
    text = re.sub(r"[,;]|\.(?!\d)", " ", text)
    text = " ".join(text.split())
    review = set()

    # 1. Duration goes first, so that 1/12 is never read as a dose
    durations = []
    for pattern, size in DURATIONS:
        found, text = _take(pattern, text)
        durations += [int(m.group(1)) * size for m in found]
    bad, text = _take(r"x *\d+ */ *\d+", text)  # for example "x 1/2"
    days = durations[0] if len(durations) == 1 and not bad else None

    # 2. Food
    foods = []
    for food, pattern in FOODS.items():
        found, text = _take(pattern, text)
        if found:
            foods.append(food)
    food = foods[0] if len(foods) == 1 else "any"
    if len(foods) > 1:
        review.add("food")

    # 3. Morning-noon-night patterns such as 1-0-1
    part = f"({NUMBER})"
    patterns, text = _take(f"{part}-{part}-{part}", text)
    schedules = [tuple(_value(n) for n in m.groups()) for m in patterns]

    # 4. Frequency words
    flags = []
    for word, flag in SPECIAL.items():
        found, text = _take(word, text)
        if found and flag not in flags:
            flags.append(flag)
    words = []
    for word, schedule in FREQUENCY.items():
        found, text = _take(word, text)
        words += [schedule] * len(found)

    # 5. Form words, then an optional count such as "2" or "1/2"
    _, text = _take(FORM_WORDS, text)
    counts, text = _take(NUMBER, text)
    count = _value(counts[0].group()) if counts else 1

    # 6. Build the schedule only if everything was understood
    schedules += words
    unclear = (
        text != ""                      # something is left over
        or len(schedules) != 1          # nothing, or two instructions
        or len(counts) > 1
        or (counts and not words)       # a count with no frequency word
        or bool(flags)                  # QID, SOS and Stat have no schedule
    )
    slots = (0, 0, 0)
    if not unclear:
        slots = tuple(n * count for n in schedules[0])
        if not all(_valid_dose(n) for n in slots) or not any(slots):
            slots, unclear = (0, 0, 0), True
    slots = tuple(int(n) if n == int(n) else n for n in slots)

    # 7. Decide what the pharmacist has to check
    once_daily = words == [FREQUENCY["od"]]
    half = any(n != int(n) for n in slots)
    if unclear or once_daily or half:
        review.add("slots")
    if days is None and "sos" not in flags:
        review.add("days")

    parsed = {
        "slots": dict(zip(("morning", "noon", "night"), slots)),
        "food": food,
        "days": days,
        "as_needed": "sos" in flags,
        "flags": flags,
    }
    return parsed, [f for f in ("slots", "food", "days") if f in review]
