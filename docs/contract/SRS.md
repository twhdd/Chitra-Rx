# Software Requirements Specification: Chitra Rx

| | |
|---|---|
| **Document** | SRS v0.3 (draft), structured after ISO/IEC/IEEE 29148. v0.2 (15 Dec 2026) added the two-mode workflow; v0.3 replaces Patient Mode's sample plan with an unverified provisional preview |
| **Project** | Chitra Rx, a wordless medication plan for patients who can't read |
| **Event** | Unscripted 2026 HealthTech Buildathon, Track 02, VIT Chennai, 15 Dec 2026 |
| **Team / lead** | internshippls / Mohammed Tawheed (24BDS1201) |
| **Status** | Draft for team review. Items marked **TBD** are open. |

> ## Contract notices (added 15 Dec 2026; not part of the SRS v0.3 text)
>
> This file is **SRS v0.3 exactly as it stood on 15 Dec 2026**, plus these notices. Nothing below it was edited or removed. Where the body below conflicts with an amendment here, **the amendment wins for Contract v2.0.0**. Amendments A1 to A6 were approved by the project lead on 15 Dec 2026; A7 states two server rules that were part of the same approval. A8 was approved for Contract v2.0.0 on 15 Dec 2026. The matching wire contract is [API_CONTRACT.md](API_CONTRACT.md) and [../../schema.json](../../schema.json). Version details: [CONTRACT_VERSION.md](CONTRACT_VERSION.md).
>
> | ID | Amendment | Body text it overrides |
> |---|---|---|
> | A1 | **The Patient Mode provisional preview is deferred and is not part of Contract v1.** There is no `POST /preview-plan`, no preview schema and no `fixtures/preview.json`. Patient Mode in v1 is: language, capture, `POST /extract` with `mode=patient`, `POST /readback`, spoken warning, and then it stops. A preview may be added only after the team records an explicit safety approval and issues a new contract version. FR-84, FR-85, FR-86 and FR-90 are unchanged. The deferred text stays in this file, unedited. | FR-87, FR-88, FR-89, FR-91 (preview parts), FR-92 (preview branch), FR-93; section 1.2; section 2.2 items 6 and 7; Definition of done items 5 (preview part), 6 and 8 (preview part); Appendix A preview paragraph; Appendix D items 8 and 14; Appendix E preview notice |
> | A2 | **An unreadable or unresolved `slots` or `food` is `null` and is listed in `needs_review`.** It is never `0` or `any`. `0` means a confirmed "none"; `any` means the prescription gave no food instruction. A table result of "0,0,0" for an unknown token, empty line, count above 4, or `1-0-0-1` is therefore `slots: null` in the API. | Appendix B results; `dataset/shorthand.py` and any guide that returns 0,0,0 for unknown input |
> | A3 | **An as-needed medicine (`as_needed: true`) has `slots: null`.** Its dose count is not drawn as a schedule; the pharmacist explains it. `sos` in `flags` implies `as_needed: true`. | Appendix B (SOS row); fixtures that put a dose in a slot for an as-needed medicine |
> | A4 | **A `stat` medicine cannot be in a confirmed plan.** `POST /plan` refuses it, as it refuses `qid`. | Appendix B (Stat row) |
> | A5 | **`POST /plan` requires** `name` (non-null), `form`, `food`, `as_needed`, `flags`, `slots` and `days`. `slots` is `null` when and only when `as_needed` is true; otherwise it is an object with at least one slot above 0. `days` is a whole number unless `as_needed` is true. `strength`, `sig_text`, `notes` and `confidence` are optional. | Appendix A "M / O / D" table |
> | A6 | **Every error body is `{"detail": "<message>"}`**, for every status code, including validation failures. The 502 from `POST /extract` with `mode=pharmacist` also carries `extraction_id`. | none (the body did not define errors) |
> | A7 | `POST /plan` also refuses a drug whose `sig_text` matches, after trimming, collapsing spaces and ignoring case, a drug flagged `qid` or `stat` in the stored extraction, so a client cannot just delete the flag. `GET /plan/{plan_id}` exists and returns the saved plan (FR-34). | FR-34, FR-90 |
> | A8 | Every confirmed plan's `audio` has `morning`, `noon`, `night`, and `as_needed` keys. An as-needed medicine has null slot clips and an `as_needed` clip path or `null`; scheduled medicines have `as_needed: null`. A failed clip leaves its audio key `null` and does not prevent plan creation. Patient Mode still stops after readback; this amendment does not add a preview or medication-instruction audio to preview mode. | Contract v2.0.0; approved 15 Dec 2026 |
>
> Interpretations that follow from these decisions are listed as C1 to C10 in CONTRACT_VERSION.md.

