# API and data contracts

## Authority and integration boundaries
Person 3 owns the canonical root `schema.json` and shared `fixtures/` directory. This document mirrors `docs/plans/00_start_here.md` and `03_backend_api.md` (latest plan). Confirm exact nullability/field names against Person 3 before live integration. Local audit reports canonical schema/fixtures/backend absent; frontend-local sample files are temporary. Do not unilaterally add request fields or endpoints. Derive types from schema if tooling already exists; otherwise mirror it once in `frontend/src/types.ts` and test fixture compatibility. Distinguish raw extraction from confirmed plan data.

## API endpoints

| Client method | Network call | Request | Response |
|---|---|---|---|
| extract(file) | POST /api/extract | multipart FormData, key `image` | `{ drugs: [...], needs_review: [...] }` |
| createPlan(language, drugs) | POST /api/plan | JSON `{ language, drugs }` | `{ plan_id, language, drugs }` |
| getPlan(id) | GET /api/plan/{plan_id} | none | same plan response |
| audioUrl(path) | GET /api/audio/{file} | none | cached MP3 |

The Vite dev server strips `/api` and forwards to `http://localhost:8000`. Send multipart with browser-provided Content-Type boundary; never set Content-Type manually for FormData. For plan creation use JSON Content-Type. Encode route IDs safely. No direct browser requests to Gemini, Adaption, ElevenLabs or Firebase. Production proxy/hosting is undecided; local Vite is for demonstration.

## Wire examples (synthetic illustrations)

Extract response from latest guide, with review path. No patient identifiers. Values are test fixtures, not medication advice.

```json
{
  "drugs": [
    {
      "name": "Mock medicine A",
      "strength": "500 mg",
      "form": "tablet",
      "sig_text": "1-0-1 AC x 1/12",
      "slots": { "morning": 1, "noon": 0, "night": 1 },
      "food": "before",
      "days": 30,
      "as_needed": false,
      "flags": [],
      "notes": "",
      "confidence": { "name": 0.97, "slots": 0.88, "food": 0.95, "days": 0.90 }
    }
  ],
  "needs_review": ["drugs[0].slots"]
}
```

Plan response returns the same confirmed drug fields plus unique markers and per-slot audio. The ID and MP3 paths below are placeholders, not live files.

```json
{
  "plan_id": "demo-plan",
  "language": "ta",
  "drugs": [
    {
      "name": "Mock medicine A",
      "strength": "500 mg",
      "form": "tablet",
      "sig_text": "1-0-1 AC x 1/12",
      "slots": { "morning": 1, "noon": 0, "night": 1 },
      "food": "before",
      "days": 30,
      "as_needed": false,
      "flags": [],
      "notes": "",
      "confidence": { "name": 0.97, "slots": 0.88, "food": 0.95, "days": 0.90 },
      "marker_colour": "blue",
      "marker_shape": "circle",
      "audio": {
        "morning": "/audio/example-morning.mp3",
        "noon": null,
        "night": "/audio/example-night.mp3"
      }
    }
  ]
}
```

## Type checklist
- Language: `ta | hi | en`; operator chooses explicitly; Tamil end-to-end first, Hindi next, English fallback.
- Form: `tablet | capsule | syrup | injection | drops | other`.
- Slots: object with `morning`, `noon`, `night`; numbers 0 to 4, half increments per verification guide. Unknown extraction values may be null (backend exact field nullability TBD); preserve unknown, never coerce null/blank into zero.
- `sig_text`: copied raw instruction, without name or strength; read-only for extraction, optional/manual entry handling to be agreed with Person 3. `flags`: array of `qid | sos | stat`. Preserve flags; do not erase them to bypass validation.
- Food: `before | after | any`; `any` means no food instruction was confirmed, not unknown. Days: positive whole number, or null when unresolved/as needed. `as_needed`: boolean.
- Confidence: per-field 0–1 signals, not calibrated probabilities. Latest example has name/slots/food/days. Support actual schema fields, and flag below 0.8 as specified by team (assumed threshold). Do not invent confidence for edits or missing fields.
- Marker colour: `blue | orange | black | yellow | pink`; marker shape: `circle | square | triangle | star | diamond`, fixed pairs in design.md. Audio: each slot string path or null. Plan ID is server-generated; no patient name or PII.
- Extraction can contain unknown or missing values. Confirmed types should only accept validated values. Use client-local metadata for field confirmations, row IDs, original index and removal log; do not include these in POST /plan unless backend explicitly changes contract.

