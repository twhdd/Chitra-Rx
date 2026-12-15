# Acceptance criteria and integration checks

## Definition of done (prototype)
- A synthetic photo can be uploaded, reviewed, corrected, explicitly confirmed and converted to a plan through the real API, or a clearly identified fixture-only demo if backend unavailable.
- A flagged/unconfirmed/unsupported field cannot reach the patient through the UI as an approved instruction.
- The matching printable marker key and patient cards use the same backend marker colour/shape.
- Patient plan accurately reflects confirmed JSON; no visible text in success, loading, empty or error states.
- Tap-to-hear plays the corresponding cached clip or clearly shows nontext unavailable feedback. Do not claim voice worked if no validated clips are available.
- Real checks reported honestly. No real patient data, no clinical validation claim, no secret leakage.

## Automated checks
Run from `frontend/`, using the scripts that actually exist in package.json:
- `npm run build` (TypeScript + production build; if scaffold has no typecheck, run `npx tsc --noEmit` with correct project configuration).
- `npm run lint` if configured.
- `npx playwright test` (install Chromium if needed). P1 owns tests, P2 fixes plan rendering failures. Use route interception or fixture-backed UI for deterministic tests; separately label live tests.
Do not disable strictness, skip failing tests or fabricate passing results. The referenced `docs/03_Claude_Code_Uses.md` is not included in supplied archives, so implement tests from the checklist below rather than waiting for it.

## P0 acceptance matrix

| Test | Expected |
|---|---|
| Capture valid synthetic JPEG | Preview, actual FormData image field, extraction loading then editable result |
| Bad file, malformed extraction or 502 | Operator error + retry; no plan created automatically; explicit empty manual-entry path after extraction failure |
| Ambiguity / confidence <0.8 | Highlight correct field; Generate disabled |
| Confirm one flagged field | Only that field clears; other outstanding reviews still block |
| Edit slots / name / duration | Field/row confirmations invalidate, create disabled until explicitly reapproved; only then send edited values and render canonical returned plan |
| Remove row before a flagged row | Review state remains attached to correct drug; no silent row misapproval |
| QID, unresolved stat, no required days, zero scheduled slots, invalid counts, six drugs | Block with operator explanation; QID only removed with explicit acknowledgment |
| Unsupported dosing unit/representation | Block or explicit exclusion with counseling; no guessing |
| /plan returns 422 / network failure | No navigation or success claim; draft not lost |
| Double-click Generate | At most one pending creation |
| Marker key | 1–5 unique correct pairs; distinguishable in grayscale, printable; all packet acknowledgments required for operator handoff |
| Patient slots | Time icons aligned; zero slots nonplayable; whole and confirmed half counts rendered exactly |
| Duration | 5-day/30-day representations correct; no invented elapsed time |
| Food and as-needed | Before/after/no instruction visually distinct; PRN caregiver-directed, no fixed schedule fabricated |
| Patient audio | Tap invokes correct path once; previous clip stops; no audio on zero slots; null/failure handled |
| Patient bad ID / bad JSON | Wordless error, no fabricated/reused plan |
| Responsive | Usable at 360px with >=48px patient targets; no unintended horizontal clipping |

## No-text Playwright test (FR-45, required)
Create `frontend/tests/no-text.spec.ts` using `data-testid="patient-plan"`. Test the full patient page, not just one component; ensure no outer operator navbar/toast leaks into route. Cover fixture success (multiple drugs, long/half course), loading (deferred GET), missing/not-found plan and malformed response. Include audio error and reminder states when implemented.