Requirement keywords: **shall** = mandatory, **should** = desirable, **may** = optional.
Priority: **M** = Must (MVP, in the 8-hour build), **S** = Should, **C** = Could (only if time remains).

---

## 1. Introduction

### 1.1 Purpose
This document specifies what Chitra Rx must do, the limits it works within, and how each requirement is verified. It is the contract between the four or five team members, so modules built in parallel integrate without surprises.

### 1.2 Scope
Chitra Rx converts a photo of a doctor's prescription into a **medication plan the patient can follow with no reading**. The patient plan uses pictures, colours, sounds and voice in the patient's own language, and contains **no text at all** (Track 02 requirement).

**In scope:** choosing a mode (Pharmacist or Patient), prescription photo capture, extraction, normalisation of dosing shorthand, pharmacist verification, spoken readback of an unverified extraction, an unverified provisional plan preview in Patient Mode (hackathon demonstration only), wordless plan rendering, spoken instructions, dose reminders.

**Two modes, one pipeline, one safety boundary.** Pharmacist Mode and Patient Mode are two journeys in one web app. Both use the same backend extraction and normalisation. Only information a pharmacist has confirmed may become a **confirmed plan**. A prescription uploaded in Patient Mode stays unverified: for the hackathon demonstration it may be drawn as a **provisional preview**, clearly marked as unverified, with no medication instruction audio and no reminders. Real-world patient use would first require proper pharmacist verification (future work).

**Out of scope:** real pharmacist authentication, remote pharmacist verification, user accounts and roles, prescription history, diagnosis, dose recommendation or change, drug-interaction checking, ordering or dispensing medicine, integration with hospital systems, regulatory approval as a medical device, support for languages beyond the demo language(s), four-times-daily (QID) dosing. A QID drug is flagged `needs_review`, is never shown as a three-dose plan, and is explained by the pharmacist in person; the pharmacist is told it is missing from the picture plan.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| Rx | Prescription |
| Sig | The dosing instruction on a prescription ("1-0-1 after food") |
| Slot | One of three daily dose times: morning, noon, night |
| OD / BD / TDS / QID / HS / SOS | Once / twice / thrice / four times daily; at bedtime; as needed |
| AC / PC | Before / after food |
| Plan | The patient-facing visual schedule |
| Verify screen | The text screen where the pharmacist confirms extracted data (Pharmacist Mode) |
| Pharmacist Mode | The journey in which a pharmacist (or a caregiver acting with one) photographs, checks and confirms a prescription |
| Patient Mode | The voice-first journey for a patient who cannot read: language, photo, readback, warning, provisional preview |
| Unverified extraction | What the backend read from an uploaded photo. Not confirmed by a pharmacist |
| Confirmed pharmacist plan | A plan made from data confirmed on the verify screen (`status: "verified"`). Also called a verified plan. In the prototype this confirmation is simulated, with no login |
| Provisional patient plan | A demonstration preview drawn from the patient's own unverified extraction (`status: "unverified"`, `source: "patient_upload"`). Not a confirmed schedule |
| Extraction readback | Audio that says what the system read, framed as unchecked |
| Medication instruction audio | Audio that tells the patient what to take. Made only for confirmed pharmacist plans |
| Spoken prompt | Fixed audio that guides the patient through the app |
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

