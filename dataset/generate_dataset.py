import json
import random
from pathlib import Path
from shorthand import draft_from_shorthand

random.seed(42)

# 40 common Indian medicines across dosage forms (no patient data)
DRUGS = [
    {"name": "Dolo 650", "form": "tablet"},
    {"name": "Augmentin 625 Duo", "form": "tablet"},
    {"name": "Azithral 500", "form": "tablet"},
    {"name": "Pan 40", "form": "tablet"},
    {"name": "Shelcal 500", "form": "tablet"},
    {"name": "Telma 40", "form": "tablet"},
    {"name": "Glycomet GP 1", "form": "tablet"},
    {"name": "Montair LC", "form": "tablet"},
    {"name": "Allegra 120", "form": "tablet"},
    {"name": "Ecosprin 75", "form": "tablet"},
    {"name": "Atorva 10", "form": "tablet"},
    {"name": "Limcee 500", "form": "tablet"},
    {"name": "Calpol 500", "form": "tablet"},
    {"name": "Combiflam", "form": "tablet"},
    {"name": "Sinarest", "form": "tablet"},
    {"name": "Rantac 150", "form": "tablet"},
    {"name": "Ciplox 500", "form": "tablet"},
    {"name": "Taxim O 200", "form": "tablet"},
    {"name": "Moxikind CV 625", "form": "tablet"},
    {"name": "Zerodol SP", "form": "tablet"},
    {"name": "Meftal Spas", "form": "tablet"},
    {"name": "Ondem 4", "form": "tablet"},
    {"name": "Pantop DSR", "form": "capsule"},
    {"name": "Becosules Z", "form": "capsule"},
    {"name": "Omez 20", "form": "capsule"},
    {"name": "Evion 400", "form": "capsule"},
    {"name": "Autrin", "form": "capsule"},
    {"name": "Itraconazole 100", "form": "capsule"},
    {"name": "Ascoril LS", "form": "syrup"},
    {"name": "Benadryl", "form": "syrup"},
    {"name": "Cremaffin Plus", "form": "syrup"},
    {"name": "Sucralfate Suspension", "form": "syrup"},
    {"name": "Digene Gel", "form": "syrup"},
    {"name": "Anovate", "form": "cream"},
    {"name": "Soframycin", "form": "cream"},
    {"name": "Candid B", "form": "cream"},
    {"name": "Refresh Tears", "form": "drops"},
    {"name": "Moxifloxacin Eye Drops", "form": "drops"},
    {"name": "Asthalin Inhaler", "form": "inhaler"},
    {"name": "Foracort 200", "form": "inhaler"},
]

# Split 80/20 by drug name so eval tests unseen medicines
random.shuffle(DRUGS)
TRAIN_DRUGS = DRUGS[:32]
EVAL_DRUGS = DRUGS[32:]

CLEAN_CODES = [
    ("1-0-0", (1.0, 0.0, 0.0)),
    ("0-1-0", (0.0, 1.0, 0.0)),
    ("0-0-1", (0.0, 0.0, 1.0)),
    ("1-0-1", (1.0, 0.0, 1.0)),
    ("1-1-0", (1.0, 1.0, 0.0)),
    ("1-1-1", (1.0, 1.0, 1.0)),
    ("1-0-1/2", (1.0, 0.0, 0.5)),
    ("OD", (1.0, 0.0, 0.0)),
    ("BD", (1.0, 0.0, 1.0)),
    ("TDS", (1.0, 1.0, 1.0)),
    ("HS", (0.0, 0.0, 1.0)),
]

FOOD_CODES = [("AC", "before_food"), ("PC", "after_food"), ("BF", "before_food"), ("AF", "after_food")]

SYSTEM_PROMPT = (
    "You are Chitra Rx's prescription safety validator. Compare raw_ocr_line, "
    "gemini_extraction, and shorthand_draft. Output valid MedicinePlan JSON only. "
    "Never guess unclear doses—set unclear fields to null and needs_review to true."
)


