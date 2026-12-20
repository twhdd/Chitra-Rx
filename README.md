# Chitra Rx

A photo-to-pictogram medication coach for patients who can't read. A photo of a prescription, once a pharmacist has checked it, becomes a medicine plan made of pictures, colours and voice, with no text on the patient's plan screen.

Built for **Unscripted 2026**, the HealthTech Buildathon at VIT Chennai, Track 02: *Care for Patients Who Can't Read*.

> **Status (16 Dec):** frontend and backend are integrated and run locally. The sections below the quick start describe the design; some of it (PWA, Firebase, hosting, the Patient Mode sample plan) may not be built. The trained model is optional and runs locally with llama.cpp, see [docs/LOCAL_QWEN.md](docs/LOCAL_QWEN.md).

## Quick start (Windows PowerShell)

Needs Python 3.12+ and Node 20+. From this folder:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend\requirements.txt pillow
cd frontend; npm ci; cd ..
copy backend\.env.example backend\.env    # then add your Gemini and ElevenLabs keys and GEMINI_MODEL
```

Start the backend in one terminal and the frontend in another, then open http://localhost:5173.

```powershell
cd backend; ..\.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

```powershell
cd frontend; npm run dev
```

Demo script, offline demo mode, checks and troubleshooting: [docs/RUN_GUIDE.md](docs/RUN_GUIDE.md). Model: [docs/MODEL.md](docs/MODEL.md).

## The problem

About 1 in 5 people in India aged 7 and above can't read (PLFS 2023-24). Many leave a clinic with a prescription they can't understand, then guess doses, mix up medicines or stop treatment. Shorthand such as `1-0-1`, `BD` and `AC` is hard to decode even for people who can read.

## How it works

The app starts with a choice of **Pharmacist Mode** or **Patient Mode**. Both use the same backend: Gemini reads the photo, a shorthand table sets the schedule, and a small fine-tuned model cross-checks it. The result is always unverified.

**Pharmacist Mode**
1. The pharmacist photographs the prescription and checks the items.
2. After confirmation, the app builds a wordless plan: morning, noon and night blocks, pill-count dots, meal icons, and a unique colour and shape for each medicine.
3. The patient taps a block to hear it in Tamil or Hindi.

**Patient Mode** (voice first)
1. The patient picks a language by ear and photographs the prescription with spoken help.
2. The app says what it read and warns that no pharmacist has checked it.
3. In the prototype, a separate prepared sample plan then demonstrates the experience.

```text
Photo -> Gemini vision -> Shorthand table + model check -> UNVERIFIED
  Pharmacist Mode: -> Pharmacist check -> Patient plan (icons + voice)
  Patient Mode:    -> Spoken readback + warning   (never becomes a plan)
  Prepared verified sample -> Patient plan (Patient Mode demo)
```

## Safety rules

- **No text** on the patient view: no words, numerals or labelled buttons.
- **Never guess a dose.** Unclear fields are sent to a person to review.
- **The pharmacist confirms** a prescription before it can become a plan. An unverified reading never becomes one.
- **Prototype limit:** verification is simulated; there is no pharmacist login.
- **An aid, not medical advice.** No diagnosis and no dose changes.
- **No real patient data.** Training and testing use synthetic data only.

## Planned tech stack

| Layer | Choice |
|---|---|
| Frontend | React PWA with SVG pictograms |
| Backend | FastAPI (Python) |
| Prescription reading | Gemini vision |
| Cross-check model | Fine-tuned on Adaption |
| Voice and sound | ElevenLabs, Web Audio |
| Storage | Firebase |
| Hosting | Not decided |

## Targets

These are goals, not measured results.

- At least 90% of patients in a comprehension test point to the right medicine and time.
- At least 95% field-level extraction accuracy on held-out test prescriptions, with no unsafe dose errors.
- Under 30 seconds from photo to patient plan.

## Documents

| Document | What it covers |
|---|---|
| [Project description](docs/01_Project_Description.md) | Problem, solution and impact |
| [Implementation plan](docs/02_Implementation_Plan.md) | Architecture, data format and timeline |
| [Requirements (SRS)](docs/04_SRS_Chitra_Rx.md) | Functional and safety requirements |
| [Dataset research](docs/05_Dataset_Research.md) | Datasets and licences |
| [Flow diagram](docs/chitra_rx_flow.html) | One-page view of both modes and the safety boundary |
| [Team guides](docs/plans/00_start_here.md) | Contract, API and each person's steps |

## Team internshippls

VIT Chennai: Mohammed Tawheed (lead), Paramash C N, Shantantu Atalbihari Baddar, Hridhayansh Reddi Bommana, Partha V J.

To run and demo the app locally, see [docs/RUN_GUIDE.md](docs/RUN_GUIDE.md).
