# Software Requirements Specification: Chitra Rx

| | |
|---|---|
| **Document** | SRS v0.1 (draft), structured after ISO/IEC/IEEE 29148 |
| **Project** | Chitra Rx, a wordless medication plan for patients who can't read |
| **Event** | Unscripted 2026 HealthTech Buildathon, Track 02, VIT Chennai, 15 Dec 2026 |
| **Team / lead** | internshippls / Mohammed Tawheed (24BDS1201) |
| **Status** | Draft for team review. Items marked **TBD** are open. |

Requirement keywords: **shall** = mandatory, **should** = desirable, **may** = optional.
Priority: **M** = Must (MVP, in the 8-hour build), **S** = Should, **C** = Could (only if time remains).

---

## 1. Introduction

### 1.1 Purpose
This document specifies what Chitra Rx must do, the limits it works within, and how each requirement is verified. It is the contract between the four or five team members, so modules built in parallel integrate without surprises.

### 1.2 Scope
Chitra Rx converts a photo of a doctor's prescription into a **medication plan the patient can follow with no reading**. The patient plan uses pictures, colours, sounds and voice in the patient's own language, and contains **no text at all** (Track 02 requirement).

**In scope:** prescription photo capture, extraction, normalisation of dosing shorthand, pharmacist verification, wordless plan rendering, spoken instructions, dose reminders.

**Out of scope:** diagnosis, dose recommendation or change, drug-interaction checking, ordering or dispensing medicine, integration with hospital systems, regulatory approval as a medical device, support for languages beyond the demo language(s), four-times-daily (QID) dosing. A QID drug is flagged `needs_review`, is never shown as a three-dose plan, and is explained by the pharmacist in person; the pharmacist is told it is missing from the picture plan.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| Rx | Prescription |
| Sig | The dosing instruction on a prescription ("1-0-1 after food") |
| Slot | One of three daily dose times: morning, noon, night |
| OD / BD / TDS / QID / HS / SOS | Once / twice / thrice / four times daily; at bedtime; as needed |
| AC / PC | Before / after food |
| Plan | The patient-facing visual schedule |
| Verify screen | The text screen where the pharmacist or caregiver confirms extracted data |
| PWA | Progressive Web App, a web app that installs and works like a phone app |
| TTS | Text-to-speech |
| Adaption model | The small language model fine-tuned on the Adaption platform |

### 1.4 References
- Unscripted 2026 Track Brief and Idea Submission template
- `01_Project_Description.md`, `02_Implementation_Plan.md`, `03_Claude_Code_Uses.md`, `05_Dataset_Research.md`

### 1.5 Document overview
Section 2 describes the product and users, section 3 lists requirements, section 4 defines verification, and the appendices hold the data dictionary and open issues.

---

## 2. Overall description

### 2.1 Product perspective
A standalone web application (PWA) with a small backend. It depends on external services: Gemini API (vision), ElevenLabs (voice), Adaption (model training and hosting) and Firebase (storage).

```
Pharmacist/caregiver device           Backend (FastAPI)                External services
[Capture] [Verify] ----------------->  /extract  ------------------>  Gemini vision
                                       /normalise ----------------->  Adaption model
[Patient plan] <---------------------  /plan, /voice ------------->    ElevenLabs
                                       Storage ------------------->    Firebase
```

### 2.2 Product functions (summary)
1. Capture a prescription photo.
2. Extract medicines, strengths, forms, dose pattern, food relation and duration.
3. Normalise shorthand into a fixed schema using a deterministic table plus a model.
4. Let a human verify and correct before anything reaches the patient.
5. Render a wordless, colour- and shape-coded plan.
6. Speak each dose in the patient's language and remind at dose times.
7. (Optional) Show a caregiver view of taken and missed doses.

### 2.3 User classes

| User | Needs | Technical skill | Text allowed |
|---|---|---|---|
| **Patient** (primary) | Know what to take, when, how much, with or without food | Low; cannot read | **None** |
| **Pharmacist / caregiver** (operator) | Create and confirm a plan quickly and safely | Moderate | Yes |
| **Judge / reviewer** (event only) | See a working, safe demo | n/a | Yes |

### 2.4 Operating environment
- Modern smartphone browser (Chrome on Android assumed) and a laptop for the demo.
- Camera for photo capture; speaker for audio.
- Internet for extraction and voice generation. Plan viewing and playback **should** work offline after generation.