def build_example(drug_pool: list[dict]) -> dict:
    drug = random.choice(drug_pool)
    name, form = drug["name"], drug["form"]
    scenario = random.choices(
        ["clean", "conflict", "missing_freq", "missing_days", "ocr_typo", "non_oral_or_mismatch"],
        weights=[0.40, 0.18, 0.14, 0.10, 0.10, 0.08],
    )[0]

    code, (m, n, ni) = random.choice(CLEAN_CODES)
    food_code, food_val = random.choice(FOOD_CODES)
    days = random.choice([3, 5, 7, 10, 14])
    prefix = {"tablet": "Tab", "capsule": "Cap", "syrup": "Syp"}.get(form, "")

    # Force non-oral forms into the non_oral_or_mismatch branch
    if form in ("syrup", "cream", "drops", "inhaler") and scenario == "clean":
        scenario = "non_oral_or_mismatch"

    if scenario == "clean":
        raw = f"{prefix} {name} {code} {food_code} x {days}d".strip()
        gemini = {"drug_name": name, "form": form, "frequency_code": code, "food_code": food_code, "days": days}
        draft = draft_from_shorthand(name, form, code, food_code, days).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": m,
            "noon": n,
            "night": ni,
            "meal": food_val,
            "days": days,
            "needs_review": False,
            "review_reason": "",
        }

    elif scenario == "conflict":
        # Raw line and Gemini disagree on schedule -> must escalate to pharmacist
        wrong_code, _ = random.choice([c for c in CLEAN_CODES if c[1] != (m, n, ni)])
        raw = f"{prefix} {name} {code} {food_code} x {days}d".strip()
        gemini = {"drug_name": name, "form": form, "frequency_code": wrong_code, "food_code": food_code, "days": days}
        draft = draft_from_shorthand(name, form, wrong_code, food_code, days).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": None,
            "noon": None,
            "night": None,
            "meal": food_val,
            "days": days,
            "needs_review": True,
            "review_reason": f"Schedule conflict: raw text has '{code}' but extracted '{wrong_code}'",
        }

    elif scenario == "missing_freq":
        raw = f"{prefix} {name} {food_code} x {days}d".strip()
        gemini = {"drug_name": name, "form": form, "frequency_code": None, "food_code": food_code, "days": days}
        draft = draft_from_shorthand(name, form, None, food_code, days).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": None,
            "noon": None,
            "night": None,
            "meal": food_val,
            "days": days,
            "needs_review": True,
            "review_reason": "Missing frequency; pharmacist must confirm timing",
        }

    elif scenario == "missing_days":
        raw = f"{prefix} {name} {code} {food_code}".strip()
        gemini = {"drug_name": name, "form": form, "frequency_code": code, "food_code": food_code, "days": None}
        draft = draft_from_shorthand(name, form, code, food_code, None).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": m,
            "noon": n,
            "night": ni,
            "meal": food_val,
            "days": None,
            "needs_review": True,
            "review_reason": "Missing duration (days)",
        }

    elif scenario == "ocr_typo":
        # Unambiguous VLM character swap like 1-o-1 instead of 1-0-1 -> safe to normalize
        noisy_code = code.replace("0", "o")
        raw = f"{prefix} {name} {noisy_code} {food_code} x {days}d".strip()
        gemini = {"drug_name": name, "form": form, "frequency_code": noisy_code, "food_code": food_code, "days": days}
        draft = draft_from_shorthand(name, form, noisy_code, food_code, days).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": m,
            "noon": n,
            "night": ni,
            "meal": food_val,
            "days": days,
            "needs_review": False,
            "review_reason": "",
        }

    else:  # non_oral_or_mismatch
        if form == "syrup":
            raw = f"Syp {name} 5ml {code} {food_code} x {days}d"
            reason = "Liquid syrup dosing requires pharmacist confirmation"
        elif form in ("cream", "drops", "inhaler"):
            raw = f"{name} use {code} x {days}d"
            reason = f"Non-oral form ({form}) cannot use oral pill-count dots"
        else:
            raw = f"{prefix} {name} SOS for pain"
            reason = "As-needed (SOS) schedule requires pharmacist setup"

        gemini = {"drug_name": name, "form": form, "frequency_code": code, "food_code": food_code, "days": days}
        draft = draft_from_shorthand(name, form, code, food_code, days).model_dump()
        expected = {
            "drug_name": name,
            "form": form,
            "morning": None,
            "noon": None,
            "night": None,
            "meal": food_val if form == "syrup" else None,
            "days": days,
            "needs_review": True,
            "review_reason": reason,
        }

    user_payload = {
        "raw_ocr_line": raw,
        "gemini_extraction": gemini,
        "shorthand_draft": draft,
    }

    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(user_payload)},
            {"role": "assistant", "content": json.dumps(expected)},
        ]
    }


def write_jsonl(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    train_rows = [build_example(TRAIN_DRUGS) for _ in range(1500)]
    eval_rows = [build_example(EVAL_DRUGS) for _ in range(300)]

    write_jsonl(Path("train.jsonl"), train_rows)
    write_jsonl(Path("eval.jsonl"), eval_rows)
    print(f"Generated {len(train_rows)} training rows -> train.jsonl")
    print(f"Generated {len(eval_rows)} evaluation rows -> eval.jsonl")
