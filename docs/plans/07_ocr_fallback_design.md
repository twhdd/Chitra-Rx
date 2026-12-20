# OCR fallback for the prescription reader

**Status:** Phase 1 built 2026-12-20 (see [../OCR_FALLBACK.md](../OCR_FALLBACK.md)), uncommitted. Phase 2 (Qwen segmentation) not built.
**Written:** 2026-12-20, on branch `feature/local-qwen-integration`.
**Size:** a project (backend, a model task, one frontend banner, tests). It has two phases because the model part needs new training data.

## Intent and why

When Gemini cannot read a prescription photo (API error, timeout, bad data, or no medicines), the backend today returns a 502, and the pharmacist types every medicine by hand. This adds a second reader that runs on the laptop, so the image stays local and the app keeps working during a Gemini outage.

The owner's direction, in their words: the OCR readings go to the model, the model reads them and structures them, so that a wordless plan can be made. Verify stays in the path.

## Goals, non-goals, anti-goals

- Goal: a Gemini failure in Pharmacist Mode still gives the pharmacist a pre-filled Verify screen, with every field flagged.
- Non-goal: a plan built without a pharmacist. The wordless plan is still made only after the pharmacist confirms on Verify (`POST /plan` unchanged). The deferred patient plan (`docs/plans/06_patient_wordless_plan.md`) is separate.
- Non-goal: Patient Mode. It keeps today's 502 and "ask a pharmacist" message (my call, see below).
- Anti-goal: the model inventing or guessing any dose, frequency, food or duration value. Anti-goal: an OCR-read result that looks as trustworthy as a Gemini one.

## Constraints

- The API contract v2.0.0 is closed: no new endpoint, no new response field. The marker for "read by the backup reader" therefore goes in the existing per-drug `notes` string (my call).
- Qwen must never invent dosing values (`docs/LOCAL_QWEN.md`). The shorthand parser stays the authority on slots, food and days.
- Qwen runs on one laptop GPU, one request at a time, 15 s timeout; the browser gives up on `/extract` after 60 s. Gemini failure plus OCR plus Qwen must fit inside that.
- The adapter was trained only to cross-check a reading. It has never seen raw OCR text, so the model step cannot ship until it is measured (phase 2).

## Approaches considered

1. Qwen structures everything (name, strength, form, schedule, food, days). Rejected: outside its training, and it would produce dose values.
2. Rules only: line splitter plus the existing parser, no model. Safe and works today, but cannot read messy layouts, and the owner wants the model in the loop.
3. **Chosen:** Qwen segments, the parser decides. Qwen only points at which pieces of the OCR text are the name, strength, form and instruction, by copying them out. The backend rejects any piece that is not an exact substring of the OCR text. The existing parser turns the copied instruction into the schedule, so the model never produces a number. Rules (approach 2) are the fallback when Qwen is down or its output is rejected.

## Design

Flow in `/extract`, pharmacist uploads only:

```
Gemini ok            -> unchanged
Gemini fails/empty   -> RapidOCR (local) -> text lines
                     -> segmenter: Qwen spans (phase 2) or rules (phase 1 and fallback)
                     -> each drug's fields copied from the text, sig_text verbatim
                     -> review_extraction (existing parser + checks)
                     -> every field forced into needs_review, confidence 0 or low
                     -> drug.notes starts with the backup-reader marker
                     -> response as normal; Verify shows a banner
OCR finds no text, or no medicine lines -> today's 502 with extraction_id (type by hand)
```

- OCR engine: RapidOCR (pip install, runs on onnxruntime, no separate binary). Printed text only is realistic; handwriting will often fail and fall through to the 502 (my call; Tesseract and EasyOCR rejected for the external install and for torch weight).
- Trigger: Gemini raises `ExtractionError`, or returns zero drugs.
- Line splitter (phase 1): a line is a medicine line if it starts with a form word (Tab, Cap, Syp, Inj and the like) or contains a known dose code. Name and strength come from the text before the dose code; everything after is `sig_text`.
- Model segmentation (phase 2): prompt gives the OCR lines and asks for JSON spans. Each span must match the source text exactly or the whole answer is discarded and rules run instead.
- Forced review: all of `name`, `form`, `slots`, `food`, `days` of every drug go into `needs_review`, regardless of what the parser says, so nothing from the backup reader is ever unflagged.
- Verify banner: when any drug's `notes` carries the marker, Verify shows one line at the top, "This photo was read by the backup reader. Check every field against the photo." The text is in the pharmacist screen, which allows text.

## Phases

1. **Backend plumbing with rules.** RapidOCR, line splitter, forced review, marker, banner, tests with the OCR mocked, plus one real printed fixture. Ships and is useful on its own.
2. **Model segmentation.** Build the span-extraction training rows (a few hundred, from the same generator, with realistic OCR noise), retrain or fine-tune, measure on a hand-labelled set of real printed prescriptions, then add the Qwen step behind a flag (`LOCAL_QWEN_SEGMENT=1`). Do not enable it until it beats the rules on that set.

## Parts of the how the owner decided

- Option 3 (Qwen segments, the parser decides).
- Verify stays in the path.

## Calls I made (please check)

- Backup reader marker lives in `notes`, not a new field, because the contract is closed.
- Pharmacist Mode only.
- RapidOCR as the engine.
- Fallback triggers on error or an empty result, not on low confidence.
- Phase 1 ships rules-only before the model step exists.

## Left to the builder

- Exact form-word and dose-code lists for the splitter (start from `shorthand.py`'s FREQUENCY and FORM_WORDS).
- Image preprocessing (resize, grayscale) if RapidOCR accuracy needs it.
- The 60 s time budget split between Gemini failure, OCR and Qwen.

## Tests

- Gemini error, timeout and empty result each trigger the fallback (OCR mocked).
- Every drug from the fallback has all five review paths and the marker in `notes`.
- A span that is not in the OCR text is rejected and rules run.
- Patient uploads still get the 502.
- OCR finding nothing returns the 502 with `extraction_id` for pharmacist uploads.
- Frontend: the banner shows only when the marker is present.
- Qwen never changes a value: the schedule comes from the parser in all cases.
