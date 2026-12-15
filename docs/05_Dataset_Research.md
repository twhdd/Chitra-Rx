# Chitra Rx: Dataset Research

Researched 6 Dec 2026. **Licences and access were read from the pages cited; anything marked "verify" was not confirmed and must be checked on the source page before use.**

---

## 1. Bottom line

1. **No public dataset matches our exact task** (Indian prescription shorthand line → slot/food/days JSON). The Adaption training data therefore has to be **synthetic**, generated from real Indian medicine names plus the shorthand patterns in our table.
2. **The Adaption model should be trained on text, not images.** Reading handwriting is Gemini's job; the public handwriting datasets are best used to **test** Gemini's name reading, not to train a vision model.
3. The strongest open sources are: Indian medicine name lists (for realistic brand names), Bangladeshi handwritten word datasets (for OCR testing), the MIRAGE 100-prescription sample (Indian handwritten test images), and open annotated prescription text in French (for sig-structure ideas and a sanity test only).
4. The big clinical corpora (n2c2, i2b2) are **access-restricted** and mostly American discharge summaries, so they are a poor fit and probably unusable in 9 days.
5. Always keep a **hand-written test set** away from the generator, or accuracy numbers will be inflated.

---

## 2. What data each part of the system needs

| Component | Task | Data type | Train or test? |
|---|---|---|---|
| Gemini vision | Read handwriting/print to text | Prescription images | **Test only** (no training) |
| Adaption model | Messy sig/line text → schema JSON | Text lines + labels | **Train** (synthetic) |
| Shorthand table | Deterministic rules | Hand-built | Unit-tested |
| Voice | Dose, readback and prompt templates, safety warning | Hand-built | Reviewed by speaker |
| Plan comprehension | Icon clarity | People | User test |

---

## 3. Candidate datasets

### 3.1 Indian medicine names (for realistic brand names in synthetic data)

| Dataset | What it has | Size | Licence / access | Use |
|---|---|---|---|---|
| **A-Z Medicine Dataset of India** (Kaggle, shudhanshusingh) | Allopathy medicines, composition, type, manufacturer, price (Nov 2022) | 250K+ medicines | Licence not shown in sources, **verify** | Brand names, strengths, forms for the generator |
| **Indian Medicine Dataset** (GitHub, junioralive) | Name, price, manufacturer, type, pack size, composition | not stated | Licence **verify** | Same, alternative source |
| **Indian medicine data** (Kaggle, mohneesh7) | Sub-category, product name, salt composition, price, manufacturer, description | 195,605 rows | Licence **verify** | Same |
| **dmedhi/indian-medicines** (Hugging Face) | Name, composition, uses, side effects, image URL | not stated | Licence **verify** | Names and compositions |
| **revooda/indian-pharma-data** (Hugging Face) | Brand, manufacturer, price, composition, pack | about 254K rows | Licence **verify** | Names, pack forms |

**Fit: high for names.** They are scraped from commercial pharmacy sites, so check licences before redistributing anything; for a hackathon prototype, use them only to sample names locally.

### 3.2 Handwritten prescription images (to test Gemini's reading)

| Dataset | What it has | Licence / access | Fit |
|---|---|---|---|
| **MIRAGE sample** (arXiv 2410.09729) | Paper uses 743,118 simulated Indian handwritten records from 1,133 doctors; **only a 100-record sample was released** with labels | Public sample (100); full set from Medyug Technology, not public | **Best Indian test images**; find the link in the paper |
| **Doctor's Handwritten Prescription BD** (Kaggle, mamun1113; Mendeley zjjtptvn6f) | Cropped handwritten **medicine-name words** (Lance mirror lists 4,680 images, 78 medicine classes), with generic names | Kaggle metadata: ODbL v1.0, free for educational and research use | Good for name-reading tests; words only, Bangladesh |
| **RxHandBD** (Mendeley dsb5r6vskg; Zenodo 18478741) | 5,578 cropped handwritten words, 1,559 unique entries (generics, brands, dosage forms, clinical instructions) | Licence **verify** (not shown) | Includes instruction words; image size differs between Mendeley (512 px) and Zenodo (128 px) pages |
| **Image-to-Text Bilingual Dataset from Medical Prescriptions** (Mendeley tg2hm7n2bs) | 600 handwritten prescriptions with Bangla and English annotations, patient identifiers blacked out | Licence **verify** | Full-page images; useful for end-to-end tests despite Bangla |
| **Roboflow "Doctors Handwritten Recognition"** and similar | Detection/recognition projects | Per-project, **verify** | Optional extras |
| **Classification of handwritten vs printed text in Rx** (IEEE DataPort, Jadavpur University) | Localised text regions from prescriptions | Account/terms **verify** | Optional (layout handling) |