### 2.5 Design and implementation constraints
- 8-hour build window; team of 4 to 5.
- Patient view has zero text (Track rule).
- Training data is synthetic or openly licensed. No real patient data.
- Runtime tools: Gemini API, ElevenLabs, and Adaption (recommended; special-mention awards require showing use).
- Free-tier or credit-funded services only (Adaption credits are $1,250 per participant).

### 2.6 Assumptions and dependencies
- A1: Prescriptions are photographed in reasonable light and mostly in English with Indian dosing shorthand.
- A2: A pharmacist or caregiver is available to confirm the extraction.
- A3: Gemini and ElevenLabs are reachable at the venue, or a cached demo mode is used.
- A4: ElevenLabs supports the chosen demo language. **TBD, verify.**
- A5: Adaption can fine-tune a small model for the text-to-JSON task. **TBD, verify base models.**

### 2.7 Safety principle
The system is an **aid, not medical advice**. The doctor's prescription is the source of truth. Any uncertainty is escalated to a human, never resolved by guessing.

---

## 3. Specific requirements

### 3.1 Functional requirements

#### 3.1.1 Capture
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-01 | The system shall let the operator capture a photo with the device camera or choose an image file. | M | Photo preview appears within 2 s of capture. |
| FR-02 | The system shall downscale images before upload (long edge about 1600 px) and reject non-image files. | S | Uploaded payload under 2 MB for a typical photo. |
| FR-03 | The system should warn the operator if the image appears blurred or too dark. | C | Warning shown for 3 deliberately bad test photos. |

#### 3.1.2 Extraction
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-10 | The system shall send the image to Gemini vision with a fixed response schema and return structured JSON (see Appendix A). | M | Valid JSON for 10 of 10 test prescriptions, or a clear error. |
| FR-11 | Extraction shall capture per drug: name, strength, form, per-slot dose, food relation, duration, as-needed flag, free-text notes. | M | Matches the hand-labelled answer key for fields tested in section 4. |
| FR-12 | The system shall obtain a confidence value per field. | M | Every extracted field has a confidence between 0 and 1. |
| FR-13 | On malformed model output the system shall retry once, then show an error and allow manual entry. | S | Injected malformed output triggers one retry then manual entry. |

#### 3.1.3 Normalisation
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-20 | The system shall convert dosing shorthand to slots using a deterministic lookup table (Appendix B). | M | 100% pass on the unit-test suite for the table. |
| FR-21 | The system shall mark `needs_review` for any unknown token, any count above 4 in a slot, any QID, SOS/PRN, Stat, fractional dose, missing or unrecognised duration, or conflict between sources. | M | Each listed case appears in `needs_review` in tests. |
| FR-22 | The system should run the Adaption-tuned model as a second opinion and flag disagreement with the table. | S | Disagreement cases appear in `needs_review`. |
| FR-23 | The system shall still produce a plan if the Adaption model is unavailable (table-only fallback). | M | Plan generated with the model endpoint disabled. |
| FR-24 | The system shall read duration only from the forms listed in Appendix B (duration) and shall never read a duration fraction as a dose. | M | `x 1/12` gives 30 days and no dose change; `1/2 tab` gives dose 0.5; `x 1/2` goes to `needs_review`. |

#### 3.1.4 Verification (pharmacist screen)
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-30 | The system shall show the original photo next to the extracted rows. | M | Both visible on one screen. |
| FR-31 | The system shall highlight every field below the confidence threshold or in `needs_review`. | M | Highlighted fields match `needs_review` exactly. |
| FR-32 | The operator shall be able to edit any field and add or remove a drug row. | M | Edits persist into the generated plan. |
| FR-33 | The system shall **not** generate a patient plan until every highlighted field is confirmed or edited. | M | Generate button disabled while any flagged field is unconfirmed. |
| FR-34 | The system shall store the confirmed prescription (no patient identifiers required). | S | Record retrievable by ID. |

