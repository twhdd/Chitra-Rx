# OCR Fallback, Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When Gemini cannot read a pharmacist's prescription photo, read it locally with RapidOCR, split the text into medicines with rules, and give the pharmacist a Verify screen with every field flagged and a banner saying a backup reader was used.

**Architecture:** `/extract` tries Gemini first. On `ExtractionError` or an empty result for a pharmacist upload, it calls a new fallback that OCRs the image (`ocr.py`), splits lines into raw medicine dicts shaped like Gemini's (`fallback.py`), runs them through the existing `review_extraction` (the parser stays the authority), then forces all five review paths on every drug and stamps a marker in `notes`. Verify shows a banner when the marker is present.

**Tech Stack:** FastAPI, RapidOCR (onnxruntime), Pillow, pytest; React 19 + TypeScript, `node --test`, Playwright.

**Spec:** `docs/plans/07_ocr_fallback_design.md` (phase 1 only; Qwen segmentation is phase 2 and is not built here).

## Global Constraints

- API contract v2.0.0 is closed: no new endpoint, no new response field. The marker goes in the existing per-drug `notes` string.
- Marker text, exactly: `Read by the backup reader. Check against the photo.`
- Pharmacist uploads only. Patient uploads keep today's 502 with no `extraction_id`.
- Every drug from the fallback has all of `name`, `form`, `slots`, `food`, `days` in `needs_review`.
- The shorthand parser stays authoritative for slots, food and days. The splitter never produces a number.
- OCR error messages and logs never contain prescription text or image bytes.
- Local only: no image leaves the machine in the fallback.
- Files stay under about 800 lines; immutable updates; no `console.log` or debug prints.
- `DEMO_MODE=1` behaviour is unchanged.
- The commit step in each task runs only once the owner has said to commit.

## Review Focus

- Gemini returns zero drugs with no error: the fallback must still run (this is not an exception path).
- OCR finds text but no medicine line: the pharmacist gets today's 502 with an `extraction_id` and can type by hand, never an empty "success".
- The marker must not reach a confirmed plan's `notes` or the printed Marker Key.
- A 10 MiB photo (about 5000 px wide) must not stall `/extract`: OCR input is downscaled and OCR runs once.
- A medicine name on one line and its instruction on the next must pair up, not become a nameless drug.

---

### Task 1: OCR wrapper

**Files:**
- Create: `backend/app/ocr.py`
- Create: `backend/tests/test_ocr.py`
- Modify: `backend/requirements.txt` (add the RapidOCR package; check on PyPI whether the current package is `rapidocr` or `rapidocr-onnxruntime` and which call API it has, then adapt `_engine` only)

**Interfaces:**
- Produces: `class OcrError(Exception)`; `def read_lines(image_bytes: bytes) -> list[str]` (top-to-bottom text lines, each with confidence at least `MIN_SCORE = 0.5`, image downscaled so its longest side is at most `MAX_SIDE = 2000` px before OCR; raises `OcrError` with a generic message on any engine or decode failure); `def _engine()` (cached, lazily imports and builds the RapidOCR engine; tests replace it).

- [ ] **Step 1: Write failing tests in `backend/tests/test_ocr.py`.** Build tiny PNGs with Pillow in the test. Cases:
  - `test_lines_come_back_top_to_bottom_and_low_scores_are_dropped`: fake engine returns `(box, text, score)` items out of order, one with score 0.2; assert order by box top-left y and the 0.2 one missing.
  - `test_large_image_is_downscaled_before_ocr`: fake engine records the size of the array or bytes it receives; give it a 5000x3000 image; assert the longest side received is at most 2000.
  - `test_engine_failure_becomes_ocr_error_without_text`: engine raises `RuntimeError("Tab Dolo secret")`; assert `OcrError` raised and `"secret"` not in `str(error)`.
  - `test_undecodable_bytes_are_an_ocr_error`.
  - `test_empty_result_is_an_empty_list`: engine returns `None` or `[]`; assert `[]`.
