# Person 5: model training, numbers and slides

Read [00_start_here.md](00_start_here.md) first.

**Your job:** train a small model on Adaption that reads an instruction line and gives a schedule, measure it honestly, and turn the numbers into slides.

**You receive:** the rules from SRS Appendix B and Person 4's tests.
**You give:** `model_predict(sig_text: str) -> dict | None`, the accuracy numbers and the final slides.

The app works without your model. If it is not ready, say so on the slide and help test.

## Your model in the two-mode app

Your work is mostly unchanged. The model sits in the shared pipeline, so it cross-checks both Pharmacist Mode and Patient Mode readings.

- It is a second opinion only. A disagreement adds a flag; in Patient Mode that flagged value is then not spoken.
- It does **not** verify anything, decide whether a reading is safe to follow, or get around the pharmacist. Its output never goes to a plan on its own.
- If it is off, the shorthand table pipeline still works in both modes.

**Format mismatch to fix first:** the files now in `dataset/` use flat `morning`/`noon`/`night`, `meal: before_food/after_food/anytime` and `needs_review`, unlike the contract and the two columns described below. They also accept `OD` and `1-0-1/2` without review. Decide the format with Person 4 at 0:00, and make `model_predict()` return the contract's `slots`, `food`, `days` and `form`.

## Learn tonight (about 2 hours)

- [Adaption documentation](https://docs.adaptionlabs.ai/), starting with the [AutoScientist quickstart](https://docs.adaptionlabs.ai/autoscientist-quickstart).
- What train, validation and test splits are for, and what fine-tuning changes.

### Check these tonight

They decide your whole day. Nobody on the team has checked them yet.

- [ ] Sign up through the referral link and confirm the credits arrived.
- [ ] What file format and minimum row count does a run need?
- [ ] Which small base models can you pick?
- [ ] **How do you call the trained model?** Is there a hosted endpoint, or only a download of the weights? If only a download, can your laptop run it?
- [ ] How long does a small run take?

## The data

Two columns, `prompt` and `completion`:

```text
prompt:     Tab 1-0-1 AC x 1/12
completion: {"slots":{"morning":1,"noon":0,"night":1},"food":"before","days":30,"form":"tablet"}
```

Unknown or missing values are `null`. An unclear line must not get an invented schedule.

## Steps

### 1. Hand-written test set (first, before the generator)

- [ ] Write 20 realistic lines and their correct answers in `model/handwritten.jsonl`, by hand, from real-looking styles. Mocks only.
- [ ] Ask a teammate to check the answers.
- [ ] **Never** copy these into the generator or training data.

### 2. Generator (0:00 to 1:30)

`model/generate.py`, with a fixed random seed.

- Pick the answer first, then write the line from it. The label is then correct by construction.
- Vary: `OD BD TDS HS`, `1-0-1` patterns, `AC PC before food after food`, `x 5 days`, `x 1/52`, `x 1/12`, word order, case, extra spaces, OCR-style slips (`l` for `1`, `O` for `0`), and optional mock drug names.
- Include `QID`, `SOS`, halves and lines with no duration.
- Make 6,000 rows, remove duplicates, split 70 / 10 / 20 into train, validation and test.

- [ ] Read 50 random rows yourself and fix every wrong label.

### 3. Upload and train (1:30 to 3:00)

- [ ] Upload the training file and run Adaption's data checks. Recheck a sample afterwards, because a tool that rewrites data can change labels.
- [ ] Start an instruction (SFT) run on the smallest suitable model.
- [ ] **Start it by 3:00 at the latest.** Write down the run id and start time.
- [ ] Keep the test sets out of the upload.

### 4. Evaluation script (3:00 to 4:30, while it trains)

`model/eval.py` reads a `.jsonl` file and prints:

| Measure | Meaning |
|---|---|
| Valid JSON | share of outputs that parse and match the fields |
| Exact match | every field equal; `1` and `1.0` count as equal |
| Unsafe errors | wrong slot count, slot timing or food, on a line the pipeline would not flag |

Run it for three systems: **table only**, **base model**, **tuned model**. Report the synthetic test set and the hand-written set **separately**. The hand-written one is the honest number.

The synthetic labels follow the same rules as the table, so do not claim the model beats the table unless the numbers show it.

### 5. Connect the model (4:30 to 5:30)

`model/predict.py`:

```python
def model_predict(sig_text: str) -> dict | None:
    """Return slots, food, days and form, or None on any failure."""
```

- [ ] Time out after 5 seconds and return `None` on timeout, bad JSON or any error.
- [ ] Give it to Person 3.
- [ ] If there is no way to call the model live, run `eval.py` offline, report the numbers and always return `None`. Say this honestly.

### 6. Numbers and slides (5:00 to 6:30)

- [ ] Accuracy from step 4.
- [ ] Time from photo to plan, average of 5 runs.
- [ ] Comprehension results from Person 2 (say how many people).
- [ ] No-text test result from Person 1.
- [ ] One results slide in the deck. Mark anything not measured as "target".
- [ ] One slide with the two journeys, one pipeline and the safety boundary (copy the diagram from the start guide). The Round 1 deck shows the pharmacist journey only.
- [ ] Get the boundary test results from Person 3 and the patient-flow test result from Person 1.

### 7. Pitch (6:30 to 7:30)

- [ ] Run two timed rehearsals of the 3-minute demo.
- [ ] Prepare one-line answers: Why is a table in charge? What if Gemini misreads? What did you train, and on what data? Is this medical advice?
- [ ] And for Patient Mode: *Why not show the patient their own plan?* Because nobody has checked it. *Where did this sample plan come from?* It is predefined, not from the photo. *Is the pharmacist check real?* It is simulated; there is no login.

## Done when

- [ ] Numbers for the hand-written set are written down, good or bad.
- [ ] No number on a slide is one you did not measure.
- [ ] The app behaves the same when `model_predict` returns `None`.
- [ ] No slide or answer claims the model verifies prescriptions, or that the sample came from the uploaded photo.

## If you get stuck

| Problem | Try |
|---|---|
| Upload rejected | Check column names, JSON escaping and row count |
| Training not finished by 5:00 | Present the data, the run and the table-only numbers |
| Tuned model is worse than the base | Report it, and keep the table. That is what it is for |

**Cut first:** live model connection. **Never cut:** the hand-written set.
