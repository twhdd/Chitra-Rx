# Chitra Rx API contract v2.0.0

Approved 15 Dec 2026. Read with [SRS.md](SRS.md) (SRS v0.3 plus amendments A1 to A8) and [../../schema.json](../../schema.json). If this file and the SRS differ, the SRS amendments win, then this file, then `schema.json`, then the fixtures.

Backend and frontend build to this file only. **Do not add endpoints, request fields or response fields without a new contract version.**

## 1. Conventions

| Topic | Rule |
|---|---|
| Base path | The front end calls `/api/...`. The Vite dev server removes `/api` and forwards to the backend on port 8000. Paths below are the backend's paths, without `/api`. |
| Format | JSON, UTF-8, except the multipart upload of `POST /extract` and the MP3 files. |
| Authentication | **None.** `status` and `source` are decided by the server from its own records, never from the client. The pharmacist check is **simulated**: anyone can upload with `mode=pharmacist`. This guards mistakes in our own app, not an attacker (NFR-17). |
| Extra fields | Every request body and every drug object is closed. An unknown field is refused with 422. A client can never send `status`, `source`, `confirmed`, `needs_review`, `marker_*` or `audio`. |
| Nullability | A field marked *nullable* is always present, with `null` meaning "not read" or "not applicable". A missing key is not the same as `null`. |
| Unreadable values | **Never replaced by `0` or `any`** (amendment A2). |
| Errors | Always `{"detail": "<message>"}` (amendment A6); see section 8. |
| Client rule: fail closed | A client draws a patient plan only for `status: "verified"` with `source: "pharmacist_review"`. Any other combination, a missing field or an unknown value is an error screen, never a guess. |
| Storage | Extractions live in server memory only and are lost on restart. Plans are saved as JSON files. Uploaded photos are never written to disk. |

## 2. Values

| Name | Values |
|---|---|
| `language` | `ta`, `hi`, `en` |
| `mode` (multipart field) | `pharmacist`, `patient` |
| `form` | `tablet`, `capsule`, `syrup`, `injection`, `drops`, `other` |
| `food` | `before`, `after`, `any` (`any` means the prescription gave no food instruction) |
| `flags` items | `qid`, `sos`, `stat` |
| `status` | `unverified`, `verified` |
| `source` | `pharmacist_upload`, `patient_upload`, `pharmacist_review` |
| `marker_colour` | `blue`, `orange`, `black`, `yellow`, `pink` |
| `marker_shape` | `circle`, `square`, `triangle`, `star`, `diamond` |
| slot value | a number from 0 to 4 in steps of 0.5 |
| `confidence` values | a number from 0 to 1 |
| ids (`extraction_id`, `plan_id`) | opaque string of 8 to 64 characters from `A-Z a-z 0-9 _ -`. The reference backend issues UUID v4. |
| audio path | `/audio/<name>.mp3`, `<name>` made of `A-Z a-z 0-9 . _ -`. The client puts `/api` in front. |

**Allowed pairs**

| Where | `status` | `source` |
|---|---|---|
| `POST /extract` response | `unverified` | `pharmacist_upload` or `patient_upload`, from `mode` |
| `POST /readback` response | `unverified` | `patient_upload` |
| `POST /plan` and `GET /plan/{plan_id}` response | `verified` | `pharmacist_review` |

Any other pair is invalid and must be refused by both sides. An unverified patient reading is never represented as pharmacist verified: only `POST /plan` creates `verified`, and it refuses a `patient_upload` extraction.

**Markers** are assigned by the server by position, in this order: 1 blue circle, 2 orange square, 3 black triangle, 4 yellow star, 5 pink diamond. A plan has 1 to 5 medicines. They appear on plans only, never on extractions.

## 3. Medicine objects

### 3.1 Extracted medicine (in `POST /extract` responses)

All eleven keys are always present.

| Field | Type | Nullable | Meaning |
|---|---|---|---|
| `name` | string | yes | Medicine name as read. `null` if unreadable. |
| `strength` | string | yes | For example `"500 mg"`. |
| `form` | enum | yes | `null` if unreadable. |
| `sig_text` | string | yes | The dosing instruction copied as written, **without** the medicine name or strength. |
| `slots` | object | yes | `{morning, noon, night}`, each a slot value. **All three numbers or the whole object `null`.** `null` = unreadable, unresolved, as-needed, `qid` or `stat`. `0` in a slot means a confirmed "none". |
| `food` | enum | yes | `null` = unreadable or unresolved. |
| `days` | integer 1 or more | yes | Course length. `null` if unreadable, as-needed without a duration, or `stat`. |
| `as_needed` | boolean | no | |
| `flags` | array of enum, no duplicates | no | `[]` if none. |
| `notes` | string | no | Free text, operator screen only. `""` if none. |
| `confidence` | object | no | `{name, slots, food, days}`, each 0 to 1, all four present. |

