# Chitra Rx: Project Description

**Event:** Unscripted 2026, HealthTech Buildathon (Microsoft Innovations Club and TEDxVIT Chennai)
**Date and venue:** 15 December 2026, VIT Chennai, offline, 8-hour build
**Track:** 02 · Care for Patients Who Can't Read
**College:** VIT Chennai
**Team name:** internshippls
**Lead:** Mohammed Tawheed (24BDS1201)
**Members:** Paramash C N (24BDS1160), Shantantu Atalbihari Baddar (24BDS1115), Hridhayansh Reddi Bommana (24BDS1028), Partha V J (24BDS1048)

> This file mirrors the Round 1 idea-submission PPT (`ChitraRx_Unscriptedideapitch.pptx`).

---

## Track problem statement (from the brief)
Turn a doctor's prescription into a medication plan that a patient who cannot read can follow on their own, using pictures, colours, sounds and voice in their own language. **The final plan for the patient must contain no text at all.**

Build for: patients who can't read, caregivers, pharmacists.

---

## 01 · The problem

### What's the problem?
- Patients who can't read leave the clinic with a prescription they can't understand. They guess doses, mix up medicines or stop treatment.
- Nobody finds out until something goes wrong: a missed dose, a double dose, a hospital visit.
- Even for literate patients, shorthand like 1-0-1, BD and AC is hard to decode.
- About 1 in 5 people aged 7+ in India is not literate (PLFS 2023-24 survey: 80.9% literacy).

### Who faces it?
- Elderly and low-income patients, rural and migrant families, and the caregivers and pharmacists who look after them.
- **Today they cope by:** asking a neighbour or child, memorising tablets by colour, or relying on the pharmacist's verbal advice, which is forgotten.

---

## 02 · Our solution

### In one line
A photo-to-pictogram medication coach that helps patients who can't read take the right medicine at the right time, with zero text.

> **Updated 15 Dec 2026:** the app now has two modes, Pharmacist and Patient. The Round 1 deck describes the pharmacist journey only and has not been changed.

### How it works
The app opens with a choice: **Pharmacist** or **Patient**.

**Pharmacist Mode**
1. Pharmacist snaps a photo of the prescription.
2. Gemini reads drug, dose, timing, food relation and days.
3. Pharmacist confirms the extracted items (safety check).
4. The app builds a wordless plan: sun / noon / moon blocks, pill-count dots, meal icons, a unique colour and shape sticker per medicine.
5. Tap a block to hear it in the patient's language; sounds remind at dose time.

**Patient Mode** (voice first, no reading)
1. The patient picks a language by ear and is talked through taking the photo.
2. The same pipeline reads it. The app says what it read, and that no pharmacist has checked it.
3. A spoken warning tells them to check with a pharmacist.
4. In the prototype, a separate prepared sample plan then shows what a checked plan looks and sounds like. It is not made from their photo.

### What makes it different?
- Wordless by design, not translated text.
- A plan is made from a prescription only after a human check.
- A patient who can't read can hear what the app read, and hear that it is unchecked.
- Voice and sounds in the patient's language.
- Works from a photo of any prescription, no hospital integration.

---

## 03 · Impact

| | Figure | Meaning | Status |
|---|---|---|---|
| **Reach** | 1 in 5 | Indians aged 7+ can't read (PLFS 2023-24) | Sourced |
| **Change** | < 30 s | Prescription photo to patient plan | **Target**, not measured |
| **Cost** | ₹0 | To the patient; runs on any smartphone | **Target** |

### How we'll measure it
- **Comprehension test:** patients point to what to take and when. Target 90% or more correct, compared with the same test using a paper prescription.
- **Extraction accuracy:** field-level 95% or more on a held-out set of test prescriptions, with zero unsafe dose errors.
- **Adherence:** reminder taps on time. Caregiver view is a prototype in the demo, measured in a pilot.

---

## 04 · Adaption (how we'll train our model)
Use Adaption credits ($1,250 per participant) to fine-tune a small model that turns noisy prescription text into a safe schedule.

| Step | Plan |
|---|---|
| **01 Data** | Synthetic prescription text with shorthand (BD, 1-0-1, AC), about 5-10k rows. No real patient data. |
| **02 Prepare** | Normalise shorthand to one JSON schema (drug, dose, slot, food, days). Split 70 / 10 / 20 (train / validation / test), plus a hand-written test set of 15 to 20 lines. |
| **03 Train on Adaption** | Adaption's data tools and AutoScientist tune a small base model to output a cross-check schedule JSON. The table stays the source of truth. |
| **04 Test** | Field-level accuracy of 95% or more, zero unsafe dose errors, compared with the untuned base model. |

> Gap to verify: I could not confirm exactly which base models and data types Adaption's platform supports. Check the dashboard before relying on this plan.

---

## 05 · Architecture

Two journeys, one backend pipeline, one safety boundary. The schedule comes from the shorthand table; the model cross-checks it. An uploaded prescription becomes a plan only after the pharmacist verifies it.

```
Pharmacist photo --\                                            /--> Pharmacist verifies --> Wordless plan
                    >--> Gemini --> Shorthand table + model --<
Patient photo -----/                (result is unverified)      \--> Spoken readback + warning (stops here)

Prepared verified sample --> Wordless plan (Patient Mode demo only)
```

Plans are stored in Firebase. Voice clips are cached per language for offline playback.

---

## 06 · Tech stack

| Layer | Choice |
|---|---|
| Frontend | React PWA, SVG pictograms |
| Backend | FastAPI (Python) |
| AI and models | Adaption fine-tuned model, Gemini vision |
| Database | Firebase |
| Hosting / cloud | Vercel, Render (free tiers); local fallback |
| Other | ElevenLabs voice, Web Audio cues, curated drug icon and colour map |

---

## Optional: Gemini API and ElevenLabs (special mention awards)

**Gemini API**
- Reads handwritten or printed prescriptions straight from a photo.
- Returns structured JSON: drug, dose, timing, food relation, days.
- Flags low-confidence fields so the pharmacist must confirm them.

**ElevenLabs**
- Speaks each dose block in the patient's language when tapped.
- Speaks the Patient Mode prompts, readback and safety warning.
- Voice clips are cached so plans work offline.

---

## Extra: safety and user journey
- **Pharmacist journey:** doctor writes Rx, pharmacist snaps a photo, confirms the items, patient gets a wordless plan, hears it in their language, gets reminders; caregiver sees missed doses (prototype in the demo).
- **Patient journey:** patient picks a language, photographs the Rx with voice help, hears what was read and that it is unchecked, then tries the sample plan.
- **Never guess:** low-confidence or ambiguous fields force a human check.
- **Aid, not advice:** no diagnosis and no dose changes; the doctor's prescription is the source of truth.
- **Prototype limits:** pharmacist verification is simulated, with no login.
- **Privacy:** training uses synthetic data only; no real patient records.

---

## Sources
- PLFS 2023-24 literacy rate (80.9%, age 7+), as reported by Deccan Herald: https://www.deccanherald.com/opinion/editorial/literacy-is-rising-but-we-can-do-better-3597934
- Adaption AutoScientist coverage: https://pulse2.com/adaption-autoscientist-automates-model-training-and-ai-research-loops/
