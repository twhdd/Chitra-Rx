# Person 3: API, Gemini and storage

Read [00_start_here.md](00_start_here.md) first.

**Your job:** the server. It reads the photo with Gemini, combines that with Person 4's rules, saves the plan and serves it.

**You receive:** `normalise()` and `make_clips()` from Person 4, `model_predict()` from Person 5.
**You give:** the API and the fixtures that both front end people build against.

## Learn tonight (about 1.5 hours)

- [FastAPI first steps](https://fastapi.tiangolo.com/tutorial/first-steps/) and file uploads.
- Pydantic models.
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output) with the `google-genai` package. Ignore tutorials that import `google.generativeai`; that is the old package.
- Create a Gemini API key, and check the model list for a current fast model that accepts images.

## Steps

### 1. Set up (0:00 to 0:30)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install fastapi uvicorn python-multipart google-genai python-dotenv requests pytest httpx
uvicorn app.main:app --reload --port 8000
```

`backend/.env` (never committed):

```text
GEMINI_API_KEY=
GEMINI_MODEL=
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_TA=
ELEVENLABS_VOICE_HI=
ELEVENLABS_VOICE_EN=
ELEVENLABS_MODEL=
DEMO_MODE=0
```

- [ ] Run `git status` and confirm `.env` is not listed.
- [ ] Commit `backend/.env.example` with the names and empty values.

### 2. Contract and fixtures (0:00 to 0:30, with everyone)

- [ ] `schema.json` from the contract in the start guide.
- [ ] `app/models.py`: `Slots`, `Drug`, `Extraction`, `PlanRequest`, `Plan`.
- [ ] `fixtures/prescription.json`: three drugs, one with a flagged field.
- [ ] `fixtures/plan.json`: the same three with markers, including one half dose, one 30-day course and one as-needed. Persons 1 and 2 depend on this, so commit it first.

### 3. Gemini extraction (0:30 to 2:00)

`app/extract.py`, function `extract(image_bytes: bytes) -> list[Drug]`.

```python
client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
response = client.models.generate_content(
    model=os.environ["GEMINI_MODEL"],
    contents=[types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"), PROMPT],
    config={"response_mime_type": "application/json", "response_schema": GeminiResult},
)
result = response.parsed
```

The prompt must say:

- Read only what is written. **Do not guess or complete** anything unreadable.
- Put the dosing instruction, copied exactly, in `sig_text`, without the drug name or strength.
- Use `null` for anything you cannot read.
- Give a confidence from 0 to 1 for name, slots, food and days.

- [ ] If parsing fails, retry once, then return HTTP 502 with a readable message.
- [ ] Test on 3 photos of handwritten mock prescriptions before moving on.

### 4. `/extract` and `needs_review` (2:00 to 3:00)

For each drug from Gemini:

1. `parsed, review = normalise(drug)` (Person 4). The table's `slots`, `food`, `days`, `as_needed` and `flags` **replace** Gemini's.
2. If Gemini's `slots`, `food` or `days` differ from the table's, add that field to `review`.
3. Add any field with confidence below 0.8.
4. Call `model_predict(sig_text)` (Person 5). If it returns something different, add that field. If it returns `None`, ignore it.
5. Write paths like `drugs[0].slots` into `needs_review`, without duplicates.

- [ ] Until Persons 4 and 5 are ready, use stand-ins that return Gemini's values and `None`.

### 5. `/plan` (3:00 to 4:00)

Refuse with HTTP 422 and a readable message when:

- there are no drugs, or more than five
- any drug has `qid` in `flags`
- `days` is null on a drug that is not as needed
- any slot is below 0 or above 4
- a drug that is not as needed has all slots 0

Then:

- [ ] `app/markers.py`: assign markers in the fixed order.
- [ ] Call `make_clips(drug, language)` (Person 4) and attach `audio`. If voice fails, return the plan with `null` audio. A voice failure must never lose a plan.
- [ ] `app/store.py`: `save(plan)` and `get(plan_id)`, first as JSON files in `backend/data/` (add it to `.gitignore`).
- [ ] Serve the audio folder at `/audio`.

The server trusts `/plan` as confirmed because only the verify screen calls it. Say so honestly if a judge asks: a real product needs a login.

### 6. Demo mode (4:00 to 5:00)

- [ ] With `DEMO_MODE=1`, `/extract` returns a saved response chosen by the image file's hash, with no internet.
- [ ] Unknown image in demo mode: return a clear error, never a different patient's saved result.
- [ ] Cache real responses for the test prescriptions once they are good.

### 7. Tests (5:00 to 5:30)

`tests/test_api.py`:

- [ ] a valid plan request returns unique markers
- [ ] six drugs, a `qid` flag and a missing duration each return 422
- [ ] a failing voice call still returns a plan

### 8. Firebase, only if on time (5:30 to 6:30)

- [ ] Swap the inside of `store.py`; keep the same two functions. Keep the service key out of git.

## Done when

- [ ] `/extract` returns valid JSON for 10 test prescriptions, or a clear error.
- [ ] Every disagreement and low confidence appears in `needs_review`.
- [ ] With Wi-Fi off and demo mode on, the full flow works.
- [ ] Uploaded photos are not written to disk.

## If you get stuck

| Problem | Try |
|---|---|
| Model not found | Copy the exact name from the current model list into `.env` |
| `parsed` is empty | Print `response.text`; simplify the schema (no defaults, no free-form dicts) |
| Quota errors | Use demo mode for front end testing to save calls |

**Cut first:** Firebase, then the model hook.