**Rules the server guarantees on every extracted medicine**

| Condition | Result |
|---|---|
| `flags` contains `qid` | `slots` is `null`. Never a three-slot schedule. |
| `flags` contains `stat` | `slots` and `days` are `null`. |
| `flags` contains `sos` | `as_needed` is `true`. |
| `as_needed` is `true` | `slots` is `null` (amendment A3). |
| Half dose (a slot of 0.5, 1.5, ...) | `drugs[i].slots` is in `needs_review`. |
| Once daily (`OD`, `QD`) | `slots` is `{1,0,0}` and `drugs[i].slots` is in `needs_review`. |
| Unknown token, count above 4 or conflicting instruction | `slots` is `null` and `drugs[i].slots` is in `needs_review`. |

### 3.2 Confirmed medicine (in `POST /plan` requests)

| Field | Type | Required | Nullable | Rule |
|---|---|---|---|---|
| `name` | string, 1 or more characters | yes | no | |
| `form` | enum | yes | no | |
| `food` | enum | yes | no | |
| `as_needed` | boolean | yes | no | |
| `flags` | array | yes | no | Only `sos` may appear. `qid` and `stat` are refused. |
| `slots` | object | yes | yes | `null` **if and only if** `as_needed` is `true`. Otherwise all three numbers, at least one above 0. |
| `days` | integer 1 or more | yes | only if `as_needed` | Required whole number when `as_needed` is `false`. |
| `strength` | string | no | yes | |
| `sig_text` | string | no | yes | |
| `notes` | string | no | no | Default `""`. |
| `confidence` | object | no | no | Optional. Do not invent values for edited fields. |

### 3.3 Planned medicine (in plan responses)

Every confirmed-medicine field above (the server echoes what it accepted), plus:

| Field | Type | Meaning |
|---|---|---|
| `marker_colour` | enum | By position, section 2. |
| `marker_shape` | enum | By position, section 2. |
| `audio` | object | `{morning, noon, night, as_needed}`. All four keys are always present; each is an audio path or `null`. Slot keys are `null` when the slot has no dose, the medicine is as-needed, or clip generation failed. `as_needed` contains the as-needed clip when generated; otherwise it is `null`, including for scheduled medicines. |

`strength`, `sig_text` and `notes` are always present in a plan (`null` or `""` if unknown); `confidence` is present only if the request had it.

## 4. `needs_review`

An array of paths, no duplicates, each `drugs[<index>].<field>` with `<field>` one of `name`, `form`, `slots`, `food`, `days`. The index is the position in the same response's `drugs`.

A path is listed when any of these holds:

1. The shorthand table and Gemini disagree on `slots`, `food` or `days`.
2. The adapted model's answer differs from the final value (a missing model never adds a path).
3. A field's confidence is below 0.8 (`name`, `slots`, `food`, `days`).
4. `name`, `form`, `slots` or `food` is `null`, unless `slots` is `null` because `as_needed` is true.
5. `days` is `null` and `as_needed` is false.
6. A `qid`, `sos` or `stat` flag, a half dose, `OD`/`QD`, an unknown token or a count above 4: path `slots` (and `days` for `stat`).

## 5. Endpoints

### 5.1 `POST /extract`

Read a prescription photo. Shared by both modes; only `source` differs. The result is always unverified.

**Request:** `multipart/form-data`, two parts.

| Part | Type | Required | Rule |
|---|---|---|---|
| `image` | file | yes | Exactly one. JPEG, PNG or WebP. Not empty. |
| `mode` | text | yes | `pharmacist` or `patient`. |

**Response 200** (`ExtractionResponse`)

| Field | Type | Meaning |
|---|---|---|
| `extraction_id` | id | New for every request, including in demo mode. |
| `status` | `"unverified"` | |
| `source` | enum | `pharmacist_upload` if `mode=pharmacist`, `patient_upload` if `mode=patient`. |
| `drugs` | array of extracted medicine | May be empty. |
| `needs_review` | array | Section 4. |

The server stores `{extraction_id, source, drugs, needs_review}` in memory. `/extract`, `/readback` and `/plan` never write the photo anywhere.