#### 3.1.5 Patient plan (wordless)
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-40 | The plan shall show three day-slots as sun (morning), bright sun (noon) and moon (night). | M | Visible in the demo plan. |
| FR-41 | The plan shall show dose count per slot as dots (1 to 4); half doses as a half-filled pill. | M | Counts match the confirmed data. |
| FR-42 | Each drug shall have a unique **marker colour and marker shape** (for example circle, square, triangle), shown beside its tablet, capsule or other form icon (colour-blind safe). Red and green shall not both be used. | M | No two drugs in a plan share a marker colour or shape, including two drugs of the same form. |
| FR-43 | The plan shall show food relation as a plate/fork icon with a before or after arrow. | M | Matches `food` value. |
| FR-44 | The plan shall show remaining duration as a row of circles (compressed to a bar over 14 days), with no numerals. | S | Visible for a 5-day and a 30-day example. |
| FR-45 | The patient plan shall contain **no text**: no letters, numerals, labelled buttons, tooltips or text inside images. | M | Automated no-text test passes (section 4). |
| FR-46 | A pharmacist-facing marker key (text allowed) shall show each drug's **marker colour and shape**, so the pharmacist can put matching stickers on the packets or bottles. | M | Printable or on-screen key shows both; stickers stay distinguishable printed in black and white. |
| FR-47 | The plan shall provide as-needed medicines with a distinct icon and flag them for caregiver attention. | S | As-needed example renders distinctly. |

#### 3.1.6 Voice and sound
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-50 | Tapping a plan block shall play a spoken sentence in the patient's language naming the sticker colour and shape on the packet or bottle, then the count, food relation and time of day. | M | Audio plays within 1 s for cached clips. |
| FR-51 | Spoken text shall be produced by a language-specific sentence template, not free generation. | M | Same inputs always give the same sentence. |
| FR-52 | Clips shall be generated at plan creation and cached for offline playback. | S | Playback works with network disabled. |
| FR-53 | Each slot shall have a distinct reminder sound. | S | Three distinguishable sounds. |
| FR-54 | The demo shall support Hindi and Tamil, plus English fallback. The pharmacist selects the patient's language on the pharmacist screen; the patient view stays wordless. | M | Both languages play and are tested. |

#### 3.1.7 Reminders and caregiver view
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-60 | The app shall play a reminder at configured slot times while open or installed. | S | Reminder fires at a demo-configured time. |
| FR-61 | The patient shall be able to confirm a dose with a text-free tap. | C | Tap logs an event. |
| FR-62 | A caregiver screen (text allowed) shall be shown in the demo as a static prototype with sample taken and missed doses per drug, labelled as a prototype. Live event tracking is optional, if time allows. | C | Mock screen renders per drug and slot, and is labelled as a prototype. |

#### 3.1.8 Operations
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-70 | A **demo mode** shall replay cached extraction and voice responses for test prescriptions. | M | Full flow works with network disabled. |
| FR-71 | The system shall log extraction accuracy results for evaluation (section 4). | S | Eval script prints a results table. |

### 3.2 External interface requirements

**User interface**
- UI-1: Patient plan uses large touch targets (at least 48 px), high contrast, one drug per card, no scrolling for a typical plan.
- UI-2: Verify screen is text-based and shows confidence highlighting.
- UI-3: Layout works on a 360 px wide phone and a laptop.

**Software interfaces**
| Interface | Use | Notes |
|---|---|---|
| Gemini API | Vision extraction to JSON | API key in `.env`; rate limits **TBD** |
| ElevenLabs API | Text-to-speech clips | Language support **TBD**; quota **TBD** |
| Adaption | Fine-tune and (if supported) host the normaliser | Hosting and inference options **TBD** |
| Firebase | Store prescriptions, plans, clips | Free tier |

**Hardware:** phone camera, speaker, optionally a printer for sticker colour key.

**Communications:** HTTPS between app and backend; no patient data in URLs or query strings.

### 3.3 Non-functional requirements

#### Performance
| ID | Requirement | Pri |
|---|---|---|
| NFR-01 | Photo to verified-ready extraction in 20 s or less on typical venue network (supports the < 30 s end-to-end target). | S |
| NFR-02 | Cached voice playback starts within 1 s. | S |
| NFR-03 | Plan view loads in 2 s or less after confirmation. | S |