A robust approach:
1. Assert the patient root exists and the expected number of plan cards/slots renders for the fixture. Do NOT let an empty page pass by accident.
2. Inspect visible DOM text nodes or rendered body `innerText`; reject all non-whitespace visible text, including numerals, not just ASCII letters. For icon symbols use SVG geometry, not typographic characters.
3. Within patient page reject SVG `text` and `title`, visible button label text, input placeholders/values, `title` attributes/tooltips, and nonempty CSS-generated content in ::before/::after. Ignore computed pseudo content values `none`, `normal`, and empty quoted strings.
4. Patient pictograms are inline SVG; reject raster/text-bearing `img` or SVG image assets (unless team changes this policy and manually verifies every asset). If an accessible nonvisible name is used, it must not render as visible text or tooltip. Nonvisual `aria-label` is permitted under design.md's proposed policy; record any stricter judge decision.
5. Inspect actual page at phone viewport; automation cannot prove all graphics are understandable or all styled content is readable. Prove the guard by temporarily adding visible text, watching the test fail, then removing it.

## Live and resilient demo (manual)
1. Person 3 confirms backend port 8000, shared contract and sample prescriptions. Start frontend dev server (host true); both devices same hotspot. Load from phone at laptop LAN IP, port 5173. Check direct patient link and refresh.
2. Run prepared synthetic cases end-to-end, including messy extraction and a real correction, same-form medicines with different markers, half dose, long course, PRN case. Run 5 prepared cases for demo, target 10 for evaluation if time permits. Do not use real Rx.
3. Verify actual /api calls, correct language, actual MP3 audio. Tamil end-to-end first; Hindi and English fallback only claim tested when verified. Fluent speaker must review dose wording/audio before showing them as usable; the supplied translation sheet is blank, so no assumed translations.
4. Test backend demo mode with cached known sample and unknown image. Disable venue internet while keeping local backend access; distinguish from a completely disconnected device. Test frontend fixture mode separately.
5. Print sticker key in black and white. Show plan to 3–5 people if time permits and record correct/incorrect packet/time/count/food interpretations. Fix ambiguity; do not claim statistically robust 90% comprehension from a tiny sample.
6. Feature freeze once happy path and safety gates work. Report measured latency/accuracy only; the 30-second and 95% numbers in pitch are targets. Any AI model evaluation is owned by Person 5.

## Handoff report
Each agent ends with: changed files; agreed API/fixture version; actual commands and results; untested cases; blocked items/owner; and demo steps. Person 1 checks both branches integrate before calling frontend done. If server trust, unsupported forms, absent audio or offline limitations remain, disclose them clearly rather than masking them.

## V2 incremental acceptance matrix (only approved milestones)
| Milestone | Positive and negative evidence |
|---|---|
| Core integration | Matching synthetic original photo + actual /extract → correct edit/confirm → canonical plan + actual reviewed MP3; preserve existing 4/4 mocked regressions; backend errors, incomplete/unsupported data and failed clips fail safely |
| G2 QR | hidden/disabled before match; correct reachable origin, exact independently retrievable version; session-only fixture or invalid/expired grant never advertised as live share; scan with actual second phone; no Rx contents in link |
| G3a shell | install where supported, app version/cache update and fallback on actual target browser; /api not blanket cached; shell alone not offline Rx proof |
| G3b offline plan/audio | prepare on receiving device, air-gap all networking, reload exact plan and play correct reviewed clips; partial/unprepared, missing audio, different ID/version, purge, reconnect states; no previous plan displayed on failed fetch |
| G4a timing | controlled clock configured positive due slot once; unknown times no cue, zero/PRN/unsupported and end date none, cancel on plan switch, no claim of background delivery |
| G4b adherence | explicit self-report, duplicate tap/replay idempotency, undo/correct, refresh and reconnect/sync conflicts; no automatic taken on playback or elapsed time, no catch-up advice |
| G5 access | server-side plan/account isolation, expired/revoked grant and denied access; history exact version, no unrelated records, explicit caregiver permission |
| All new patient routes/states | extend full-page no-text checks to installed app, offline prep/partial/unavailable/loading/error, reminder, event/sync/history; no empty page false pass, no label/tooltip or operator chrome, 360px and real phone tap sizes |

Separate deterministic unit/mock/fixture results, live backend, LAN internet-off and fully disconnected device tests. State what was run and what was blocked. Deferring backend-dependent test is not a passing result; do not suppress errors/warnings or change assertions just to pass.
