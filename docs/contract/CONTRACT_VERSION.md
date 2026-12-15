# Contract version

| Item | Version | File |
|---|---|---|
| Contract baseline | **v2.0.0**, approved 15 Dec 2026; supersedes v1.0.0 | this folder, `schema.json`, `fixtures/` |
| SRS | **v0.3 (draft text of 15 Dec 2026) plus amendments A1 to A8**. The SRS body is unchanged; amendments are in the notice at its top | [SRS.md](SRS.md) |
| API contract | **v2.0.0** | [API_CONTRACT.md](API_CONTRACT.md) |
| Schema | **v2.0.0**, JSON Schema draft 2020-12 | [../../schema.json](../../schema.json) |
| Fixtures | **v2.0.0**, synthetic | [../../fixtures/](../../fixtures/README.md) |
| Validation | v2.0.0 schema and fixture checks | [CONTRACT_VALIDATION.md](CONTRACT_VALIDATION.md), [validate_contract.py](validate_contract.py) |

Authority: SRS amendments, then `API_CONTRACT.md`, then `schema.json`, then fixtures.

**Changing the contract:** open a change on a new branch, bump the version here (a breaking change means v2.0.0), update all four artefacts together, and rerun `validate_contract.py`. Nobody edits a frozen file on their own branch.

## Approval

The project lead approved the following on 15 Dec 2026, in the working session where the freeze was prepared. This is the team lead's decision, not a recorded vote of the whole team.

| ID | Decision | Alternative that was declined |
|---|---|---|
| A1 | Patient Mode provisional preview deferred; no `/preview-plan` | Approve v0.3's preview now |
| A2 | Unreadable `slots` or `food` is `null` plus `needs_review` | Table's `0,0,0` and `any` |
| A3 | As-needed medicines have `slots: null` | Keep a dose in a slot |
| A4 | `stat` cannot be in a confirmed plan | Allow it with a duration |
| A5 | `POST /plan` required fields as in API_CONTRACT 3.2 | Looser or stricter sets |
| A6 | One error shape: `{"detail": string}` | FastAPI's default list shape |
| A7 | `/plan` also checks `qid` / `stat` against the stored extraction; `GET /plan/{plan_id}` is part of the contract | Trust the client's flags |
| A8 | Every planned medicine's `audio` has `morning`, `noon`, `night`, and `as_needed` keys. An as-needed medicine has null slot clips and an `as_needed` clip path or `null`; scheduled medicines have `as_needed: null`. Any failed clip generation returns `null` without preventing plan creation. | Keep as-needed medicines without audio |

## Interpretations that follow from the decisions (not separately approved; confirm or change)

| ID | Interpretation | Why it was needed |
|---|---|---|
| C1 | `slots` is all-or-nothing: an object of three numbers, or `null`. No single slot is `null`. | A2 said "`slots` is null". A half-read schedule would be ambiguous. |
| C2 | `form` and `sig_text` are always-present keys on an extraction, nullable. | A2's principle applied to the rest of Appendix A. |
| C3 | A confirmed as-needed medicine must have `slots: null`; a scheduled one must have a non-zero schedule and a whole `days`. | A3 and A5 together. |
| C4 | `sos` implies `as_needed: true`; `stat` makes `slots` and `days` null. | Appendix B rows for SOS and Stat, with A3. |
| C5 | A7 matches by normalised `sig_text` (trim, collapse spaces, ignore case). A pharmacist who edits the text can still send it. | Rows are added, removed and edited, so an index match is not possible. |
| C6 | `days: null` on an as-needed medicine is not added to `needs_review`. | Appendix B lists missing duration only for scheduled medicines; `/plan` allows it. |
| C7 | Id format: 8 to 64 characters from `A-Z a-z 0-9 _ -` (the reference backend issues UUID v4). Audio paths are `/audio/<name>.mp3`. | Fixtures and clients need a testable format. |
| C8 | Slot values are in steps of 0.5 (SRS says "halves allowed"). Response code for a created plan is 200. 413 and 415 for uploads, with a 10 MiB reference limit. | The SRS gives no codes or increment. |
| C9 | An unreadable duration marker (punctuation only, e.g. `x ?`) leaves `slots` as read and sets only `days` to `null`, with `drugs[i].days` in `needs_review`. Any unrecognized letter or digit token that affects dosing interpretation still makes `slots` null. | The Amoxicillin fixture (`1-1-1 x ?`) keeps its 1-1-1 schedule; A2 and FR-21 pointed two ways. Approved by the project lead on 15 Dec 2026, unlike C1 to C8. |
| C10 | `audio.as_needed` is always present in plan responses, including as `null` when not applicable or when clip generation fails. An as-needed medicine has no slot clips. | Approved P4 as-needed audio behavior; the four-key response shape is recorded in A8. |
| C13 | **Proposed, not yet approved.** A7 also refuses a drug whose normalised `name` equals the name of a stored `qid` / `stat` medicine, whatever its `sig_text` (null, omitted, empty or rewritten). C5's sig_text match is kept. | C5 let a client null or edit `sig_text` and turn a QID medicine into a verified 1-1-1 plan. Stricter than frozen A7; needs project-lead review. A pharmacist who must keep such a medicine has to re-upload. |

## Not frozen

- The preview (deferred, A1), the Appendix E preview notice, and `fixtures/preview.json`.
- Reviewed Tamil and Hindi wording for the warning (SRS Appendix D item 13).
- The shorthand table's own format (`dataset/shorthand.py`): the model output is converted inside `model_predict()`.