- [ ] **Step 2: Run** `cd backend && ..\.venv\Scripts\python -m pytest tests/test_ocr.py -v`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `ocr.py`** to the interface above. Decode and downscale with Pillow (`Image.thumbnail`, convert to RGB), pass the result to the engine, sort by the top y of each box, keep text with score at least `MIN_SCORE`. Catch every exception from decode or engine and raise `OcrError("The backup reader could not read the image.")` from the original.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Install and smoke-test.** `..\.venv\Scripts\pip install -r backend\requirements.txt`, then `..\.venv\Scripts\python -c "from app import ocr; print(ocr.read_lines(open('fixtures/demo_images/demo_pharmacist.png','rb').read())[:5])"` from `backend/`. Expected: a list of text lines from the demo prescription (not empty).
- [ ] **Step 6: Commit** (only once the owner says to).

---

### Task 2: Rule-based medicine splitter and forced review

**Files:**
- Create: `backend/app/fallback.py`
- Create: `backend/tests/test_fallback.py`

**Interfaces:**
- Consumes: `ocr.read_lines`, `ocr.OcrError` (Task 1); `review.review_extraction(raw_drugs: list[dict]) -> tuple[list[dict], list[str]]`; `shorthand.FREQUENCY`, `shorthand.SPECIAL`, `shorthand.FORM_WORDS`.
- Produces:
  - `BACKUP_READER_NOTE: str` equal to the marker text in Global Constraints.
  - `def split_medicines(lines: list[str]) -> list[dict]`: raw dicts with exactly the keys Gemini's `to_raw` produces (`name, strength, form, sig_text, slots, food, days, as_needed, flags, notes, confidence`), where `slots`, `food`, `days` are `None`, `as_needed` is `False`, `flags` is `[]`, `confidence` is all zeros (`name, slots, food, days`), `notes` is `BACKUP_READER_NOTE`.
  - `def read_prescription(image_bytes: bytes) -> tuple[list[dict], list[str]]`: returns `(drugs, needs_review)` after `review_extraction`, with all five paths (`drugs[i].name|form|slots|food|days`) present for every drug and `notes` starting with the marker. Raises `ocr.OcrError` if OCR fails, and `NoMedicinesFound` (new `Exception` subclass defined here) if no medicine line is found.

- [ ] **Step 1: Write failing tests in `backend/tests/test_fallback.py`** (monkeypatch `fallback.ocr.read_lines`):
  - `test_form_word_line_becomes_a_drug`: `["Tab Dolo 650 1-0-1 AC x 5d"]` gives one drug with `name == "Dolo 650"`, `form == "tablet"`, `sig_text == "1-0-1 AC x 5d"`.
  - `test_strength_with_unit_is_split_from_the_name`: `["Cap Omez 20 mg OD x 7d"]` gives `name == "Omez"`, `strength == "20 mg"`.
  - `test_line_without_form_word_but_with_a_dose_token_is_a_drug`: `["Pantop DSR BD x 5d"]` is one drug.
  - `test_plain_text_lines_are_ignored`: `["Dr. A Kumar", "Date: 12/03/2026", "Tab Dolo 650 1-0-1 x 5d"]` gives one drug.
  - `test_instruction_on_the_next_line_pairs_with_the_name`: `["Tab Dolo 650", "1-0-1 AC x 5d"]` gives one drug with that name and `sig_text == "1-0-1 AC x 5d"`.
  - `test_no_medicine_lines_raises_no_medicines_found`.
  - `test_every_drug_is_fully_flagged_and_marked`: through `read_prescription`, for two drugs assert `needs_review` contains all five paths for index 0 and 1, and each `drugs[i]["notes"]` starts with `BACKUP_READER_NOTE`.
  - `test_the_parser_sets_the_schedule_not_the_splitter`: `"Tab X 1-0-1 AC x 5d"` ends with `slots == {"morning":1,"noon":0,"night":1}`, `food == "before"`, `days == 5`, and `split_medicines` itself returned `slots is None`.
  - `test_ocr_error_propagates_unchanged`: assert `read_prescription` lets `OcrError` propagate.
