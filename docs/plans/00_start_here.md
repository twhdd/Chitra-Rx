# Team guide: start here

Everyone reads this page first, then their own guide. Build day is **Tue 15 Dec 2026**, 08:00 to 17:00 at VIT Chennai, with 8 hours of building. Times below (`0:00`, `3:00`) are hours from the start of the build.

| Person | Module | Guide |
|---|---|---|
| 1 | Front end: capture and verify screen | [01_frontend_verify.md](01_frontend_verify.md) |
| 2 | Front end: wordless plan | [02_frontend_plan.md](02_frontend_plan.md) |
| 3 | Backend: API, Gemini, storage | [03_backend_api.md](03_backend_api.md) |
| 4 | Backend: shorthand table and voice | [04_backend_rules_voice.md](04_backend_rules_voice.md) |
| 5 | Model training, numbers, slides | [05_model_training.md](05_model_training.md) |

This split replaces the roles table in section 7 of the [implementation plan](../02_Implementation_Plan.md).

## What we are building

One app with a role screen, two journeys and **one shared backend pipeline**.

- **Pharmacist Mode:** photo → reading → the pharmacist checks it → the patient gets a plan made of pictures and voice, with no text.
- **Patient Mode:** voice-guided language choice and photo → the same reading → spoken readback and warning. The reading stays unverified. A separate **predefined verified sample plan** then shows the patient experience.

```text
                 [Role screen]
      Pharmacist |          | Patient (language by ear, spoken capture)
                 v          v
           POST /extract   (shared; always "unverified")
                 |          |
        [Verify screen]   POST /readback -> warning      x  never POST /plan
                 |          |
           POST /plan     GET /demo/verified-plan  (predefined, not from the photo)
                 |          |
                 +--> wordless plan + dose audio <--+
```

## Six rules nobody breaks

1. The patient **plan** screen has **no text**: no letters, numbers, labelled buttons or tooltips.
2. **Never guess a dose.** Anything unclear is flagged, and is not spoken as a value in Patient Mode.
3. The **shorthand table** sets the schedule. The model only cross-checks, and the app must work without it.
4. **An unverified prescription never becomes an actionable plan.** Only the verify screen leads to `POST /plan`.
5. The **sample plan is never presented as the patient's own**, and the server, not the client, says what is verified.
6. No real patient data. Never commit `.env`. **The GitHub repo is public**, so a committed key is a leaked key.

## Words we use

| Term | Meaning |
|---|---|
| Unverified extraction | What `/extract` returned. Not checked by a pharmacist |
| Verified plan | Made by `/plan` from the verify screen (simulated verification, no login) |
| Verified sample plan | The predefined plan in `fixtures/verified_sample_plan.json` |
| Extraction readback | Audio of what the computer read. Not an instruction |
| Medication instruction audio | Dose sentences. Only for verified plans and the sample |
| Spoken prompts | Fixed guidance audio, including the warning and the sample notice |

## What exists today

Checked on 15 Dec, before the build. Everything else in these guides is **planned, not built**.

| Item | State |
|---|---|
| Vite React setup, routes, `api.ts` `extract()`, `Capture.tsx`, image resize and its unit test | In the working copy of branch `twhds-version-p1`, **not committed** |
| `Verify.tsx`, `MarkerKey.tsx`, plan screen | Placeholders only |
| Icon components, `Marker`, `sounds.ts`, icon gallery | On branch `p2-plan`, not merged |
| `dataset/shorthand.py`, `generate_dataset.py`, `train.jsonl`, `eval.jsonl` | On `main`. **Different medicine format from the contract below**, see "Open contradictions" |
| `backend/`, `fixtures/`, `schema.json`, role screen, Patient Mode, any audio | Not created |

## Before the build (tonight)

- [ ] Find out whether the team is shortlisted and what the rules say about code written before the day. Until you know, install tools, make accounts, sketch and read, but do not write app code.
- [ ] Install Git, Node.js (LTS), Python 3.11 or newer and a code editor.
- [ ] Clone the repo and read your guide to the end.
- [ ] Person 4: send the Tamil and Hindi reviewers the **new** sentences for Patient Mode (listed in your guide).
- [ ] Pick who is Person 1 to 5. Give seat 4 to your strongest programmer and seat 2 to your best eye for design.
- [ ] Charge laptops and phones. Bring a phone hotspot.

## Who owns which files

Only edit your own files. This avoids merge conflicts.