> **Diagram not updated:** it shows the earlier Patient Mode design. Patient Mode now continues after the warning to an **unverified provisional preview** of the patient's own reading (planned `POST /preview-plan`). There is no sample plan. Where the diagram and the text differ, the text is correct.

```
                          [Role selection]
                   Pharmacist |          | Patient
                              v          v
              [Capture]            [Language + voice-guided capture]
                   \                    /
                    v                  v
  Backend:  POST /extract  (shared: Gemini vision -> shorthand table -> optional Adaption check)
                    |                  |
            status: unverified   status: unverified
                    |                  |
                    v                  v
        [Verify: pharmacist]     POST /readback -> spoken readback -> spoken warning
                    |                  |
                    v                  X  never reaches POST /plan
              POST /plan               |
            status: verified           v
                    |          GET /demo/verified-plan  (predefined sample, status: verified_demo)
                    v                  |
                    +---> [Wordless plan + medication instruction audio + chimes]

  External: Gemini (vision), ElevenLabs (voice), Adaption (model), Firebase or JSON files (storage)
```

### 2.2 Product functions (summary)
1. Let the user choose Pharmacist Mode or Patient Mode.
2. Capture a prescription photo (both modes).
3. Extract medicines, strengths, forms, dose pattern, food relation and duration (shared).
4. Normalise shorthand into a fixed schema using a deterministic table plus a model (shared).
5. Pharmacist Mode: let a pharmacist verify and correct before any plan is made from the prescription.
6. Patient Mode: read the unverified extraction aloud, warn the patient, then draw a provisional preview of it, marked as unverified.
7. Render a wordless, colour- and shape-coded plan (confirmed plans, and provisional previews with their unverified marking).
8. For confirmed plans only: speak each dose in the patient's language and remind at dose times.
9. (Optional) Show a caregiver view of taken and missed doses.

### 2.3 User classes

| User | Needs | Technical skill | Text allowed |
|---|---|---|---|
| **Patient** (primary) | Know what to take, when, how much, with or without food; in Patient Mode, hear what was read, be told it is unchecked and see it as a marked preview | Low; cannot read | **None** on the plan view. Patient Mode screens must work with no reading |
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
- A2: In Pharmacist Mode, a pharmacist is available to confirm the extraction. In Patient Mode no one is, so only a provisional preview is made, never a confirmed plan.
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
| FR-01 | The system shall let the user (either mode) capture a photo with the device camera or choose an image file. | M | Photo preview appears within 2 s of capture. |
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
| FR-21 | The system shall mark `needs_review` for any unknown token, any count above 4 in a slot, once daily (OD/QD), any QID, SOS/PRN, Stat, fractional dose, missing or unrecognised duration, or conflict between sources. | M | Each listed case appears in `needs_review` in tests. |
| FR-22 | The system should run the Adaption-tuned model as a second opinion and flag disagreement with the table. | S | Disagreement cases appear in `needs_review`. |
| FR-23 | The system shall still produce a plan if the Adaption model is unavailable (table-only fallback). | M | Plan generated with the model endpoint disabled. |
| FR-24 | The system shall read duration only from the forms listed in Appendix B (duration) and shall never read a duration fraction as a dose. | M | `x 1/12` gives 30 days and no dose change; `1/2 tab` gives dose 0.5; `x 1/2` goes to `needs_review`. |

