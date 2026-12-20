# OCR fallback (the backup reader)

When Gemini cannot read a pharmacist's prescription photo, the backend reads it locally with RapidOCR so the pharmacist
still gets a filled-in Verify screen. Design: [plans/07_ocr_fallback_design.md](plans/07_ocr_fallback_design.md).
Phase 1 (this page) uses rules only. Phase 2 (Qwen segmentation) is not built.

```
/extract -> Gemini fails or finds no medicines -> RapidOCR (local) -> line splitter -> shorthand parser
         -> every field flagged, marker in notes -> pharmacist on Verify
```

## When it runs

- Pharmacist uploads only, and only when Gemini raises an error or returns no medicines.
- Patient uploads keep the 502. `DEMO_MODE=1` never uses it.
- If OCR fails or finds no medicine line, the response is the usual 502 with an `extraction_id`, so the pharmacist
  can type the medicines by hand.

## What it guarantees

- Every field of every medicine (`name`, `form`, `slots`, `food`, `days`) is in `needs_review`.
- Each medicine's `notes` starts with `Read by the backup reader. Check against the photo.` Verify shows a banner when
  it sees that, and strips it before the plan is made, so it never reaches the plan or the printed key.
- The splitter only cuts text into name, strength, form and instruction. The shorthand parser sets slots, food and days.
- OCR errors and logs never contain prescription text. The image never leaves the machine.

## Files

| What | Where |
|---|---|
| OCR wrapper (`read_lines`, `OcrError`; downscales to 2000 px, drops lines under 0.5 confidence) | `backend/app/ocr.py` |
| Splitter and forced review (`split_medicines`, `read_prescription`, `NoMedicinesFound`) | `backend/app/fallback.py` |
| Wiring | `backend/app/main.py`, `extract_prescription` |
| Tests | `test_ocr.py`, `test_fallback.py`, `test_extract_fallback.py`; opt-in `test_ocr_live.py` |

Packages: `rapidocr` and `onnxruntime` (`backend/requirements.txt`). The models ship inside the package.

## Limits

- Printed text only in practice. Handwriting will often not be read, and the pharmacist falls back to typing.
- A medicine line needs a form word (Tab, Cap, Syp...), a list number, or a dose pattern (`1-0-1`, `BD`, `x 5d`).
  Anything else is ignored. A line with only `SOS` or `QID` and none of those is ignored.
- A leading list number ("1. ") is dropped. The name is whatever sits between the form word and the instruction,
  so OCR typos in a name stay in the name. Nothing checks it against a medicine list.

## Live test

```powershell
cd backend
$env:OCR_LIVE="1"; ..\.venv\Scripts\python -m pytest tests\test_ocr_live.py -q; Remove-Item Env:OCR_LIVE
```

Result on 2026-12-20: passed in about 9 s. All five medicines on `demo_pharmacist.png` were found with the right
names and strengths. The parser gave the right schedule for the three it can schedule, and left the SOS and QID
medicines unscheduled, as for Gemini. This is one invented, cleanly printed prescription, not an accuracy measure.