| Status | When |
|---|---|
| 400 | Invalid multipart body; no `image`, or more than one; empty image. |
| 404 | Demo mode only: the image's SHA-256 is not registered. Never another prescription's result. |
| 413 | Image over the server limit (reference backend: 10 MiB). |
| 415 | Not multipart, or the image type is not JPEG, PNG or WebP. |
| 422 | `mode` missing or not `pharmacist` / `patient`. |
| 502 | Gemini unavailable, not configured, or still invalid after one retry. With `mode=pharmacist` the body also has `extraction_id` (an extraction with no drugs), so the pharmacist can enter medicines by hand and still call `/plan`. With `mode=patient` there is no `extraction_id`. |

<!-- validate: ExtractionResponse -->
```json
{
  "extraction_id": "3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10",
  "status": "unverified",
  "source": "pharmacist_upload",
  "drugs": [
    {
      "name": "Atorvastatin", "strength": "10 mg", "form": "tablet",
      "sig_text": "1/2 tab HS x 1/12",
      "slots": { "morning": 0, "noon": 0, "night": 0.5 },
      "food": "any", "days": 30, "as_needed": false, "flags": [], "notes": "",
      "confidence": { "name": 0.94, "slots": 0.88, "food": 0.9, "days": 0.89 }
    },
    {
      "name": "Cefalexin", "strength": "250 mg", "form": "capsule",
      "sig_text": "QID x 5/7",
      "slots": null,
      "food": "any", "days": 5, "as_needed": false, "flags": ["qid"], "notes": "",
      "confidence": { "name": 0.9, "slots": 0.85, "food": 0.9, "days": 0.88 }
    }
  ],
  "needs_review": ["drugs[0].slots", "drugs[1].slots"]
}
```

<!-- validate: ErrorResponse -->
```json
{ "detail": "Gemini returned data that did not match the expected fields after one retry.", "extraction_id": "7e2a91c4-5d38-4b06-a1f7-9c0d3e6b8a42" }
```

### 5.2 `POST /readback`

Audio of what the computer read, for Patient Mode. It is not an instruction: it opens with the "not checked by a pharmacist" line, never says "take", and does not speak any value listed in `needs_review` or `null` (FR-85, FR-86). It never makes dose clips and never assigns markers.

**Request** (`ReadbackRequest`, JSON), these two fields and nothing else:

| Field | Type | Required | Meaning |
|---|---|---|---|
| `extraction_id` | id | yes | From a `POST /extract` response. The server uses its **stored** extraction, never drugs sent by a client. |
| `language` | enum | yes | `ta`, `hi` or `en`. |

**Response 200** (`ReadbackResponse`): `{ "status": "unverified", "source": "patient_upload", "language": enum, "audio": <audio path> or null }`. `audio` is `null` if generation failed; that is still 200.

| Status | When |
|---|---|
| 403 | The stored extraction's source is not `patient_upload`. |
| 422 | Unknown `extraction_id` (also after a server restart), a missing or extra field, or a `language` outside the enum. |

<!-- validate: ReadbackResponse -->
```json
{ "status": "unverified", "source": "patient_upload", "language": "ta", "audio": "/audio/ta-readback-0a1b2c3d.mp3" }
```

### 5.3 `POST /plan`

Create a confirmed plan from pharmacist-confirmed medicines. Used by the verify screen only. The patient flow never calls it.

**Request** (`PlanRequest`, JSON), these three fields and nothing else:

| Field | Type | Required | Meaning |
|---|---|---|---|
| `extraction_id` | id | yes | From a `POST /extract` response. The server looks up the stored extraction. |
| `language` | enum | yes | `ta`, `hi` or `en`. |
| `drugs` | array of confirmed medicine (3.2) | yes | 1 to 5 items. |

**Checks, in this order**

1. Body shape: required fields, no extra fields, enums, 1 to 5 medicines, each medicine valid (section 3.2): 422.
2. `extraction_id` is unknown: 422.
3. The stored extraction's `source` is `patient_upload`: **403**, whatever the medicines look like.
4. A medicine's `sig_text` equals (after trimming, collapsing spaces, ignoring case) the `sig_text` of a stored medicine flagged `qid` or `stat`: 422.
5. Otherwise the plan is created.

On creation the server assigns `plan_id`, `status: "verified"`, `source: "pharmacist_review"` and the markers; makes one audio clip per slot above 0 for non-as-needed medicines and one `as_needed` clip for an as-needed medicine; saves the plan. `audio.as_needed` is always present and is `null` when not applicable or when generation fails. If voice generation fails, the plan is still created with `null` audio. The same extraction may be used for more than one plan; each call makes a new `plan_id`.

**Response 200** (`PlanResponse`): `{ "plan_id", "status": "verified", "source": "pharmacist_review", "language", "drugs": [planned medicine] }`.