**Caveats:** most are word crops from Bangladesh, not full Indian prescriptions, so they under-represent page layout and dosing lines. A study noted in the MIRAGE paper reports abbreviations contribute heavily to medicine-name errors, which supports having the verify screen.

### 3.3 Annotated prescription text (for sig structure and sanity checks)

| Dataset | What it has | Licence / access | Fit |
|---|---|---|---|
| **n2c2 2018 Track 2** (medication extraction) | Discharge summaries, 303 train and 202 test; entities: drug, strength, dosage, frequency, route, form, duration, reason, ADE | Access via Harvard DBMI portal (data-use agreement) | Gold standard for medication fields, **but US hospital notes and gated**, unlikely usable in time |
| **n2c2/i2b2 2009 Medications** | Medication, dosage, mode, frequency, duration, with relations | DUA, not public | Same limitation |
| **MedNERF** (Hugging Face, Posos) | Under 1,000 **French** prescription lines annotated Drug/Strength/Form/Dosage/Duration/Frequency | CC BY-NC-SA 4.0 (non-commercial) | Open, tiny; useful to see how sigs are annotated |
| **PxCorpus / PxSLU** (Zenodo, Hugging Face) | About 4 hours of **spoken** French prescriptions, 903 sessions, 55 participants, with slot labels | CC BY 4.0 | Open; spoken, French, so low direct fit |

**Fit: low for training.** Useful mainly to copy annotation ideas (what a "frequency" or "duration" span looks like).

### 3.4 Reference vocabularies and terminology

| Resource | What it has | Licence / access | Use |
|---|---|---|---|
| **RxNorm API** (US NLM) | Normalised drug names and forms | API needs no licence with one exception; full release needs a free UMLS licence | Map generic names and forms; US-centric |
| **RxTerms** | Prescribing-friendly drug interface terms incl. common abbreviations and synonyms | Free; catalogue lists ODbL | Abbreviation and form vocabulary |
| **MeDAL** (medical abbreviation disambiguation) | PubMed abstracts with abbreviations, 14M+ examples | Licence "unknown" on Hugging Face; NLM terms apply | **Skip**: abstracts, not prescriptions |
| **IndianDrugMCQA** (Eka Care, Hugging Face) | 1,512 questions: brand → generic composition | **verify** | Optional quiz to test brand/generic knowledge |

### 3.5 Handwriting resources for building our own test images

| Resource | Notes |
|---|---|
| **IAM Handwriting Database** | Free for **non-commercial research**, registration requested; general English handwriting, not medical |
| **Handwriting fonts** | Common technique: render text with open handwriting fonts and distort it to simulate handwriting; check each font's licence |
| **Hand-made test pack** | Team members write 10 to 20 prescriptions themselves, with mocked drug names; most realistic and fully licence-safe |

---

## 4. Recommended training and test data for Adaption

### 4.1 Training set (synthetic text, 5,000 to 10,000 lines)

Generator inputs:
- Brand and salt names sampled from the Indian medicine lists (3.1).
- Sig patterns from our shorthand table: OD, BD, TDS, HS, 1-0-1, 0-0-1, AC, PC and so on.
- Forms and strengths (tablet, capsule, syrup, injection; 5 mg, 500 mg, 5 ml).
- Duration phrases: "x 5 days", "for 1 week", "x 1/12".
- Noise: typos, dropped spaces, mixed case, OCR-style confusions (1/l/I, 0/O), extra text, abbreviations like "Tab.", "Cap.", "Syp.".

Each line gets an **exact label** (schema JSON) because it is generated from the label.

Optional: have an LLM paraphrase generated lines to add variety. Adaption's own dataset tooling may help (see its Adaptive Data and dataset-generation products); exact features and pricing **verify**.

### 4.2 Splits
| Split | Share | Source |
|---|---|---|
| Train | 70% | Generator |
| Validation | 10% | Generator |
| Test (synthetic) | 20% | Generator |
| **Test (hand-written)** | 15 to 20 lines | **Written by hand, never seen by the generator** |

### 4.3 Test images for the whole pipeline (not for training)
- 5 to 10 team-made prescriptions (printed and handwritten). At least two are for Patient Mode, with medicines different from the predefined sample plan, so the two are visibly unrelated.
- The same images serve both modes, because extraction is shared.
- The 100-record MIRAGE sample, if the download link works.
- A few pages from the 600-image bilingual dataset (note the language mismatch).
- Word crops from the BD datasets to spot-check medicine-name reading.