#### Safety (highest priority)
| ID | Requirement | Pri |
|---|---|---|
| NFR-10 | The system shall never present an unconfirmed or flagged field to the patient. | M |
| NFR-11 | The system shall never invent or infer a dose not present in the prescription. | M |
| NFR-12 | The system shall contain no diagnosis, dose-change or drug-interaction advice. | M |
| NFR-13 | The system shall display an "aid, not advice" notice on operator screens. | M |
| NFR-14 | Zero unsafe dose errors (wrong slot, count or food relation reaching a confirmed plan without a flag) on the hand-written test set. | M |

#### Usability and accessibility
| ID | Requirement | Pri |
|---|---|---|
| NFR-20 | A first-time patient shall correctly identify "what do I take in the morning" from the plan at least 90% of the time in a small comprehension test (target; test size **TBD**). | S |
| NFR-21 | Colour shall never be the only identifier (shape pairing). | M |
| NFR-22 | Icons shall be culturally neutral and avoid ambiguous symbols (checked in the comprehension test). | S |

#### Security and privacy
| ID | Requirement | Pri |
|---|---|---|
| NFR-30 | API keys shall live only in environment files outside version control. | M |
| NFR-31 | Training and test data shall contain no real patient data. | M |
| NFR-32 | Uploaded prescription images shall be deleted after extraction unless the operator saves them; retention **TBD**. | S |
| NFR-33 | The system should collect no patient name, phone or address by default. | S |

#### Reliability and maintainability
| ID | Requirement | Pri |
|---|---|---|
| NFR-40 | Failure of Gemini, ElevenLabs or Adaption shall degrade gracefully to manual entry, cached voice, or table-only normalisation respectively. | M |
| NFR-41 | `schema.json` shall be the single source of truth; backend and frontend types are generated from it. | M |
| NFR-42 | The shorthand table shall have unit tests; the no-text check shall run before merging patient-view changes. | M |

#### Localisation
| ID | Requirement | Pri |
|---|---|---|
| NFR-50 | Voice sentence templates shall be defined per language, reviewed by a fluent speaker before the demo. | S |

#### Compliance (to check, not yet assessed)
- Indian data-protection and medical-device rules may apply to a real deployment. This SRS does not assess them; the hackathon prototype uses mocked data only. **TBD**

### 3.4 AI and model requirements
| ID | Requirement | Pri |
|---|---|---|
| AI-01 | The Adaption model shall map a prescription text line to the schema fields (slots, food, days, form). | S |
| AI-02 | Model output shall be valid against the schema 100% of the time (constrained or validated). | S |
| AI-03 | Field-level exact match of 95% or more on the held-out synthetic test set, and report separately on a hand-written test set. | S |
| AI-04 | Zero unsafe dose errors on the hand-written test set. | M |
| AI-05 | Report the gain over the untuned base model with the real measured number. | S |
| AI-06 | The pipeline shall not depend on the model to function (see FR-23). | M |

### 3.5 Data requirements
- Synthetic training data generated by script; labels are exact by construction.
- A separate hand-written test set of 15 to 20 realistic lines kept away from the generator.
- A test pack of 10 or more mocked prescription images (printed and handwritten) with answer keys.
- Source datasets and licences are listed in `05_Dataset_Research.md`.

---

## 4. Verification

### 4.1 Methods
| Method | Used for |
|---|---|
| Unit tests (pytest) | Shorthand table, schema validation, `needs_review` rules |
| Automated UI test (Playwright) | No-text rule on patient plan (FR-45) |
| Evaluation script | Extraction and model accuracy against answer keys |
| Demonstration | Full flow in demo mode |
| Manual review | Voice sentences by a fluent speaker; icon clarity |
| Small user test | Comprehension (NFR-20) |

### 4.2 Traceability (requirement to verification)

| Requirement(s) | Verified by |
|---|---|
| FR-10 to FR-12 | Eval script on test pack; schema validation |
| FR-20, FR-21 | Shorthand unit tests |
| FR-22, AI-01 to AI-05 | Eval script, synthetic and hand-written sets |
| FR-30 to FR-33, NFR-10 | Demonstration plus UI test (generate disabled while flagged) |
| FR-40 to FR-44, NFR-21 | Visual review, shape and colour uniqueness check |
| FR-45 | Playwright no-text test |
| FR-46 | People match black-and-white printed stickers to the plan on screen |
| FR-50 to FR-54 | Playback test; fluent-speaker review |
| FR-70, NFR-40 | Run with network disabled and with each service disabled in turn |
| NFR-14 | Hand-written set review: any unsafe error fails the build |
| NFR-20 | Comprehension test with 3 to 5 people |

