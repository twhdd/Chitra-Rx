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

Photo of a prescription → the pharmacist checks it → the patient gets a plan made of pictures and voice, with no text.

## Five rules nobody breaks

1. The patient screen has **no text**: no letters, numbers, labelled buttons or tooltips.
2. **Never guess a dose.** Anything unclear is flagged for the pharmacist.
3. The **shorthand table** sets the schedule. The model only cross-checks, and the app must work without it.
4. Nothing reaches the patient before the pharmacist confirms it.
5. No real patient data. Never commit `.env`. **The GitHub repo is public**, so a committed key is a leaked key.

## Before the build (tonight)

- [ ] Find out whether the team is shortlisted and what the rules say about code written before the day. Until you know, install tools, make accounts, sketch and read, but do not write app code.
- [ ] Install Git, Node.js (LTS), Python 3.11 or newer and a code editor.
- [ ] Clone the repo and read your guide to the end.
- [ ] Pick who is Person 1 to 5. Give seat 4 to your strongest programmer and seat 2 to your best eye for design.
- [ ] Charge laptops and phones. Bring a phone hotspot.

## Who owns which files

Only edit your own files. This avoids merge conflicts.

| Files | Owner |
|---|---|
| `schema.json` (all five agree on it) | Person 3 |
| `fixtures/` (sample JSON everyone builds against) | Person 3 |
| `backend/app/`: `main.py`, `extract.py`, `store.py`, `markers.py`, `models.py` | Person 3 |
| `backend/tests/test_api.py` | Person 3 |
| `backend/app/`: `shorthand.py`, `voice.py` | Person 4 |
| `backend/tests/test_shorthand.py` | Person 4 |
| `frontend/` setup, `types.ts`, `api.ts` | Person 1 |
| `frontend/src/screens/`: `Capture.tsx`, `Verify.tsx`, `MarkerKey.tsx` | Person 1 |
| `frontend/tests/no-text.spec.ts` | Person 1 |
| `frontend/src/screens/Plan.tsx`, `components/icons/`, `sounds.ts` | Person 2 |
| `model/` | Person 5 |

## The data contract (freeze this by 0:30)

One medicine, as `/extract` returns it:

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
- `sig_text` and `flags` are new compared with the plan and SRS. Add them there after the event.

## The API (freeze this by 0:30)

The front end calls `/api/...`. The Vite dev server forwards that to the backend on port 8000 and removes `/api`, so there are no CORS problems.

| Call | Send | Get back |
|---|---|---|
| `POST /extract` | form field `image` | `{ "drugs": [...], "needs_review": ["drugs[0].slots"] }` |
| `POST /plan` | `{ "language": "ta", "drugs": [confirmed drugs] }` | the plan (below) |
| `GET /plan/{plan_id}` | nothing | the plan |

A plan is `{ "plan_id", "language", "drugs" }`, where each drug also has:

```json
"marker_colour": "blue",
"marker_shape": "circle",
"audio": { "morning": "/audio/abc.mp3", "noon": null, "night": "/audio/def.mp3" }
```

`language` is `ta`, `hi` or `en`. The front end puts `/api` in front of audio paths too.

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
| Languages | Build Tamil end to end first, then Hindi |

## Checkpoints for the whole team

| Time | Must be true |
|---|---|
| 0:30 | Contract frozen, `fixtures/plan.json` committed, everyone's project runs |
| 3:00 | Photo → Gemini → JSON on screen, and a wordless plan drawn from the fixture. Training run started |
| 5:00 | Verify screen → real plan → voice plays |
| 6:30 | No-text test passes, demo mode works with Wi-Fi off, accuracy numbers written down. **Feature freeze** |
| 7:30 | Pitch rehearsed twice. The last 30 minutes are buffer |

If the happy path does not work by **3:00**, drop Hindi, the caregiver screen, Firebase and the model hook.

## Working together

- One branch per person: `p1-verify`, `p2-plan`, `p3-api`, `p4-rules`, `p5-model`.
- Commit small. Merge into `main` at 3:00, 5:00 and 6:30, one person at a time, then everyone pulls.
- Stuck for more than 20 minutes? Say so out loud.
- Be able to explain your own part to a judge. Read what any AI tool writes for you.

## Last 90 minutes (all five)

1. Run the full flow on the demo phone with 5 prepared prescriptions.
2. Turn Wi-Fi off and run it again in demo mode.
3. Rehearse the 3-minute demo in section 8 of the plan. Person 1 drives, Person 5 presents numbers.
4. No new features.