#### 3.1.4 Verification (pharmacist screen)
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-30 | The system shall show the original photo next to the extracted rows. | M | Both visible on one screen. |
| FR-31 | The system shall highlight every field below the confidence threshold or in `needs_review`. | M | Highlighted fields match `needs_review` exactly. |
| FR-32 | The operator shall be able to edit any field and add or remove a drug row. | M | Edits persist into the generated plan. |
| FR-33 | The system shall **not** generate a confirmed plan from an uploaded prescription until every highlighted field is confirmed or edited on the verify screen. | M | Generate button disabled while any flagged field is unconfirmed. |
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
| FR-52 | Clips shall be generated at confirmed plan creation and cached for offline playback. | S | Playback works with network disabled. |
| FR-53 | Each slot shall have a distinct reminder sound. | S | Three distinguishable sounds. |
| FR-54 | The demo shall support Tamil and Hindi, plus English. Tamil is built end to end first (M); Hindi then English follow (S). In Pharmacist Mode the pharmacist selects the language on the verify screen; in Patient Mode the patient selects it by voice. The plan view stays wordless. | M | Tamil plays and is checked by a fluent speaker; each added language is checked the same way. |

#### 3.1.7 Reminders and caregiver view
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-60 | The app shall play a reminder, for confirmed plans only, at configured slot times while open or installed. | S | Reminder fires at a demo-configured time. |
| FR-61 | The patient shall be able to confirm a dose with a text-free tap. | C | Tap logs an event. |
| FR-62 | A caregiver screen (text allowed) shall be shown in the demo as a static prototype with sample taken and missed doses per drug, labelled as a prototype. Live event tracking is optional, if time allows. | C | Mock screen renders per drug and slot, and is labelled as a prototype. |

#### 3.1.8 Mode selection and Patient Mode

| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-80 | The app shall open on a role-selection screen offering Pharmacist and Patient, each as a large icon button, with a button that speaks the choice in Tamil, Hindi and English. | M | From `/`, both journeys are reachable; the spoken prompt plays after one tap. |
| FR-81 | Pharmacist Mode shall keep the capture, verify, plan and marker-key journey of FR-01 to FR-47. | M | The pharmacist tests pass unchanged apart from the new entry screen. |
| FR-82 | Patient Mode shall let the patient choose Tamil, Hindi or English by hearing each option, without reading. | M | Tapping an option speaks its name in that language; the choice is used for all later audio. |
| FR-83 | Patient Mode shall give spoken prompts for positioning the paper, taking the photo, retaking it, waiting, errors and replaying. No step shall depend on written text. | M | A tester completes capture with the screen's written content hidden. |
| FR-84 | Patient Mode shall send the photo to the same `POST /extract` pipeline as Pharmacist Mode, with `mode=patient`. There shall be no patient-specific extraction logic. | M | One extraction code path; the response has `status: "unverified"` and `source: "patient_upload"`. |
| FR-85 | Patient Mode shall read the unverified extraction aloud, framed as what the computer read and not as an instruction, and allow it to be replayed. | M | The clip starts with the "not checked by a pharmacist" line and contains no instruction to take anything. |
| FR-86 | The readback shall not speak the value of a field that is in `needs_review` or could not be read. It shall say that part was not read clearly. | M | A flagged slot produces no count or time in the spoken text. |
| FR-87 | Before the preview, Patient Mode shall play the safety warning (Appendix E) in the selected language. When the warning has finished playing, the provisional preview shall be generated and shown, with no pharmacist step. | M | No preview before the audio ends; if the audio fails to play, the app stays on the warning and offers replay. |
| FR-88 | The provisional preview shall carry a persistent, wordless unverified/demo marking on every card and frame, visible at every scroll position, and a button that replays the spoken preview notice. | M | The marking is visible in greyscale and cannot be dismissed; a preview never looks like a confirmed plan. |
| FR-89 | The provisional preview shall come from a separate route, `POST /preview-plan`, which uses the server's stored Patient Mode extraction. The request carries only the extraction id and language. | M | Returns `status: "unverified"`, `source: "patient_upload"`, with confidence and `needs_review`; nothing is saved. |
| FR-90 | The backend shall refuse to make a confirmed plan from a Patient Mode extraction. | M | `POST /plan` with a `patient_upload` extraction id returns 403; a body with extra fields such as `confirmed` or `status` returns 422. |
| FR-91 | A provisional preview shall have no medication instruction audio, no reminders or chimes, no marker key and no stickers. | M | `/extract`, `/readback` and `/preview-plan` never call `make_clips()`; the patient flow never requests `POST /plan`. |
| FR-92 | The plan view shall render a confirmed plan when `status` is `verified`, and a provisional preview, always with FR-88 marking, when `status` is `unverified` and `source` is `patient_upload`. | M | Any other combination shows the error shape only. |
| FR-93 | A value that is in `needs_review` or could not be read shall not be drawn in the preview. It shall be shown as unclear, never as zero or empty. | M | A flagged slot shows the "unclear" picture, not dots or blank columns. |

