# Chitra Rx: run guide and demo script

How to run the merged backend + frontend on one Windows laptop, check it yourself, then present it.
All commands are PowerShell, run from the repository root unless stated.

## 1. One-time setup

You need Python 3.12+ and Node 20+ (tested with Python 3.14 and Node 24).

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend\requirements.txt pillow
cd frontend; npm ci; cd ..
```

Create `backend\.env` (git-ignored, never commit it). Use `backend\.env.example` as the template:

```
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_TA=...
ELEVENLABS_VOICE_HI=...
ELEVENLABS_VOICE_EN=...
ELEVENLABS_MODEL=eleven_multilingual_v2
DEMO_MODE=0
LOCAL_QWEN_ENABLED=1
```

`LOCAL_QWEN_ENABLED=1` needs the local model ([LOCAL_QWEN.md](LOCAL_QWEN.md)); use `0` without it.

`GEMINI_MODEL` must be a model your key can use: `gemini-2.5-flash` is retired for new keys.
Keys that have been pasted into chat or a document should be rotated before a public demo.

## 2. Pick a run mode

| | **Live** (real Gemini + ElevenLabs) | **Offline demo** (saved responses) |
|---|---|---|
| Needs internet and keys | yes | reading needs neither; audio clips are generated on first use, so play them once beforehand |
| Which image | any clear prescription photo | only the two files in `backend\fixtures\demo_images\`, **unchanged** |
| `backend\.env` | `DEMO_MODE=0` | `DEMO_MODE=1` |
| Frontend flag | none | `VITE_DEMO_MODE=1` |

**For the presentation, use the offline demo**: it is repeatable and does not depend on the network. In live mode the
demo images never write "tab" or "cap", so Gemini leaves every **form** empty and the pharmacist must pick it
(Tablet) in Verify before generating the plan. That is correct safety behaviour, but slower on stage. Gemini can also
answer 503 when busy: the app then shows an error and you can retry.

Offline demo finds its answer by the SHA-256 of the exact file bytes. The frontend normally re-encodes photos to JPEG,
which would change the bytes and return 404, so `VITE_DEMO_MODE=1` sends the original file untouched.

## 3. Start it (three terminals; two with `LOCAL_QWEN_ENABLED=0`)

Terminal 1, local Qwen (port 8080). Start it first and wait for `listening on http://127.0.0.1:8080`:

```powershell
C:\chitra-llm\start-chitra-llm.ps1
```

It only takes part in live mode: demo mode returns saved answers and never calls it. If it is not running, the app
works without the second check and only the backend log says so.

Terminal 2, backend (port 8000):

```powershell
cd backend
..\.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

Terminal 3, frontend (Vite dev server, proxies `/api` to port 8000):

```powershell
cd frontend
npm run dev
```

For the offline demo use `$env:VITE_DEMO_MODE="1"; npm run dev` in terminal 3 and `DEMO_MODE=1` in `backend\.env`
(restart the backend after editing `.env`). Open the address Vite prints (normally http://localhost:5173).

## 4. Check it works before presenting (2 minutes)

```powershell
cd backend; ..\.venv\Scripts\python -m pytest -q; cd ..    # 277 passed, 2 skipped; mocked, no model needed (run from backend\)
.\.venv\Scripts\python docs\contract\validate_contract.py   # contract validator, exit code 0
cd frontend; npm run build; npm test; npx playwright test   # build, 19 unit tests, 4 browser tests
```

Smoke test of the running backend (offline demo mode):

```powershell
curl.exe -s -F mode=pharmacist "-Fimage=@backend/fixtures/demo_images/demo_pharmacist.png;type=image/png" http://127.0.0.1:8000/extract
```

You should see five medicines and `"status":"unverified"`.

## 5. Demo script (about 5 minutes)

**Story:** the computer reads, a pharmacist verifies, and only then does the patient get a picture plan with spoken
instructions. A patient who photographs their own prescription never gets a plan, only a read-back that says it is unchecked.

### A. Pharmacist journey (Capture, Verify, Marker key, Patient plan)

1. Home, "Choose a workflow": press **Pharmacist**.
2. Capture: upload `demo_pharmacist.png`, press **Read prescription**.
3. Verify: point out what the safety rules did for the five medicines:
   - **Metformin** read cleanly (1-0-1, before food, 30 days).
   - **Atorvastatin** half tablet at night: flagged "Needs review" so the pharmacist confirms the half dose.
   - **Cetirizine SOS**: as-needed, so no fixed schedule; it gets its own "only when needed" clip.
   - **Amoxicillin `x ?`**: schedule kept, but days could not be read, so days is flagged.
   - **Cefalexin QID**: blocked, not supported in a picture plan. Remove it to continue. (Tampering is also refused by the
     server: renaming or blanking the instruction still returns 422.)
4. Confirm every flagged field, keep language **Tamil** (or choose Hindi/English), press **Generate & review marker key**.
5. "Match medicine packets": each medicine gets a colour + shape sticker. Continue to the patient plan.
6. Patient plan is wordless: sun/noon/moon columns with marker pictures. **Tap a picture to hear** the spoken instruction
   naming the sticker, dose, food and time.

### B. Patient journey (read-back only)

1. Home: press **Patient**, choose a language by tapping.
2. Upload `demo_patient.png`.
3. The app speaks what the computer read, says a pharmacist has not checked it, and tells the patient to consult a
   qualified pharmacist before taking any medicine. It stops there: **no plan, no dose instructions**.

### C. Safety points to say out loud

- A patient upload can never become a verified plan (the server returns 403).
- QID and STAT medicines cannot be smuggled into a plan, even by deleting or editing the instruction text.
- Anything the computer is unsure of is flagged and must be confirmed by a pharmacist; unreadable values stay empty, never guessed.
- Medicines with no safe spoken dose (injections, half capsules) get a clip that names the sticker and sends the patient to the pharmacist.
- This is an aid, not medical advice. Demo prescriptions are invented and labelled DEMO.

## 6. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Upload returns 404 in demo mode | The file changed. Use the original PNGs, and start the frontend with `VITE_DEMO_MODE=1`. |
| "The reading service could not read the image" | Gemini failed: wrong `GEMINI_MODEL`, bad key, or no internet. Test the key directly. |
| Plan works but nothing plays | ElevenLabs key, voice ID or internet problem. The plan still renders; clips are `null`. |
| Frontend shows network errors | Backend not running on port 8000, or you opened a different port than Vite printed. |
| Tamil or Hindi sounds wrong | All three voices may be the same ID. Give Tamil and Hindi their own `ELEVENLABS_VOICE_*`. |
| `.env` change ignored | Restart uvicorn; it reads `.env` at start. |

## 7. Known limits (say so if asked)

- Tamil and Hindi wording has not been reviewed by a fluent speaker, and the generated audio has not been listened to (SRS NFR-50).
- The A7 rule that also blocks by medicine name (C13) is stricter than Contract v1 and is awaiting approval.
- Extractions live in memory: restarting the backend invalidates open sessions (BE-05). Plans are saved as files in `backend\data`.
- There is no CORS or production reverse proxy: this setup relies on the Vite `/api` proxy (BE-06).
- No offline/PWA support for audio yet.
- The trained model is a second opinion only and can miss a wrong draft; see [LOCAL_QWEN.md](LOCAL_QWEN.md).
