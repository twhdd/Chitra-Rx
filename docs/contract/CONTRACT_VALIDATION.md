# Contract validation

Contract v1.0.0, frozen 15 Dec 2026. Produced by `python docs/contract/validate_contract.py --write-report` on the freeze commit. Any check that failed would appear as FAIL; nothing below is marked passed unless it ran.

**Result: all 16 automated checks passed.**

## Automated checks

| ID | Check | Result | Detail |
|---|---|---|---|
| C01 | schema.json parses as JSON | PASS | 23 definitions |
| C02 | schema.json is a valid JSON Schema (draft 2020-12) | PASS |  |
| C03 | every fixture validates against its schema type | PASS | prescription.json as ExtractionResponse, prescription_patient.json as ExtractionResponse, readback.json as ReadbackResponse, plan_request.json as PlanRequest, plan.json as PlanResponse |
| C04 | every fixture matches exactly one top-level message type (confirmed and unverified cannot be confused) | PASS |  |
| C05 | unsafe or malformed variants are rejected (fail closed) | PASS | 49 invalid variants, all rejected |
| C06 | every JSON example in API_CONTRACT.md validates | PASS | 6 examples |
| C07 | API_CONTRACT field tables match the schema (names and required keys) | PASS | 3.1, 3.2, 3.3 and the extract/plan response and request fields |
| C08 | every endpoint in API_CONTRACT.md is in the SRS, and every endpoint the SRS names is in the contract or listed as deferred | PASS | 5 endpoints; SRS names ['/demo/verified-plan', '/extract', '/plan', '/plan/{plan_id}', '/preview-plan', '/readback'] |
| C09 | every SRS Appendix A field exists in the schema | PASS | 20 Appendix A fields |
| C10 | enum values agree across schema, API_CONTRACT.md and SRS.md; no retired values | PASS | forms, food, flags, languages, markers, status, source, mode |
| C11 | fixtures obey the contract's cross-field rules and needs_review derivation | PASS | needs_review equals the derived set in both extraction fixtures |
| C12 | unreadable values stay null; no fixture turns them into 0 or any | PASS | null food, days, strength, sig_text and slots examples present; half dose, as-needed and QID examples present |
| C13 | the same synthetic prescription is consistent across prescription, plan_request and plan | PASS | edits [('Amoxicillin', ['days', 'food'])]; removed ['Cefalexin'] |
| C14 | plan fixture: markers in fixed order, audio only for slots with a dose, as-needed has no audio | PASS | 6 placeholder clips |
| C15 | no real patient data (heuristic scan of fixtures and contract docs) | PASS | no emails, phone numbers or ID numbers found. This is a pattern scan, not proof |
| C16 | relative links in the contract documents and fixtures README resolve | PASS | 13 links |

## Checks run by hand at freeze

| Check | Result |
|---|---|
| `SRS.md` equals the SRS v0.3 working-tree file `docs/04_SRS_Chitra_Rx.md` (SHA-256 `5e271ea7...13b282`, 37,883 bytes) once the contract notice block is removed | PASS (byte-identical). Not repeatable from this repository, because that source was an uncommitted file |
| No contradiction between the SRS amendments A1 to A7 and `API_CONTRACT.md` | Read through by hand; no automated test exists for prose |

## Not checked, and limits

- **No backend or frontend was run.** The contract is checked against itself, not against an implementation. The `p3-api` backend and the `partha/frontend-v2` client were built against an older contract and will not pass.
- JSON Schema cannot express some rules, so they are **not machine-checked**: the A7 `sig_text` match against the stored extraction, `needs_review` derivation from the table or model disagreement (C11 checks only the fixtures), that `sig_text` excludes the name and strength, that an extraction id is unknown after a restart, and 403 versus 422 ordering.
- C11 and C13 test the two extraction fixtures and one plan, not every possible prescription.
- The verbatim SRS body contains a link (`plans/00_start_here.md`) written relative to `docs/`; it does not resolve from `docs/contract/`. Only the freeze notice at the top of `SRS.md` is link-checked.
- Audio paths in the fixtures are placeholders; no MP3 files were checked or generated.
- Reviewed Tamil and Hindi wording (SRS Appendix D item 13) is outside this contract.
- The approval of amendments A1 to A7 is the project lead's, not a recorded team vote. Interpretations C1 to C8 in CONTRACT_VERSION.md were not separately approved.