#### 3.1.9 Operations
| ID | Requirement | Pri | Acceptance criterion |
|---|---|---|---|
| FR-70 | A **demo mode** shall replay cached extraction and voice responses for test prescriptions, in both modes. Spoken prompts and the warning are static audio files. In demo mode the prepared image file is chosen, not re-photographed, because the cache is keyed on the file. | M | Both journeys work with network disabled. |
| FR-71 | The system shall log extraction accuracy results for evaluation (section 4). | S | Eval script prints a results table. |

### 3.2 External interface requirements

**User interface**
- UI-1: Patient plan uses large touch targets (at least 48 px), high contrast, one drug per card, no scrolling for a typical plan.
- UI-2: Verify screen is text-based and shows confidence highlighting.
- UI-3: Layout works on a 360 px wide phone and a laptop.
- UI-4: Patient Mode screens (role choice, language, capture, readback, warning) use large icon buttons and spoken prompts. They should show no words; language buttons may show a letter of the script as decoration.
- UI-5: Audio starts only after a tap (browser rule), so each journey begins with a tap and every screen has a replay button.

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
| NFR-10 | The system shall never present an unconfirmed or flagged field to the patient as part of a medication plan or instruction. Unverified data reaches the patient only in the Patient Mode readback and provisional preview, framed by FR-85 to FR-93; flagged values are neither spoken nor drawn there (FR-86, FR-93). | M |
| NFR-11 | The system shall never invent or infer a dose not present in the prescription. | M |
| NFR-12 | The system shall contain no diagnosis, dose-change or drug-interaction advice. | M |
| NFR-13 | The system shall display an "aid, not advice" notice on operator screens. | M |
| NFR-14 | Zero unsafe dose errors (wrong slot, count or food relation reaching a confirmed plan or a provisional preview without a flag) on the hand-written test set. | M |
| NFR-15 | Verification status and source shall be set by the server, never taken from the client. A client flag such as `confirmed: true` is not proof of verification. | M |
| NFR-16 | The app shall never present a provisional preview as pharmacist-approved, clinically validated or safe to follow. | M |
| NFR-17 | The prototype shall be described as a prototype: `/plan` has no authentication, so the server guard stops mistakes in the app, not a deliberate attacker. | M |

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
| NFR-32 | Uploaded prescription images shall be deleted after extraction unless the operator saves them; retention **TBD**. Patient Mode extractions shall be held in memory only, never saved as plans. Cached readback clips contain prescription content and stay in the git-ignored data folder. | S |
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
| NFR-50 | Voice sentence templates, readback wording, spoken prompts and the safety warning shall be defined per language and reviewed by a fluent speaker before the demo. No machine-only translation. | M |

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
- A development fixture for the preview shape (`fixtures/preview.json`): mocked medicines, including one with an unclear value.
- A test pack of 10 or more mocked prescription images (printed and handwritten) with answer keys.
- Source datasets and licences are listed in `05_Dataset_Research.md`.

---

## 4. Verification