## Review logic (Person 1)
- Apply flags from `needs_review`, preserving association with a stable local row ID and field path instead of mutable displayed indices. Add highlight for low-confidence fields even if backend omission is detected; surface unrecognised review paths to operator and block rather than ignoring them. Support nested slot paths if returned.
- Editing a field invalidates that field and its row approval; require explicit reconfirmation, never auto-confirm or approve other fields. Explicitly review all medicines, including unflagged rows. An operator must verify the actual prescription independently of model confidence.
- Disable Generate if any highlighted field or row is unconfirmed; no drugs or more than five; missing identity/form/required dose information; unresolved food/days; invalid/nonfinite, negative, >4, or unsupported slot increment; all zero slots on a scheduled drug; QID row still present; unsupported stat or unrepresentable instruction; no language selected. Show explanatory operator message.
- QID: remove from picture plan only after operator acknowledges it must be explained in person. Do not turn it into three slots. SOS/PRN and stat are flagged; do not treat an as-needed icon as a complete self-dosing instruction. Static PRN guidance may be shown only if pharmacist confirms and agrees on a safe caregiver-directed representation; no invented schedule. If required meaning cannot be represented, block or explicitly exclude with pharmacist counseling.
- The planned numeric slots omit unit/route details (e.g. mL versus spoon, exact injection/drop route). Do not infer these from strength, form or icon. For MVP use supported verified representations only; nonrepresentable medicines require operator handling and backend-team decision.
- /plan validates internal shape and several constraints server-side but trusts the UI's approval. UI checks supplement, not replace, backend validation; no claim of production safety/authentication.
- For manual entry after extraction failure, begin with explicitly empty values and require a pharmacist to transcribe and confirm against the source photo. Agree manual sig/flags/confidence requirements with Person 3; do not manufacture extraction confidence.
- On success render the returned canonical confirmed plan, not stale local draft. Fetch by ID if refresh or direct patient link. Reject malformed plan/schedule in patient UI rather than displaying it as valid. No external audio URLs or mixed marker pairs: treat invalid payload as integration error.

## Errors, fixtures and resilience
- Network failure, non-2xx, malformed/null response: reject with operator-readable error; keep draft for retry. Patient errors must be wordless. Handle 422 validation errors, 502 extraction failures and plan not found without leaking raw responses. Prevent duplicate plan submissions.
- For development P1 may enable an explicit fixture switch (proposed `VITE_USE_FIXTURES=1`) to use canonical synthetic fixtures via the same API helper. Keep disabled in live mode. Operator must explicitly choose sample or know it is simulated; never pass an arbitrary upload to a different fixture without disclosure. If Person 3 fixtures are not yet present, agree on temporary samples and replace with canonical files before integration. Simulated createPlan must reflect edits, not silently return an unrelated plan; fixture plan ID and stub audio clearly remain demo-only.
- Live server demo mode (`DEMO_MODE=1`) is separate: backend chooses cached response by exact image hash; unknown image errors. Pre-cached audio may be null. Prefix returned `/audio/...mp3` exactly once with `/api`; do not turn null into `/api/null`. Do not assume a clip exists or claim local audio is working until tested.
- Disconnecting venue internet while keeping a LAN connection to demo backend is not the same as fully offline client operation. Do not assert offline PWA capability without caching and a real reload test.

## V2 contract gates — proposals, not adopted wire fields
Keep current endpoints until P3 approves a versioned change. The baseline latest team guide uses plan_id, sig_text, flags and nullable extraction days, not the older SRS Appendix A schema. P3 owns exact canonical schema and fixtures. Do not loosen validation, add fields or synthesize payloads without approval. Successful POST /plan does not prove authorized pharmacist identity or server-confirmed sticker application. A raw plan_id is not proof of authorization.

- Handoff: approved remotely resolvable plan version, operator matched acknowledgment and scoped access grant with expiry/revocation. QR contains only intended link/reference (no Rx or personal data); secure token handling is P3-owned. Do not treat sessionStorage data as remotely accessible. Current synthetic public fixture link may be built/tested only with explicit demo disclosure and independently retrievable identical sample; never substitute it for an edited demo plan. Show disabled or blocked live handoff when server dependency absent.
- Offline: client-side manifest of exact version, completeness of required validated plan and available reviewed clips, freshness and explicit removal; prepare on receiving device. Coordinate audio URL identity/cacheability with P3/P4. No blanket cache interception /api, auth or image/extraction. A missing voice clip remains unavailable, not downloaded. Do not resurrect invalid, unrelated or revoked online plan via cache. Offline copies cannot learn revocation while disconnected; clearly limit claims.
- Clock config: separately approved mapping of slots to times, time zone, start/termination and exact plan version. Never compute precise time or dose from ambiguous instructions. No scheduled events for zero/PRN/unsupported or ended plans. Foreground timers only until separate approval.
- Occurrence and event: stable ID by plan version, medicine/marker, date and positive slot; operation/idempotency ID, self-reported action/time, correction reference and receipt/sync status. Duplicate operations must not duplicate events. Do not mark ingestion on playback or notification dismiss. Server agreement required for shared event persistence, history, access grants and corrections; no invented POST/GET paths.
- Access/versioning: server-scoped operator identity/session, patient handoff grant, explicitly shared caregiver access, immutable version + status, expiry/revocation and history isolation. Do not introduce Firebase/direct browser vendor calls without P3 design agreement. No real patient data or claims of production security. Keep client auth state separate from permissions checked on server.

See product-v2.md for acceptance conditions and roadmap.md for sequencing. No contract additions in A1/A2 frontend-only work except agreed interfaces.
