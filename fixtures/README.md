# Fixtures

Synthetic examples for contract v2.0.0. **Mock prescriptions only: no real patient, no medical advice.** Medicine names and instructions are made up to exercise the contract. The files are checked against [../schema.json](../schema.json) by [../docs/contract/validate_contract.py](../docs/contract/validate_contract.py).

| File | Schema type | Endpoint that returns or consumes it | What it shows |
|---|---|---|---|
| `prescription.json` | `ExtractionResponse` | `POST /extract` with `mode=pharmacist` (response) | Five medicines, `source: pharmacist_upload`: a clear one (Metformin); a **half dose** (Atorvastatin, 0.5 at night); an **as-needed** medicine (Cetirizine, `slots: null`, `sos`); **unreadable fields** (Amoxicillin: `food` and `days` are `null`, no strength); a **QID** medicine (Cefalexin, `slots: null`, never three slots). `needs_review` lists the five paths that need a human. |
| `plan_request.json` | `PlanRequest` | `POST /plan` (request) | What the verify screen sends after the pharmacist confirmed four of the five rows: Cefalexin (QID) removed, Amoxicillin completed with `food: after` and `days: 7`. Same `extraction_id` as `prescription.json`. |
| `plan.json` | `PlanResponse` | `POST /plan` and `GET /plan/{plan_id}` (response) | The confirmed plan made from `plan_request.json`: `status: verified`, `source: pharmacist_review`, markers blue circle, orange square, black triangle, yellow star, all four audio keys, and `null` audio for the as-needed medicine because no clip is cached and for slots with no dose. |
| `prescription_patient.json` | `ExtractionResponse` | `POST /extract` with `mode=patient` (response) | A second mock prescription with `source: patient_upload`: Metformin as above, a once-daily medicine (Losartan, flagged), and one with an unreadable instruction (Pantoprazole: `sig_text`, `slots`, `food`, `days` all `null`). `POST /plan` with this id returns 403. |
| `readback.json` | `ReadbackResponse` | `POST /readback` (response) | The readback clip path for `prescription_patient.json`. |

There is **no `preview.json`**: the Patient Mode provisional preview is deferred (SRS amendment A1).

## How the files relate

`prescription.json` → pharmacist confirms → `plan_request.json` → `plan.json`. The first three medicines carry the same values in all three files; only Amoxicillin differs, where the edit is the point. Metformin is the same in `prescription_patient.json`.

## Notes for front-end work

- Audio paths such as `/audio/ta-6543f87....mp3` are **placeholders**; no such files exist. Prefix `/api` in the browser. A `null` clip means "play the slot chime", never `/api/null`.
- Ids are fixed constants so tests can rely on them. Real ones come from the server.
- Do not edit these files on a feature branch; propose a contract change instead (see CONTRACT_VERSION.md).