### 4.1 Methods
| Method | Used for |
|---|---|
| Unit tests (pytest) | Shorthand table, schema validation, `needs_review` rules, readback wording |
| API tests (pytest) | Mode and status handling, the `/plan` guard, the preview route (FR-84, FR-89 to FR-91, FR-93) |
| Automated UI test (Playwright) | No-text rule on patient plan (FR-45); Patient Mode never calls `POST /plan`; warning gate (FR-87); preview marking (FR-88) |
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
| FR-80 to FR-83 | Demonstration; capture test with written content hidden |
| FR-84, FR-89 to FR-91, FR-93, NFR-15 | API tests in `test_api.py` |
| FR-85, FR-86, NFR-50 | `test_voice.py`; fluent-speaker listening check |
| FR-87, FR-88, FR-92, FR-93, NFR-16 | Playwright patient-flow test and demonstration |
| NFR-14 | Hand-written set review: any unsafe error fails the build |
| NFR-20 | Comprehension test with 3 to 5 people |

### 4.3 Definition of done for the demo
**Pharmacist Mode**
1. Photo to plan works on at least 5 of 5 prepared test prescriptions.
2. A flagged field, including a model/table disagreement or low confidence, blocks plan generation until confirmed.
3. A pharmacist's edit appears in the plan, with unique markers and audio.

**Patient Mode (Tamil)**

4. Role choice, language choice and capture work by icons and spoken prompts.
5. The readback plays, then the warning; the preview appears only after the warning ends.
6. The preview matches the uploaded photo's reading, is marked as unverified on every card, shows unclear values as unclear, and has no dose audio or reminders.
7. `POST /plan` with the patient's extraction still returns 403.

**Both**

8. The no-text test passes on a confirmed plan and on a provisional preview.
9. Voice plays in the chosen language, online and cached; the whole of both journeys works with Wi-Fi off in demo mode.
10. A fluent speaker has checked every clip used in the demo.
11. Evaluation numbers are produced and shown honestly, with the hand-written set reported separately.

---

## Appendix A: Data dictionary (`schema.json` draft)

There is one medicine schema for both modes. Verification and source sit on the extraction or plan, not on each medicine. `schema.json` does not exist in the repository yet; Person 3 creates it from this table and [the team contract](plans/00_start_here.md).

**Extraction and plan level**

| Field | Type | On | Set by | Values / notes |
|---|---|---|---|---|
| `extraction_id` | string | extraction, `/plan` request | server | Required. Lets the server remember which mode an extraction came from |
| `status` | enum | extraction, plan | server | `unverified` (extraction and provisional preview), `verified` (confirmed pharmacist plan) |
| `source` | enum | extraction, plan | server | `pharmacist_upload`, `patient_upload`, `pharmacist_review` |
| `plan_id` | string | confirmed plan | server | Generated ID, no patient identifiers (replaces `prescription_id` of v0.1). A preview has none |
| `language` | enum | plan, requests | client | `ta`, `hi`, `en` (decided 10 Dec) |
| `needs_review` | array | extraction, preview | derived | Field paths that are uncertain or need confirmation |

The `mode` form field on `/extract` (`pharmacist` or `patient`) is required and only decides `source`. It is not proof of who is holding the phone.

**Medicine level** (M = always present, O = may be empty or `null`, D = derived by the server)

| Field | Kind | Type / values |
|---|---|---|
| `name` | O | string; `null` if unreadable |
| `strength` | O | string |
| `form` | M | enum, below |
| `sig_text` | O | dosing instruction exactly as written, without name or strength |
| `slots`, `food`, `days`, `as_needed`, `flags` | D | from the shorthand table |
| `notes` | O | operator screen only |
| `confidence` | M on extraction | from Gemini |
| `marker_colour`, `marker_shape` | D | confirmed plans and previews, never an extraction |
| `audio` | D | confirmed plans only |

These are proposed fields: no schema or server exists yet. In a preview, `name`, `slots`, `food` and `days` are `null` when listed in `needs_review`; `confidence` is kept.