| Files | Owner |
|---|---|
| `schema.json` (all five agree on it) | Person 3 |
| `fixtures/` (sample JSON everyone builds against) | Person 3 |
| `backend/app/`: `main.py`, `extract.py`, `store.py`, `markers.py`, `models.py` | Person 3 |
| `fixtures/verified_sample_plan.json` | Person 3 (Person 4 generates its audio) |
| `backend/tests/test_api.py` | Person 3 |
| `backend/app/`: `shorthand.py`, `voice.py`, `prompts.json` | Person 4 |
| `backend/scripts/make_prompts.py`, `frontend/public/prompts/` (generated audio) | Person 4 |
| `backend/tests/`: `test_shorthand.py`, `test_voice.py` | Person 4 |
| `frontend/` setup, `App.tsx`, `types.ts`, `api.ts`, `prompts.ts` | Person 1 |
| `frontend/src/screens/`: `RoleSelect.tsx`, `Capture.tsx`, `Verify.tsx`, `MarkerKey.tsx`, `patient/PatientFlow.tsx` | Person 1 |
| `frontend/tests/`: `no-text.spec.ts`, `patient-flow.spec.ts` | Person 1 |
| `frontend/src/screens/Plan.tsx`, `IconGallery.tsx`, `components/icons/`, `sounds.ts` | Person 2 |
| `model/`, `dataset/` | Person 5 |

## The data contract (freeze this by 0:30)

One medicine schema for both modes. One medicine, as `/extract` returns it:

```json
{
  "name": "Metformin",
  "strength": "500 mg",
  "form": "tablet",
  "sig_text": "1 tab 1-0-1 AC x 1/12",
  "slots": { "morning": 1, "noon": 0, "night": 1 },
  "food": "before",
  "days": 30,
  "as_needed": false,
  "flags": [],
  "notes": "",
  "confidence": { "name": 0.97, "slots": 0.88, "food": 0.95, "days": 0.9 }
}
```

- `form`: `tablet`, `capsule`, `syrup`, `injection`, `drops` or `other`.
- `sig_text` is the dosing instruction exactly as written, **without** the drug name or strength. The shorthand table reads this.
- `flags`: any of `qid`, `sos`, `stat`.
- `food`: `before`, `after` or `any`.
- `days`: a whole number, or `null` if it could not be read.
- Which fields are required, optional or derived by the server: SRS Appendix A.
- Markers and audio exist only on plans and the sample, never on an extraction.

### Status and source

Set by the server only. They sit on the extraction or plan, not on each medicine.

| `status` | `source` | What it is | Can it be shown as a plan? |
|---|---|---|---|
| `unverified` | `pharmacist_upload` | Reading waiting on the verify screen | No |
| `unverified` | `patient_upload` | Patient Mode reading | **No, and `/plan` refuses it** |
| `verified` | `pharmacist_review` | Plan from `/plan` | Yes |
| `verified_demo` | `predefined_sample` | The sample plan | Yes, as an example only |

A `confirmed: true` sent by a client proves nothing and is rejected.

## The API (freeze this by 0:30)

The front end calls `/api/...`. The Vite dev server forwards that to the backend on port 8000 and removes `/api`, so there are no CORS problems.

| Call | Send | Get back |
|---|---|---|
| `POST /extract` | form fields `image`, `mode` (`pharmacist` or `patient`, required) | `{ "extraction_id", "status": "unverified", "source", "drugs", "needs_review" }` |
| `POST /readback` | `{ "extraction_id", "language" }` | `{ "status": "unverified", "source": "patient_upload", "language", "audio": "/audio/x.mp3" or null }` |
| `POST /plan` | `{ "extraction_id", "language", "drugs": [confirmed drugs] }` and nothing else | the plan (below) |
| `GET /plan/{plan_id}` | nothing | the plan |
| `GET /demo/verified-plan?language=ta` | the language only | the sample plan |

Refusals:

| Call | Case | Code |
|---|---|---|
| `/extract` | `mode` missing or unknown | 422 |
| `/readback` | extraction is not from `patient_upload` | 403 |
| `/readback` | unknown `extraction_id` | 422 |
| `/plan` | extraction is from `patient_upload` | 403 |
| `/plan` | unknown `extraction_id`, or any extra field (`status`, `source`, `confirmed`, `needs_review`) | 422 |

The server remembers each `extraction_id` in memory with its source and drugs. After a restart, photograph again. If Gemini fails for `mode=pharmacist`, the 502 response still carries an `extraction_id` so manual entry can go on to `/plan`.

This guard stops mistakes in our own app. It is **not** authentication: someone could upload with `mode=pharmacist`. Say so if asked.

