# Chitra Rx: Analysis of the Docs

**Date:** 6 Dec 2026
**Scope:** Read-only review of `docs/01` to `docs/05`. No code or docs were changed to produce this file.

> **Updated 15 Dec 2026** for the two-mode workflow. Section 1 and section 9 describe the current design. Sections 2 to 8 are the 6 to 10 Dec analysis, kept as history; where they differ, the SRS and team guides win.

---

## 1. What the project is

**Chitra Rx** is a photo-to-pictogram medication coach for patients who cannot read. It is an entry for **Unscripted 2026, Track 02 (Care for Patients Who Can't Read)**: an 8-hour offline build at VIT Chennai on **15 Dec 2026**.

**The problem:** about 1 in 5 Indians aged 7+ cannot read (PLFS 2023-24, 80.9% literacy). Patients who cannot read leave with a prescription they cannot follow, so they guess doses, mix up medicines or stop treatment. Even literate patients find shorthand (1-0-1, BD, AC) hard to decode.

**The flow** (two modes, chosen on the first screen; steps 1 to 3 are shared):
1. A photo of the prescription is taken in **Pharmacist Mode** or **Patient Mode**.
2. **Gemini vision** extracts drug, strength, form, timing, food relation, days and per-field confidence.
3. **Normalise:** a deterministic shorthand table is the source of truth. An **Adaption fine-tuned model** is a second opinion. If they disagree, the item is flagged. The result is **unverified**.
4. Pharmacist Mode: the **pharmacist verifies** each row. No plan is made from the prescription before this step.
5. Patient Mode: the app reads the unverified result aloud, plays a safety warning, and never makes a plan from it. A **separate predefined verified sample plan** demonstrates the patient experience.
6. The app renders a **wordless plan** (verified plan or sample): sun / noon / moon columns, dots for counts, a colour plus a unique pill shape per drug, and meal icons.
7. The patient taps a block to hear it in their language (**ElevenLabs** voice, cached). Sounds remind them at dose time. An optional caregiver view shows missed doses.

**Hard rules that never bend:**
- The patient plan view has zero visible text, numerals or labelled buttons.
- Never guess a dose. Ambiguous or low-confidence fields go to `needs_review`.
- The schedule comes from the table; the model only cross-checks it.
- No plan is made from an uploaded prescription before pharmacist confirmation. An unverified reading never becomes an actionable plan.

**Stack:** React PWA (Vite) with SVG pictograms, FastAPI backend, Gemini vision, Adaption fine-tuned small model, Firebase storage, Render/Vercel hosting, ElevenLabs voice, Web Audio cues.

**Team:** 5 people (roles A to E in doc 02). Lead: Mohammed Tawheed (24BDS1201). Members: Paramash C N (24BDS1160), Shantantu Atalbihari Baddar (24BDS1115), Hridhayansh Reddi Bommana (24BDS1028), Partha V J (24BDS1048). Team name: internshippls.

---

## 2. What each doc does

| Doc | Role | Key content |
|---|---|---|
| [01_Project_Description.md](01_Project_Description.md) | Mirror of the Round 1 idea-submission PPT | Problem, solution, impact table, Adaption plan, architecture, stack, safety |
| [02_Implementation_Plan.md](02_Implementation_Plan.md) | Build plan | Design rules, JSON data contract, modules 3.1 to 3.8, shorthand table, training plan, 8-hour timeline, roles, demo script, risks, prep checklist |
| [03_Claude_Code_Uses.md](03_Claude_Code_Uses.md) | How to use Claude Code in the build | Starter `CLAUDE.md`, no-text Playwright test, `.claude/settings.json` deny rules, workflow, cautions |
| [04_SRS_Chitra_Rx.md](04_SRS_Chitra_Rx.md) | Software requirements spec v0.1 | FR, NFR and AI requirements, data dictionary, shorthand rules, risk register, open issues |
| [05_Dataset_Research.md](05_Dataset_Research.md) | Dataset research (6 Dec 2026) | Conclusion: no public dataset fits, so training data is synthetic. Candidate sources and licences |

---

## 3. What is strong

- **Safety design is consistent across all five docs** (as of 6 Dec). The rules are never guess, human confirms first, the table comes before the model, and the pipeline degrades gracefully if Adaption or Gemini fails.
- **Honest metrics.** Impact figures (< 30 s, ₹0) are labelled as targets. Doc 05 and doc 03 both warn about inflated metrics from synthetic data, and the plan keeps a separate hand-written test set.
- **Testable no-text rule.** Doc 03 gives a Playwright check, and doc 02 requires it to run before any patient-view commit.
- **Colour-blind design.** Every drug gets a colour and a unique pill shape (NFR-21 at priority M).
- **Demo resilience.** Demo mode (`DEMO_MODE=1`) replays cached Gemini and ElevenLabs responses. Pre-generated voice clips play offline.
- **Clear day-of plan.** The 8-hour timeline has a cut rule: if the happy path is not working by hour 3, drop the optional parts.
- **Traceability.** The SRS maps requirements to tests, and the data dictionary matches the plan's schema.

---

## 4. Gaps and inconsistencies

Each item lists the location and a suggested fix. Items are ordered by how much they matter for patient safety and for the demo.

### 4.1 Safety and the shorthand table

1. **OD handling conflicts between docs.** The plan's table ([02 line 79](02_Implementation_Plan.md)) says `OD, QD → morning (default)` with no confirm step. The SRS ([04 line 318](04_SRS_Chitra_Rx.md)) says "morning (default), confirm". But FR-21 ([04 line 128](04_SRS_Chitra_Rx.md)) lists the cases that must go to `needs_review`, and OD is not on that list. **Fix:** decide whether OD is flagged, then make all three places say the same thing.
2. **`x 1/12` collides with `1/2`.** The plan's example `Tab Metformin 500 1-0-1 AC x 1/12` ([02 line 93](02_Implementation_Plan.md)) uses `1/12` to mean one month. The table has `½, 1/2` for half a tablet. A naive parser could read `1/12` as a fraction of a tablet, which is a dose error. **Fix:** add an explicit duration rule for `x N/12` (months) and a test for it.
3. **QID and the three-slot model.** QID is flagged for review, which is correct. But the data contract has only three slots, so a four-times-daily drug has no representation in the plan even after the pharmacist edits it. **Decided 8 Dec:** QID is out of scope; recorded in the SRS and plan.
4. **Missing shorthand cases.** The table has no entries for 4-times-daily words in other forms, bedtime versus noon wording, or `1-0-0-1`-style four-position patterns. **Fix:** list the supported set explicitly, and send everything else to review.
5. **Wrong-drug risk is invisible to the patient.** The plan shows no drug name. Matching the physical strip to the icon relies on coloured stickers (FR-46). That requirement is priority **S** ([04 line 150](04_SRS_Chitra_Rx.md)). Since a wrong drug is a serious safety error, **Fix:** raise FR-46 to **M**.
6. **The no-text test has holes.** It checks `innerText`, `svg text`, `[title]`, `img` and button text. It does not check `aria-label` (the doc leaves this open), CSS-generated `content:`, or text drawn into SVG `<image>` assets. **Fix:** add a CSS and aria check to the test, and decide the aria-label policy now.

### 4.2 Patient experience

7. **Reminder notifications may break the no-text rule.** A PWA notification needs a title or body, which is text on the patient's screen or lock screen. Also, iOS Safari does not fire background reminders for a closed PWA without push (to verify). **Fix:** for the demo, use in-app audio and chimes only, and state that notifications are a later step.
8. **Language selection without text.** No doc explains how a patient picks their language without reading. **Fix:** use a flag or script-sample picker, or a voice-first chooser, and add it to the SRS.
9. **Half and quarter tablets.** The plan says half-filled pill icons (doc 02) but does not cover quarter tablets, or how a half dose is said aloud. **Fix:** add the icon and voice wording to the SRS.
10. **Voice templates need a fluent reviewer, but this is priority S.** NFR-50 ([04 line 237](04_SRS_Chitra_Rx.md)) says a fluent speaker must review the templates. A wrong word in a dose sentence is a safety issue, so **Fix:** raise NFR-50 to **M**.
11. **Caregiver view has inconsistent priority.** Doc 01 presents it as part of the core user journey. The SRS treats it as priority C, and doc 02 marks it optional. **Fix:** pick one priority and state it in all three.
12. **Icons can be misread.** Doc 02 notes this and plans a 3 to 5 person comprehension test. Nothing in the SRS makes that test a requirement. **Fix:** make it a must-have for the demo, or be honest that it is a sample.

### 4.3 Architecture and scope

13. **Hosting is unclear.** Doc 01 lists "Render, Vercel" as hosting. Storage is Firebase. Nothing says which service hosts the FastAPI backend and which hosts the PWA. **Fix:** name one host per service.
14. **Latency targets do not match.** NFR-01 gives extraction 20 s ([04 line 199](04_SRS_Chitra_Rx.md)) against a 30 s end-to-end target. That leaves 10 s for verify, render and voice, and the verify step is human. **Fix:** state the end-to-end budget per step.
15. **Image retention is TBD.** Prescription photos are personal data, even if the demo uses mock prescriptions. The SRS leaves retention open. **Fix:** decide now, and default to delete after the demo.
16. **Team is unnamed, but five roles are planned.** Roles A to E assume five people. If the team has four, doc 02 says to merge B into A, but the owners of each module are not named. **Fix:** name an owner for each module.

### 4.4 Data and evaluation

17. **Adaption's value is unproven and possibly circular.** The labels for the synthetic training data come from the same table logic the generator uses. So the model may mostly relearn the table. The honest number is the hand-written set, which is only 15 to 20 lines. "Zero unsafe errors" on 20 lines is a weak claim. **Fix:** report it as a small pilot, and report the gain over the untuned base model in the demo.
18. **Dataset licences are mostly unverified.** The BD word dataset is ODbL and Bangladeshi, and covers word crops only. n2c2 is gated. MedNERF is CC BY-NC-SA, which may block commercial use. **Fix:** verify each licence before use, and use only what is clearly allowed.
19. **Metrics are not yet defined as code.** Doc 02 defines "field-level exact match", but there is no written rule for what counts as a match (for example, "1 tab" versus "1"). **Fix:** write the scoring rule into the eval script spec.

### 4.5 Process and rules

20. **Unstop rules are unread.** The prep checklist includes building a generator, a test pack, a `CLAUDE.md` and a repo before 15 Dec. Event rules on pre-built code and AI-assisted coding may limit this. Doc 02 and doc 03 both say to check first, and that has not happened yet.
21. **Round 1 PPT deadline is unknown.** Doc 02 lists it as an open question.
22. **Prep checklists are empty.** The checklists in doc 02 (section 10) and doc 05 (section on pre-15 Dec actions) are all unchecked.
23. **Judging criteria, pitch length and the demo time limit are unknown.** These affect how the demo and deck are built.

---

## 5. Unverified items

Each item below is stated in the docs as a hope or an assumption. None has been confirmed.

| Item | Why it matters | Where it is claimed |
|---|---|---|
| ElevenLabs support for the chosen language (Tamil or Hindi) | Voice is a core feature | Doc 02 section 3.6, doc 02 section 10 |
| Adaption base models, hosting and inference | The "trained model" claim depends on this | Doc 01 "Gap to verify" note |
| Adaption credits ($1,250 per participant) and the referral link | Training budget | Doc 01 section 04 |
| Gemini API quota and structured-output support | Extraction depends on it | Doc 02 section 3.2 |
| Dataset licences (most of doc 05) | Legal use of training and test data | Doc 05 |
| Unstop rules on AI-assisted coding and pre-built tooling | Decides how much prep is allowed | Doc 02 section 10, doc 03 |
| Judging criteria, pitch length, Round 1 deadline | Shapes the deck and demo | Doc 02 section 12 |

---

## 6. Suggested priority (next 9 days)

1. **Read the Unstop rules today.** They decide how much prep the team can do before 15 Dec.
2. **Make the "hello world" calls.** Test ElevenLabs in the target language (Tamil or Hindi), and check the Adaption dashboard for base models and hosting. Test one Gemini extraction call. If any of these fail, change the plan now.
3. **Settle the table questions.** Decide OD handling and the `x 1/12` rule. (QID: decided, out of scope.) Then freeze `schema.json`.
4. **Fix the SRS priorities.** Raise FR-46 and NFR-50 to M. Decide the caregiver-view priority and the aria-label policy.
5. **Write the hand-written test set.** Write 15 to 20 realistic lines, kept out of the generator. This is the honest number for the demo.
6. **Build the 10-prescription test pack.** Use mocked prescriptions with no real patient details.
7. **Decide the demo scope.** Pick one language, use in-app audio for reminders, and drop push notifications.
8. **Name the module owners.** Assign A to E, or merge them for a team of four.
9. **Run a short comprehension check.** Show the icon plan to 3 to 5 people before the demo.

---

## 7. Open decisions for the team

- ~~Which language for the demo?~~ Decided 10 Dec: Hindi and Tamil, selectable.
- Is OD flagged for confirmation?
- Is the caregiver view in the demo?
- What is the image retention policy?
- Are aria-labels allowed in the patient view?

---

## 8. Prep checklist (6 to 15 Dec 2026)

Tick items off as they are done. Dates assume the build starts on 15 Dec. Owners are TBD until the team is named (item 8 in section 6).

### Day 1: Sun 6 Dec (today)
- [ ] Read the Unstop rules on AI-assisted coding and pre-built tooling. Write down what is allowed (decides everything below).
- [ ] Confirm the team name, members and the Round 1 PPT deadline on Unstop.
- [x] Demo language: Hindi and Tamil, selectable (10 Dec).

### Day 2: Mon 7 Dec
- [ ] ElevenLabs "hello world" in the demo language. Confirm the voice works and check the language list.
- [ ] Gemini "hello world": send one image, check it returns JSON that parses.
- [ ] Adaption dashboard: claim credits, check which base models and data types are supported. Note the answer in section 5.

### Day 3: Tue 8 Dec
- [ ] Decide the OD rule and the `x 1/12` rule. Record both in the SRS (Appendix B) and the plan (section 3.3).
- [x] QID scope: out of scope (recorded in the SRS).
- [ ] Decide the aria-label policy. Record it in the SRS.
- [ ] Raise FR-46 and NFR-50 to priority M in the SRS.
- [ ] Verify each dataset licence in doc 05. Keep only the clearly allowed ones.

### Day 4: Wed 9 Dec
- [ ] Freeze the draft `schema.json` (fields only, no code yet).
- [ ] Write the scoring rule for field-level exact match (for example, "1 tab" versus "1").
- [ ] Write 15 to 20 hand-written test lines. Keep them out of the generator.

### Day 5: Thu 10 Dec
- [ ] Assign module owners A to E (or merge for four people).
- [ ] Sketch the icon set on paper: sun, noon sun, moon, tablet, capsule, spoon, syringe, plate with arrow, half tablet.
- [ ] Choose the colour and pill-shape pairs for the demo drugs.

### Day 6: Fri 11 Dec
- [ ] Build the 10-prescription test pack with mocked data. No real patient details.
- [ ] Draft the `CLAUDE.md` and repo layout, if the Unstop rules allow it.
- [ ] Decide the image retention policy (default: delete after the demo).

### Day 7: Sat 12 Dec
- [ ] Set up an empty repo and a deployment target. Name one host for the backend and one for the PWA.
- [ ] Draft the no-text Playwright test, including CSS and aria checks.
- [ ] Draft the demo script (about 3 minutes) and the 3 to 5 person comprehension check.

### Day 8: Sun 13 Dec
- [ ] Run the comprehension check with 3 to 5 people. Record the results.
- [ ] Prepare the demo fallback: cached Gemini and ElevenLabs responses for the test pack.
- [ ] Check the pitch time limit and judging criteria on Unstop. Adjust the deck.

### Day 9: Mon 14 Dec
- [ ] Final scope freeze. Drop anything not on the demo path.
- [ ] Print the colour and shape sticker key.
- [ ] Dry-run the 8-hour timeline from doc 02 section 6. Confirm the hour-3 cut rule.
- [ ] Charge devices, confirm venue logistics, and pack the demo phone and printouts.

### Build day: Tue 15 Dec (see doc 02 section 6)
- [ ] 0:00 to 0:30: repo, keys working, schema frozen, roles confirmed.
- [ ] By 3:00: happy path works from a fixture. If not, drop optional parts.
- [ ] By 6:30: no-text test green, eval numbers collected.
- [ ] 7:30 to 8:00: buffer only. No new features.

---

## 9. Two-mode update (15 Dec 2026)

**What changed:** a role screen; a voice-first Patient Mode; `status` and `source` on extractions and plans; a server guard on `/plan`; a predefined verified sample plan.

**Earlier items this affects:** item 8 (language choice without reading) is now FR-82. NFR-50 (item 10) is now priority M. OD (item 1) is now "confirm" everywhere.

**New or still open** (not verified by anyone):

| Item | Why it matters |
|---|---|
| `dataset/shorthand.py` and the generator use a different medicine format from the contract, and do not flag OD or half doses | Model output will not match the table's; false flags or missed flags |
| A tapped clip in the sample plan sounds like a real instruction | A patient could follow it; consider an "example" prefix on each sample clip |
| New Tamil and Hindi sentences (prompts, warning, readback) need a fluent reviewer on build day | Patient Mode cannot be demonstrated honestly without them |
| Pharmacist verification is simulated | Say so to judges; `/plan` has no login |
| Patient Mode adds work to an 8-hour plan | Follow the cut order in plan section 6 |