| Field | Type | Values / notes |
|---|---|---|
| `drugs[]` | array | One item per medicine |
| `drugs[].name` | string | As written on the prescription |
| `drugs[].strength` | string | For example "500 mg" |
| `drugs[].form` | enum | tablet, capsule, syrup, injection, drops, other |
| `drugs[].marker_colour` | enum | Assigned by the system, unique per plan. Starting set: blue, orange, black, yellow, pink (final set **TBD**) |
| `drugs[].marker_shape` | enum | Assigned by the system, unique per plan. Starting set: circle, square, triangle, star, diamond |
| `drugs[].slots` | object | `morning`, `noon`, `night`: number, 0 to 4, halves allowed |
| `drugs[].food` | enum | before, after, any |
| `drugs[].sig_text` | string | As written; input to the shorthand table |
| `drugs[].flags` | array | Any of `qid`, `sos`, `stat` |
| `drugs[].days` | integer or null | Course length; `null` if it could not be read |
| `drugs[].as_needed` | boolean | SOS/PRN |
| `drugs[].notes` | string | Free text, operator screen only |
| `drugs[].confidence` | object | 0 to 1 per field |
| `drugs[].audio` | object | Confirmed plans only: a clip path or `null` for `morning`, `noon`, `night` |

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
| ½, 1/2 | Half tablet | 0.5, always `needs_review` (FR-21) |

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
| Patient follows the unverified readback or preview as if checked | High | High | Spoken warning before the preview, persistent marking, flagged values hidden, no dose audio, reminders or stickers; demo use with mock prescriptions only |
| A confident misreading (no flag) appears in the preview | Medium | High | Only a pharmacist check would catch it; say so, and require verification before real use |
| Unverified data reaches `POST /plan` | Low | High | Patient flow never calls it; server returns 403; extra fields rejected |

## Appendix D: Open issues (TBD)
1. ~~Team name.~~ Decided 10 Dec: internshippls.
2. ElevenLabs support and voice quality for Hindi and Tamil (languages decided 10 Dec).
3. Adaption base models, hosting, inference and evaluation tools.
4. API rate limits and quotas for Gemini and ElevenLabs.
5. Image retention policy.
6. Applicable regulations for a real deployment.
7. Event rules on pre-built code and AI-assisted coding; judging criteria; pitch length; Round 1 deadline.
8. Whether a patient who cannot read understands the wordless unverified marking. A picture schedule may be followed even after the spoken warning. Test it with people, and decide whether it is acceptable even for a demo.
9. How a patient who cannot read picks "Patient" on the first screen (assumed: icons plus a spoken prompt in three languages; in practice someone may hand over the phone).
10. Whether drug names spoken inside a Tamil or Hindi readback are intelligible (needs the fluent reviewer).
11. `dataset/shorthand.py` and `dataset/generate_dataset.py` use a different medicine format from this appendix (flat `morning`/`noon`/`night`, `meal` values, extra forms). The team must choose one, or add an adapter.
12. A real product needs pharmacist authentication and a trustworthy verification record, and pharmacist verification before any patient-facing schedule (deferred).
13. Reviewed Tamil and Hindi translations of the new warning and preview notice do not exist yet.
14. The label on the preview is pictorial because the plan view allows no text (FR-45). A written "DEMO" or "UNVERIFIED" label would break that rule.

## Appendix E: Safety warning (baseline wording)

> "This prescription has been interpreted using AI and has not been verified by a pharmacist. The following is an unverified demonstration preview, not a confirmed medication schedule. Please consult a qualified pharmacist before taking any medication."

Spoken in the selected language. The English wording above is the baseline; Tamil and Hindi translations must be made and checked by a fluent speaker. It is never shown only as text.

Preview notice, replayed from the preview screen:

> "This preview has not been checked by a pharmacist. Ask a qualified pharmacist before taking any medicine."