A plan is `{ "plan_id", "status", "source", "language", "drugs" }`, where each drug also has:

```json
"marker_colour": "blue",
"marker_shape": "circle",
"audio": { "morning": "/audio/abc.mp3", "noon": null, "night": "/audio/def.mp3" }
```

`language` is `ta`, `hi` or `en`. The front end puts `/api` in front of audio paths too. The sample uses `plan_id: "demo-sample"` and is not available from `GET /plan/{plan_id}`.

**Markers, always in this order:** blue circle `#1F6FEB`, orange square `#E8710A`, black triangle `#111111`, yellow star `#F5C400`, pink diamond `#D63384`. Five medicines at most; a sixth is refused with a message on the pharmacist screen.

## Choices these guides assume

The team has not decided these. Change them at 0:00 if you disagree.

| Question | Assumed |
|---|---|
| Once daily (`OD`) | Morning, and the pharmacist must confirm |
| Half tablets | Always flagged |
| Reminders | Chimes inside the app only, no phone notifications |
| Hosting | One laptop plus a phone hotspot |
| Storage | JSON files first, Firebase if time |
| Low confidence | Below 0.8 is flagged |
| Languages | Build Tamil end to end first, then Hindi, then English |
| Spoken prompts and warning | Static MP3 files generated before use, in `frontend/public/prompts/{language}/` |
| Patient Mode plan | Only the predefined sample, never the patient's photo |

## Open contradictions (decide at 0:00)

| Conflict | Detail | Suggested |
|---|---|---|
| Two medicine formats | `dataset/shorthand.py` and the training files use flat `morning`/`noon`/`night`, `meal: before_food/after_food/anytime`, forms `cream` and `inhaler`, and `needs_review` as true/false. The contract uses `slots`, `food: before/after/any` and field paths | Keep this contract. Person 5 converts model output inside `model_predict()` |
| Review rules differ | `dataset/shorthand.py` accepts `OD` and `1-0-1/2` without review; the rules here flag both | Follow these rules |
| Other branches | `docs/model-label-rules` adds label rules to guide 05 and adds solo and sequential plans that describe the old one-mode flow | Merge the label rules; treat the two extra plans as outdated for Patient Mode |

## MVP and what to cut

**Must build:** role screen; Pharmacist Mode; Patient Mode in Tamil (language, spoken capture, shared extract, readback, warning, sample plan); `/plan` guard; wordless plan; dose audio; demo mode; boundary tests.

**Cut in this order:** Firebase → caregiver mock → reminder pulse → print button → English → Hindi → strength and days in the readback → live model hook.

**Deferred:** pharmacist login, remote verification, accounts, history, live caregiver tracking, notifications, network recovery, integrations, medical-device compliance.

**Never cut:** flagging, the verify gate, the `/plan` guard, the warning, the example notice, the fluent-speaker check.

## Checkpoints for the whole team

| Time | Must be true |
|---|---|
| 0:30 | Contract frozen, `fixtures/plan.json` and `fixtures/verified_sample_plan.json` committed, everyone's project runs |
| 3:00 | Photo → Gemini → JSON on screen, and a wordless plan drawn from the fixture. Training run started |
| 5:00 | Verify screen → real plan → voice plays. Sample route and `/plan` guard work. Tamil prompt clips in. Patient Mode screens reach the sample |
| 6:30 | Both journeys work, readback and warning play, no-text and boundary tests pass, demo mode works with Wi-Fi off, numbers written down. **Feature freeze** |
| 7:30 | Pitch rehearsed twice. The last 30 minutes are buffer |

If the happy path does not work by **3:00**, drop Hindi, the caregiver screen, Firebase and the model hook. If Pharmacist Mode does not work end to end by **5:00**, fix it before adding more to Patient Mode.

## Working together

- One branch per person: `p1-verify`, `p2-plan`, `p3-api`, `p4-rules`, `p5-model`.
- Commit small. Merge into `main` at 3:00, 5:00 and 6:30, one person at a time, then everyone pulls.
- Stuck for more than 20 minutes? Say so out loud.
- Be able to explain your own part to a judge. Read what any AI tool writes for you.

## Last 90 minutes (all five)

1. Run both journeys on the demo phone: Pharmacist Mode with 5 prepared prescriptions, Patient Mode with 2.
2. Turn Wi-Fi off and run them again in demo mode, choosing the saved image files.
3. Rehearse the 3-minute demo in section 8 of the plan. Person 1 drives, Person 5 presents numbers and says what is simulated.
4. No new features.