- [ ] **Step 2: Run** `..\.venv\Scripts\python -m pytest tests/test_fallback.py -v` from `backend/`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `split_medicines`.** A line is a medicine line if it starts with a form word (`FORM_WORDS` plus `syp|syrup|inj|inhaler|cream|oint`) or contains a dose token (a `N-N-N` pattern, a `FREQUENCY` or `SPECIAL` word, or `x N d` style duration). Name is the text after the form word up to the first dose token, with an explicit `\d+(\.\d+)? ?(mg|mcg|g|ml|iu)` token moved to `strength`; `sig_text` is everything from the first dose token. Map form words to the contract's `Form` values via `models.Form`; leave `form = None` when unrecognised. A line with a dose token and no name attaches to the previous medicine when that one has no `sig_text`.
- [ ] **Step 4: Implement `read_prescription`:** `ocr.read_lines` then `split_medicines`, raise `NoMedicinesFound` on an empty result, call `review_extraction`, then for each drug add all five `drugs[i].field` paths (unique, in `FIELD_ORDER` order from `review.py`) to `needs_review`. The marker is already in each raw `notes`, so confirm `review_extraction` keeps `notes` (it does: `raw.get("notes")`).
- [ ] **Step 5: Run** the same command. Expected: PASS.
- [ ] **Step 6: Commit** (only once the owner says to).

---

### Task 3: Wire the fallback into `POST /extract`

**Files:**
- Modify: `backend/app/main.py` (the `extract_prescription` function)
- Create: `backend/tests/test_extract_fallback.py`
- Create: `docs/OCR_FALLBACK.md` (what it does, the marker, pharmacist-only, handwriting caveat, how to run the live test)

**Interfaces:**
- Consumes: `fallback.read_prescription`, `fallback.NoMedicinesFound`, `ocr.OcrError`; existing `extract`, `ExtractionError`, `review_extraction`, `store.put_extraction`.
- Produces: no new public names. Behaviour: for `source == "pharmacist_upload"`, when `extract` raises `ExtractionError` or returns an empty list, call `read_prescription` in the threadpool; on success respond 200 with its drugs and `needs_review`; on `OcrError` or `NoMedicinesFound` respond with today's 502 body including `extraction_id`. For `patient_upload`, today's behaviour is unchanged (502 on error; an empty result stays a 200 with no drugs).

- [ ] **Step 1: Write failing tests in `backend/tests/test_extract_fallback.py`**, using the `client` fixture, `monkeypatch.setattr(main, "extract", ...)` and `monkeypatch.setattr(main.fallback, "read_prescription", ...)`; post a multipart upload like `tests/test_contract_api.py` does (copy its helper rather than inventing one):
  - `test_gemini_error_uses_the_fallback_for_a_pharmacist`: assert 200, `assert_matches("ExtractionResponse", body)`, every drug `notes` starts with the marker, and `body["source"] == "pharmacist_upload"`.
  - `test_gemini_empty_result_uses_the_fallback`: `extract` returns `[]`; assert the fallback ran and the response has its drugs.
  - `test_gemini_success_does_not_call_the_fallback`: fallback stub records calls; assert zero.
  - `test_fallback_with_no_medicines_is_a_502_with_extraction_id`: stub raises `NoMedicinesFound`; assert 502 and `"extraction_id" in body`.
  - `test_ocr_error_is_a_502_with_extraction_id`: stub raises `OcrError`; same assertions, and the response text contains none of the fake OCR text.
  - `test_patient_upload_never_uses_the_fallback`: `extract` raises; assert 502, `"extraction_id" not in body`, fallback stub not called.
  - `test_demo_mode_never_uses_the_fallback`.
