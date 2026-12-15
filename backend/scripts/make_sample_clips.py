"""Makes the dose clips for the sample plan, so they exist before the demo.

Run from the backend folder:
    python scripts/make_sample_clips.py ../fixtures/verified_sample_plan.json --example

--example   put "This is an example." in front of each dose sentence
--lang ta   only that language (default: ta hi en)

Clips go to backend/data/audio/. Run it on the demo laptop, or copy that folder there.
"""
import argparse
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")

from app.voice import make_clips  # noqa: E402


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("sample", type=Path, help="path to verified_sample_plan.json")
    parser.add_argument("--example", action="store_true")
    parser.add_argument("--lang", action="append", choices=["ta", "hi", "en"])
    args = parser.parse_args(argv)

    plan = json.loads(args.sample.read_text(encoding="utf-8"))
    problems = 0
    for language in args.lang or ["ta", "hi", "en"]:
        for drug in plan["drugs"]:
            if not drug.get("marker_colour") or not drug.get("marker_shape"):
                print(f"SKIPPED {drug.get('name')}: no marker in the sample file")
                problems += 1
                continue
            clips = make_clips(drug, language, example=args.example)
            wanted = ["as_needed"] if drug.get("as_needed") else [
                s for s in ("morning", "noon", "night") if (drug.get("slots") or {}).get(s, 0) > 0]
            for slot in wanted:
                ok = bool(clips.get(slot))
                problems += not ok
                print(f"{'ok    ' if ok else 'FAILED'} {language} {drug.get('name')} {slot} {clips.get(slot) or ''}")
    print("all clips made" if not problems else f"{problems} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