### 4.4 Metrics (from the SRS)
Schema validity 100%; field-level exact match 95% or more; **zero unsafe dose errors on the hand-written set**; gain over base model reported as measured.

---

## 5. Risks and cautions

| Issue | Why it matters | Mitigation |
|---|---|---|
| **Synthetic = inflated scores** | Test set from the same generator as training looks near-perfect | Separate hand-written set; report it separately |
| **Licences unclear** | Several Kaggle/GitHub/Hugging Face lists show no licence in the sources | Verify on each page; use locally for sampling only; do not redistribute |
| **Non-commercial terms** | MedNERF (CC BY-NC-SA), IAM (non-commercial research) | Fine for a hackathon prototype; revisit before any real deployment |
| **Bangladesh, not India** | Different brands, scripts, handwriting | Treat as OCR stress tests only |
| **Word crops, not pages** | Do not test layout or dosing lines | Add full-page test images |
| **Gated clinical corpora** | n2c2 and i2b2 need data-use agreements | Do not plan around them |
| **Patient privacy** | Real prescriptions carry identifiers | Use only anonymised public sets or mocked pages |
| **Stale price/availability fields** | A-Z dataset prices are as of Nov 2022 | We use names only, not prices |

---

## 6. Action list (before 15 Dec)

- [ ] Open each Indian medicine dataset page and note its licence.
- [ ] Download the MIRAGE paper's 100-sample link and check the labels.
- [ ] Download the BD word dataset (ODbL) for name-reading spot checks.
- [ ] Write 15 to 20 hand-written sig lines with answer keys.
- [ ] Make 10 mocked prescription images (printed and handwritten).
- [ ] Write the generator script and produce 5 to 10k labelled lines.
- [ ] In the Adaption dashboard, check which base models and dataset formats it accepts, and its evaluation tools.
- [ ] Decide whether to apply for n2c2 access (probably not worth it for this timeline).

---

## Sources

- Doctor's Handwritten Prescription BD (Mendeley): https://data.mendeley.com/datasets/zjjtptvn6f
- Lance mirror of the BD dataset with licence note: https://docs.lancedb.com/datasets/handwriting-ocr
- RxHandBD (Mendeley): https://data.mendeley.com/datasets/dsb5r6vskg
- RxHandBD (Zenodo): https://zenodo.org/records/18478741
- Bilingual prescription image dataset (Mendeley): https://data.mendeley.com/datasets/tg2hm7n2bs
- MIRAGE (Indian prescriptions): https://arxiv.org/abs/2410.09729
- Prescription handwriting classification dataset (IEEE DataPort): https://ieee-dataport.org/node/2776
- Indian Medicine Dataset (GitHub): https://www.github.com/junioralive/Indian-Medicine-Dataset
- A-Z Medicine Dataset of India (Kaggle mirror): https://baselight.app/u/kaggle/dataset/shudhanshusingh_az_medicine_dataset_of_india
- Indian medicine data (Kaggle mirror): https://baselight.app/u/kaggle/dataset/mohneesh7_indian_medicine_data
- dmedhi/indian-medicines: https://huggingface.co/datasets/dmedhi/indian-medicines
- revooda/indian-pharma-data: https://huggingface.co/datasets/revooda/indian-pharma-data
- IndianDrugMCQA: https://aikosh.indiaai.gov.in/home/datasets/details/indian_drug_mcqa.html
- n2c2 2018 Track 2 overview: https://pmc.ncbi.nlm.nih.gov/articles/PMC7489085
- n2c2 2018 Track 2 loader (access via DBMI portal): https://huggingface.co/datasets/bigbio/n2c2_2018_track2/blob/main/n2c2_2018_track2.py
- n2c2 2009 medications (DUA, not public): https://huggingface.co/datasets/bigbio/n2c2_2009/blob/main/README.md
- MedNERF (CC BY-NC-SA 4.0): https://huggingface.co/datasets/Posos/MedNERF
- PxCorpus (CC BY 4.0): https://zenodo.org/records/6482587
- RxNorm API: https://rxnav.nlm.nih.gov/RxNormAPIs.html
- RxNorm terms of service: https://www.nlm.nih.gov/research/umls/rxnorm/docs/termsofservice.html
- RxTerms: https://lhncbc.nlm.nih.gov/MOR/RxTerms
- MeDAL: https://huggingface.co/datasets/medal
- IAM Handwriting Database: https://fki.tic.heia-fr.ch/databases/download-the-iam-handwriting-database