### 4.3 Definition of done for the demo
1. Photo to plan works on at least 5 of 5 prepared test prescriptions.
2. The no-text test passes.
3. A flagged field blocks plan generation until confirmed.
4. Voice plays in the chosen language, online and cached.
5. Evaluation numbers are produced and shown honestly, with the hand-written set reported separately.

---

## Appendix A: Data dictionary (`schema.json` draft)

| Field | Type | Values / notes |
|---|---|---|
| `prescription_id` | string | Generated ID, no patient identifiers |
| `language` | enum | `ta`, `hi`, `en` (decided 10 Dec) |
| `drugs[]` | array | One item per medicine |
| `drugs[].name` | string | As written on the prescription |
| `drugs[].strength` | string | For example "500 mg" |
| `drugs[].form` | enum | tablet, capsule, syrup, injection, drops, other |
| `drugs[].marker_colour` | enum | Assigned by the system, unique per plan. Starting set: blue, orange, black, yellow, pink (final set **TBD**) |
| `drugs[].marker_shape` | enum | Assigned by the system, unique per plan. Starting set: circle, square, triangle, star, diamond |
| `drugs[].slots` | object | `morning`, `noon`, `night`: number, 0 to 4, halves allowed |
| `drugs[].food` | enum | before, after, any |
| `drugs[].days` | integer | Course length |
| `drugs[].as_needed` | boolean | SOS/PRN |
| `drugs[].notes` | string | Free text, operator screen only |
| `drugs[].confidence` | object | 0 to 1 per field |
| `needs_review` | array | Field paths requiring confirmation |

## Appendix B: Shorthand rules

| Token | Interpretation | Result |
|---|---|---|
| OD, QD | Once daily | morning (default), confirm |
| BD, BID | Twice daily | morning + night |
| TDS, TID | Three times daily | morning + noon + night |
| QID | Four times daily | out of scope (section 1): `needs_review`, never shown as a 3-dose plan |
| HS | At bedtime | night |
| 1-0-1, 1-1-1, 0-0-1, 1-0-0, 0-1-0 | Positional pattern (morning, noon, night) | slots by position |
| AC / PC | Before / after food | `food` = before / after |
| SOS, PRN | As needed | `as_needed`, `needs_review` |
| Stat | Single immediate dose | `needs_review` |
| ½ | Half tablet | 0.5, `needs_review` if unclear |

Rule: any token not in this table or the duration table below goes to `needs_review`.

**Duration** (`N` is a whole number of 1 or more; stored in `drugs[].days`)

| Written | Interpretation | `days` |
|---|---|---|
| x N days, x Nd, for N days | N days | N |
| for N week(s) | N weeks | 7 × N |
| x N/7 | N days | N |
| x N/52 | N weeks | 7 × N |
| x N/12 | N months, counted as 30 days each | 30 × N |

- A fraction after `x` with denominator 7, 52 or 12 is a duration, never a dose.
- A fraction next to the medicine or its form (`1/2 tab`, `½`) is a dose.
- A missing duration, or any other form (for example `x 1/2`), goes to `needs_review`.

## Appendix C: Risk register (summary)

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Handwriting misread | High | High | Verify screen, confidence flags, test pack |
| No-text rule broken | Medium | High | Automated test |
| ElevenLabs lacks target language | Medium | Medium | Verify early; fall back and say so |
| Adaption task or base model unsuitable | Medium | Medium | Table plus Gemini work without it |
| Inflated accuracy | High | Medium | Separate hand-written test set |
| Venue network failure | Medium | High | Demo mode with cached responses |
| Misuse as medical advice | Low | High | "Aid, not advice" framing, no advice features |

## Appendix D: Open issues (TBD)
1. ~~Team name.~~ Decided 10 Dec: internshippls.
2. ElevenLabs support and voice quality for Hindi and Tamil (languages decided 10 Dec).
3. Adaption base models, hosting, inference and evaluation tools.
4. API rate limits and quotas for Gemini and ElevenLabs.
5. Image retention policy.
6. Applicable regulations for a real deployment.
7. Event rules on pre-built code and AI-assisted coding; judging criteria; pitch length; Round 1 deadline.
