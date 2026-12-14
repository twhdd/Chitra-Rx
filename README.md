# Chitra Rx

A photo-to-pictogram medication coach for patients who can't read. A photo of a prescription becomes a medicine plan made of pictures, colours and voice, with no text on the patient's screen.

Built for **Unscripted 2026**, the HealthTech Buildathon at VIT Chennai, Track 02: *Care for Patients Who Can't Read*.

> **Status:** planning stage. The documents are in this repo; the app is not built yet.

## The problem

About 1 in 5 people in India aged 7 and above can't read (PLFS 2023-24). Many leave a clinic with a prescription they can't understand, then guess doses, mix up medicines or stop treatment. Shorthand such as `1-0-1`, `BD` and `AC` is hard to decode even for people who can read.

## How it works

1. A pharmacist or caregiver photographs the prescription.
2. Gemini reads the drug, dose, timing, food relation and number of days.
3. A shorthand table sets the schedule, and a small fine-tuned model cross-checks it.
4. The pharmacist confirms the items. The patient sees nothing before this.
5. The app builds a wordless plan: morning, noon and night blocks, pill-count dots, meal icons, and a unique colour and shape for each medicine.
6. The patient taps a block to hear it in Hindi or Tamil.

```text
Prescription photo -> Gemini vision -> Shorthand table -> Pharmacist check -> Patient plan
                                       + model check                         (icons + voice)
```

## Safety rules

- **No text** on the patient view: no words, numerals or labelled buttons.
- **Never guess a dose.** Unclear fields are sent to a person to review.
- **The pharmacist confirms** every plan before the patient sees it.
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
| [Flow diagram](docs/chitra_rx_flow.html) | One-page view of pharmacist, app and patient |

## Team internshippls

VIT Chennai: Mohammed Tawheed (lead), Paramash C N, Shantantu Atalbihari Baddar, Hridhayansh Reddi Bommana, Partha V J.