| Status | When |
|---|---|
| 403 | Patient-upload extraction. |
| 422 | Anything in the checks above. The message says which medicine and why. |
| 500 | The plan could not be saved. |

<!-- validate: PlanRequest -->
```json
{
  "extraction_id": "3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10",
  "language": "ta",
  "drugs": [
    {
      "name": "Cetirizine", "strength": "10 mg", "form": "tablet", "sig_text": "1 tab SOS",
      "slots": null, "food": "any", "days": null, "as_needed": true, "flags": ["sos"], "notes": ""
    }
  ]
}
```

<!-- validate: PlanResponse -->
```json
{
  "plan_id": "d41e7a68-5c29-4f83-a1b6-0c9e3d7f2a55",
  "status": "verified",
  "source": "pharmacist_review",
  "language": "ta",
  "drugs": [
    {
      "name": "Cetirizine", "strength": "10 mg", "form": "tablet", "sig_text": "1 tab SOS",
      "slots": null, "food": "any", "days": null, "as_needed": true, "flags": ["sos"], "notes": "",
      "marker_colour": "blue", "marker_shape": "circle",
      "audio": {
        "morning": null, "noon": null, "night": null,
        "as_needed": "/audio/ta-cetirizine-as-needed-0a1b2c3d.mp3"
      }
    }
  ]
}
```

### 5.4 `GET /plan/{plan_id}`

Returns the saved plan: the same `PlanResponse` as `POST /plan` returned. No body.

| Status | When |
|---|---|
| 200 | Found. |
| 404 | Unknown or malformed id. |
| 500 | The stored plan cannot be read. |

There is no endpoint that lists plans or returns an extraction. Anyone holding a `plan_id` can read that plan: a prototype limitation.

### 5.5 `GET /audio/{file}`

Static MP3 files (`audio/mpeg`). Paths come only from `audio` fields. Plans and readback clips are generated on the server; cached clips are served in demo mode without internet.

## 6. Not in Contract v2

| Item | State |
|---|---|
| `POST /preview-plan`, `fixtures/preview.json`, a provisional preview schema | Deferred by amendment A1. The server must return 404; a client must not call it. |
| `GET /demo/verified-plan`, `status: "verified_demo"`, a sample plan | Removed in SRS v0.3. Not in this contract. |
| Authentication, plan history, QR handoff, adherence events | Out of scope (SRS section 1.2). |

## 7. Demo mode

With `DEMO_MODE=1` the server answers `POST /extract` from saved responses chosen by the SHA-256 of the exact uploaded image bytes, with no internet. Unknown image: 404. Each request still gets a new `extraction_id`, and `source` comes from `mode`. A saved response's `drugs` and `needs_review` are returned **as saved**: the review list is never recomputed or dropped. `/readback` and `/plan` work offline from the stored extraction and cached clips.

## 8. Errors

Every error body is one JSON object.

| Field | Type | When |
|---|---|---|
| `detail` | string | Always. Readable by an operator; contains no stack trace, secret or raw provider message. |
| `extraction_id` | id | Only on the 502 from `POST /extract` with `mode=pharmacist`. |

| Status | Used for |
|---|---|
| 400, 413, 415 | A bad upload. |
| 403 | A patient-upload extraction sent to `/plan` or a pharmacist extraction sent to `/readback`. |
| 404 | Unknown plan, unknown demo image, or any route not in this contract. |
| 422 | Any invalid request body or field, unknown `extraction_id`, refused medicine. |
| 502 | The reading service failed. |
| 500 | Any other server failure. |

Validation failures use the same shape (`detail` is a string), not a list of error objects.

<!-- validate: ErrorResponse -->
```json
{ "detail": "Drug 2 uses QID, which is not supported in a picture plan." }
```

## 9. Requirement coverage

| SRS | Where |
|---|---|
| FR-10 to FR-13 | 5.1 |
| FR-21, FR-24 | 3.1, 4 |
| FR-32, FR-33 | 3.2, 5.3 (the verify screen blocks unconfirmed fields; the server cannot check this) |
| FR-34 | 5.3, 5.4 |
| FR-42 | 2, 3.3 |
| FR-84 to FR-86, FR-90 | 5.1, 5.2, 5.3 |
| FR-70 | 7 |
| NFR-10, NFR-15, NFR-17 | 1, 2 |
| NFR-32 | 1, 5.1 |
| NFR-40 | 5.1 (502), 5.3 (voice failure), 5.2 (`audio: null`) |
| FR-87 to FR-89, FR-91 to FR-93 | Deferred (section 6) |
