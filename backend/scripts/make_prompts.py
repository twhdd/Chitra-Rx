"""Writes the fixed spoken prompts as MP3 files for the front end.

Run from the backend folder:   python scripts/make_prompts.py
Needs backend/.env. Skips files that exist; pass --force to make them again.
"""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")

from app.voice import PROMPTS, _audio_bytes  # noqa: E402

OUT = BACKEND.parent / "frontend" / "public" / "prompts"
# Only ids the front end plays. The ones used by make_clips stay in backend/data/audio.
SKIP = {"ask_pharmacist", "example"}


def main(force: bool = False) -> None:
    failed = []
    for prompt_id, texts in PROMPTS.items():
        if prompt_id in SKIP:
            continue
        for language, text in texts.items():
            path = OUT / language / f"{prompt_id}.mp3"
            if path.exists() and not force:
                continue
            audio = _audio_bytes(text, language)
            if audio is None:
                failed.append(f"{language}/{prompt_id}")
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
            print("made", path.relative_to(BACKEND.parent))
    if failed:
        print("FAILED:", ", ".join(failed))
        sys.exit(1)


if __name__ == "__main__":
    main("--force" in sys.argv)
