# Patient Mode: wordless plan instead of audio readback

**Status:** DRAFT, deferred. Not approved, not built. Revisit after the extraction model is improved.
**Written:** 2026-12-20, on branch `feature/local-qwen-integration`.

## Why deferred

The plan would be built from an unverified model reading with no pharmacist in the loop. Its safety depends almost entirely on extraction quality, so the model comes first. Do not start this until the extraction model is clearly better and its error rate on dose, frequency and form has been measured.

## Intent

Patient Mode today photographs a prescription, asks for a language, and plays an audio readback that says a pharmacist has not checked it. It builds no plan.

Proposed change: replace the audio readback with the same wordless picture plan that pharmacist-verified plans use, always accompanied by a warning that a pharmacist must verify it. The likely reason is that patients who cannot read, or cannot read English, get little from an audio summary, and a plan they can follow by pictures helps more.

## How it works today (findings, 2026-12-20)

- Backend: `POST /plan` returns 403 for any extraction whose source is `patient_upload` (`backend/app/main.py`, around line 160). Plans are `status: "verified"`, `source: "pharmacist_review"`. The patient path only has `POST /readback`.
- Frontend: `Plan.tsx` runs every response through `parseVerifiedPlan` and shows an error for anything that is not a verified pharmacist plan. `PatientMode.tsx` only plays readback audio.
- Tests: `frontend/tests/no-text.spec.ts` and `tests/plan.render.unit.ts` pin "patient-upload plan responses render no medicine cards" and the zero-text rule.
- The plan screen is a strict zero-text zone (no visible text, `<title>`, `title` attributes or pseudo-element content). Accessible names go in `aria-label` only.
- Extractions carry `needs_review` flags and per-field confidence. A pharmacist normally confirms flagged fields before a plan exists.

## Proposed design

1. Patient photographs the prescription and chooses a language, as now.
2. Backend returns a new kind of plan: `status: "unverified"`, `source: "patient_upload"`. It is a separate type so it can never be mistaken for a verified plan. The pharmacist flow and its 403 rule stay as they are.
3. The plan screen draws the same cards. A warning screen comes first, and a warning strip stays pinned at the top throughout. The warning is a pictogram (pharmacist icon plus a stop-hand), because text would break the zero-text rule. It is also spoken in the patient's language on load and on every replay.
4. Flagged medicines are shown, each with a "?" marker (decided 2026-12-20, see below). An uncertain field never looks like a confident one.
5. Qwen and the other checks may only flag items for review. They must never invent dosing values.

## Decision: flagged medicines are shown with a "?" marker (2026-12-20)

The owner chose to show flagged medicines with a "?" marker, not to leave them off. Reason: with the OCR fallback (`07_ocr_fallback_design.md`) every field is flagged, so leaving flagged medicines off would give an empty plan.

This is only defensible because a pharmacist check follows. Guards the design must include:

- An unverified plan looks different from a verified one (a different frame or colour), so the two cannot be mistaken for each other.
- The warning (pictogram plus spoken) replays on every visit, not only the first.
- A plan becomes "verified" only when a pharmacist confirms it.
- The "?" marker is a pictogram, not text, and it is marked on the specific uncertain field (dose, timing, food or days), not on the whole card.
- A medicine whose name could not be read at all still gets a card with "?" on the name slot, never a blank or a guessed name.
- A plan whose medicines came from the OCR fallback uses a stronger warning pictogram than a Gemini-read one. Pictograms for both need review with real users.

Still required before this can ship: the verify-afterwards flow (a pharmacist confirms a saved unverified plan and it becomes a normal verified plan), and the model measured on real prescriptions.

## Decisions still to make

- Whether the warning is purely pictogram and audio (the proposal), or the zero-text rule gets a deliberate exception.
- What "good enough" means for the model before this ships (for example a target error rate on dose, frequency and form).
- Whether a patient-built plan can be handed to a pharmacist to verify, turning it into a normal verified plan.

## Goals, non-goals, anti-goals

- Goal: a patient who cannot read gets a usable picture plan, clearly marked as unchecked.
- Non-goal: replacing pharmacist verification or removing the 403 on the pharmacist path.
- Anti-goal: any case where an unchecked plan looks verified, or a guessed dose is shown as fact.

## Work this would touch

- Backend: new unverified plan model and endpoint, voice clip for the warning in all three languages, tests.
- Frontend: `PatientMode.tsx` (go to the plan instead of readback), `Plan.tsx` and `parseVerifiedPlan` (accept the unverified kind, warning strip and screen), new warning pictogram, `planLabels.ts` (warning label in ta/hi/en, native-speaker review needed).
- Tests: rewrite the "patient plan renders no cards" tests to "renders cards, always with the warning, never without it", and add a test that a flagged field always renders its "?" marker and never looks like a confident field.
- Backend: the verify-afterwards flow (saved unverified plan, pharmacist confirm, new verified plan), and carrying the reader (Gemini or OCR fallback) per drug so the right warning is chosen.
- Zero-text zone: the "?" marker and the different warnings are pictograms with `aria-label` names in ta/hi/en (native-speaker review needed), and `tests/no-text.spec.ts` must still pass.

## Approaches

Not yet laid out for a choice. The only approach sketched is the one above (separate unverified plan type). Alternatives to weigh later: relaxing the existing verified-plan type with a warning flag (rejected for now: too easy to mistake for verified), or keeping readback audio and adding the plan beside it.