- [ ] **Step 2: Run** `..\.venv\Scripts\python -m pytest tests/test_extract_fallback.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement in `main.py`.** Import `fallback` and `ocr`. Restructure the non-demo branch so a pharmacist upload that gets `ExtractionError` or no drugs tries `read_prescription` once; catch `(ocr.OcrError, fallback.NoMedicinesFound)` and return the existing 502 path. Log `logger.warning("Gemini could not read the image; using the backup reader.")` with no prescription text.
- [ ] **Step 4: Run** the full backend suite `..\.venv\Scripts\python -m pytest -q` from `backend/`. Expected: all pass, with the previous 277 passed and 2 skipped plus the new tests.
- [ ] **Step 5: Add the opt-in live test** `backend/tests/test_ocr_live.py`: skipped unless `OCR_LIVE=1`; reads `fixtures/demo_images/demo_pharmacist.png` through `fallback.read_prescription` and asserts at least one drug and that all five review paths are present. Run it once with `$env:OCR_LIVE="1"` and record the result in `docs/OCR_FALLBACK.md`, including what it found or missed.
- [ ] **Step 6: Write `docs/OCR_FALLBACK.md`.**
- [ ] **Step 7: Commit** (only once the owner says to).

---

### Task 4: Verify banner and marker hygiene

**Files:**
- Modify: `frontend/src/screens/verifyModel.ts` (add `BACKUP_READER_NOTE`, `usedBackupReader`, and strip the marker in `buildInitialRows`)
- Modify: `frontend/src/screens/Verify.tsx` (render the banner)
- Create: `frontend/tests/verifyModel.unit.ts`; add it to the `test` script in `frontend/package.json`
- Create: `frontend/tests/backup-reader.spec.ts` (Playwright)

**Interfaces:**
- Consumes: `ExtractionResult` (alias of `Extraction`) with `drugs: ExtractedDrug[]` and `ExtractedDrug.notes: string`.
- Produces: `export const BACKUP_READER_NOTE: string` (same text as the backend); `export function usedBackupReader(drugs: readonly { notes: string }[]): boolean` (true when any `notes` starts with the marker); `buildInitialRows` returns rows whose `notes` have the marker removed (trimmed), so it never reaches `POST /plan` or the Marker Key.

- [ ] **Step 1: Write failing tests in `tests/verifyModel.unit.ts`:**
  - `usedBackupReader` is true for one drug with the marker, false for none, false for notes that merely contain the text later in the string.
  - `buildInitialRows` on an extraction whose drug notes are the marker plus ` Take with water` yields a row with `notes === "Take with water"`; with only the marker yields `""`.
- [ ] **Step 2: Run** `npm test` from `frontend/`. Expected: FAIL.
- [ ] **Step 3: Implement the helpers** in `verifyModel.ts` (immutable: return new objects).
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Render the banner in `Verify.tsx`** right after the existing safety banner, as `<div className="error-box" role="status">` with text "This photo was read by the backup reader. Check every field against the photo." shown only when `usedBackupReader(state.extraction.drugs)`. Reuse existing classes; no new CSS unless needed (then add to `src/styles/verify.css`).
- [ ] **Step 6: Write `tests/backup-reader.spec.ts`:** copy the mocking approach of the last test in `tests/no-text.spec.ts` ("pharmacist workflow blocks QID/STAT"). One test where the mocked `/api/extract` returns a drug whose `notes` has the marker: assert the banner text is visible and that the `/api/plan` request body (after confirming and submitting as that test does) has `notes` without the marker. One test without the marker: assert the banner is absent.
- [ ] **Step 7: Verify.** From `frontend/`: `npx tsc -b`, `npm test`, `npm run build`, then `npx playwright test`. Expected: all pass (build before Playwright, because it serves `dist/`). Run `npx oxlint` and confirm no new warnings beyond the 3 existing ones.
- [ ] **Step 8: Look at it.** Start both servers, upload with Gemini disabled (unset `GEMINI_API_KEY` in `backend\.env`), and confirm the Verify screen shows the banner and all fields flagged. Screenshot it for the owner.
- [ ] **Step 9: Commit** (only once the owner says to).

---

## Self-review

- **Spec coverage:** trigger on error or empty (Task 3); RapidOCR local (Task 1); line splitter with next-line pairing (Task 2); parser authority (Task 2 test); all five paths forced and marker in `notes` (Task 2); pharmacist only, patient keeps 502 (Task 3); 502 with `extraction_id` when OCR finds nothing (Task 3); Verify banner (Task 4); tests with OCR mocked plus one live opt-in fixture (Tasks 1 to 4). Phase 2 (Qwen segmentation) is deliberately absent.
- **Type consistency:** `read_lines`, `OcrError`, `split_medicines`, `read_prescription`, `NoMedicinesFound`, `BACKUP_READER_NOTE` and `usedBackupReader` are named the same wherever they appear.
- **Proportion:** four tasks, signatures and test names only; bodies are left to the implementer.
