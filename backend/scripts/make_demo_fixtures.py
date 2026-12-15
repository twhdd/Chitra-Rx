"""Builds the demo prescription images and backend/fixtures/demo_responses.json (BE-04, FR-70).

Run from the backend folder:   python scripts/make_demo_fixtures.py        (needs Pillow, dev only)
Every image is plainly labelled DEMO, uses an invented patient and never a real prescription.
The registry is keyed by the SHA-256 of the exact PNG bytes, so use the files as they are: do not
resize, recompress or re-photograph them. Saved responses come from the canonical contract fixtures.
"""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT.parent / "fixtures"
OUT = ROOT / "fixtures" / "demo_images"

SCENARIOS = {
    "demo_pharmacist": ("prescription.json", "Pharmacist demo: five medicines, including SOS and QID"),
    "demo_patient": ("prescription_patient.json", "Patient demo: unclear lines the computer cannot read"),
}


def draw(title: str, drugs: list[dict], path: Path) -> bytes:
    image = Image.new("RGB", (900, 1200), "white")
    pen = ImageDraw.Draw(image)
    big, small = ImageFont.load_default(40), ImageFont.load_default(30)
    pen.rectangle((20, 20, 880, 140), outline="red", width=6)
    pen.text((40, 40), "DEMO - NOT A REAL PRESCRIPTION", fill="red", font=big)
    pen.text((40, 95), "Invented patient. For software demonstration only.", fill="red", font=small)
    pen.text((40, 180), "Patient: DEMO PATIENT", fill="black", font=small)
    pen.text((40, 225), title, fill="gray", font=small)
    y = 320
    for number, drug in enumerate(drugs, start=1):
        line = " ".join(filter(None, [f"{number}.", drug["name"], drug.get("strength"), drug.get("sig_text")]))
        pen.text((60, y), line, fill="black", font=big)
        y += 90
    image.save(path, format="PNG", optimize=False)
    return path.read_bytes()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    registry = {}
    for name, (fixture, title) in SCENARIOS.items():
        saved = json.loads((FIXTURES / fixture).read_text(encoding="utf-8"))
        data = draw(title, saved["drugs"], OUT / f"{name}.png")
        registry[hashlib.sha256(data).hexdigest()] = {"drugs": saved["drugs"], "needs_review": saved["needs_review"]}
        print(name, hashlib.sha256(data).hexdigest())
    (ROOT / "fixtures" / "demo_responses.json").write_text(
        json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
