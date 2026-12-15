# Chitra Rx V2 — Proposed product specification

Status: V2 frontend requirements for incremental work. User confirmed pre-build permission; shared backend contract and feature-owner approvals remain required. Latest source status comes from local Antigravity audit, not independent source inspection. This does not override SRS safety or team API.

## Product goal

Grow the synthetic prescription → pharmacist-verified plan → physical marker handoff → wordless patient view into a prototype covering continuity of access and self-reported medication adherence. Prioritize comprehension, fidelity, dependable access and integration over feature count.

## Requirements reconciliation

| Capability | Original baseline | Proposal |
|---|---|---|
| Capture, extraction, review, marker matching, pictograms/audio | Core team plans and FR-30–54 | Preserve; integrate first |
| Offline audio | FR-52 | Test actual cached clip playback while fully disconnected |
| Reminders | FR-53, FR-60; team guide assumes in-app chimes | Configured foreground cues first |
| Dose confirmation | FR-61, Could | Add only as self-reported event |
| Caregiver view | FR-62, Could, static prototype, live optional | Clearly labeled static demo until authorized live data exists |
| Demo resilience | FR-70, NFR-40 | Preserve known-image cached backend mode; distinguish fully offline client |
| PWA | Original SRS product architecture | Installable and explicitly prepared offline plan |
| QR handoff | New extension | Agreed scoped link to canonical plan |
| History, authentication, live caregiver access | New extensions beyond frontend harness | Depend on approved server authorization and persistence |

## Non-negotiables

- Synthetic/non-identifying data only; do not persist raw photographs or expose prescription content/PII in QR codes. No client secrets or committed keys.
- Preserve all original safety constraints: authoritative rules + pharmacist approval, exact backend plan, flagged fields and every medicine reviewed, invalidate confirmation on edits. No guessed dose, unit, duration, time, translation, catch-up advice or treatment recommendation.
- Keep server-assigned fixed colour AND shape marker pairs; at most five medicines per plan. Match physical packets before handoff, and couple every record to the exact immutable verified plan version. Markers are plan-specific, not universal drug identities.
- Unknown is distinct from confirmed zero. No conversion of QID into three slots or scheduled reminders for PRN/unsupported medicines. Exclude unsupported data only with explicit operator counseling acknowledgment.
- Every patient route and app-controlled state must stay wordless, including offline, reminder, history, sync and error states. Nonvisual accessible names per approved policy; OS/browser permission prompts are not app-controlled and must not be claimed wordless. Route permission interactions through operator/caregiver or omit if rules require.
- Tamil first, then reviewed Hindi/English. Missing or failed clips are not spoken guidance. A reminder cue must not substitute for missing speech.
- Current planned server trusts UI verification. UI checks do not establish identity or server authorization. Do not claim secure handoff/history without backend enforcement.
- Team guide prohibits coding before event rules permit it; user has confirmed proceeding is permitted. Maintain honest provenance and approved scope. No real patient deployment or clinical efficacy claims.

## Approved-increment candidates (pending team signoff)

### A0 Core integration (mandatory before extensions)
Obtain canonical schema/fixtures from P3. Run actual synthetic photo → extraction → edit → affirmative confirmation → plan → matched packets → patient view with reviewed speech. Preserve explicit fixture mode without silent substitution. Add sample source image matching raw synthetic fixture; intentional extraction discrepancies require review. Test negative paths, unsupported units/doses, error and refresh.

### A1 QR handoff
Show QR and copyable link on operator marker key only after verification, match acknowledgment and authorized handoff. Link to the exact version using reachable configured origin (not localhost for another phone), no drug or patient data in QR. P3 agrees scoped opaque grant, expiration, revocation, access checks and redemption. A direct public sample link is acceptable only for clearly synthetic isolated demo; do not label it secure. Test second-phone load, exact markers/audio, denied/expired/invalid links and stale version. Browser sessionStorage alone cannot establish cross-device access.

### A2 PWA and offline plan/audio
Explicit operator/caregiver preparation of selected authorized synthetic plan + reviewed clips + app assets. Record version, expected asset completeness and freshness. Cache only intended verified plan and audio, not raw photos, secrets, arbitrary API responses or other plans. A partial download is not offline-ready. Support removal; define shared-device/privacy policies. Disconnected copies may become stale or revoked; do not promise immediate remote deletion. Test install where supported, network fully off, reload selected plan, actual audio, missing clip, unprepared plan, reconnect/version validation, purge. Distinguish offline client from LAN connected to cached backend.

### A3 Wordless daily schedule and in-app reminders
Map verified positive slots to explicitly approved clock times, start date and time zone; do not infer a precise time from morning/noon/night. Unknown config means no timed alert. No scheduled occurrence for zero slots, PRN/unsupported drugs, ended/discontinued plans. A neutral cue points to canonical instructions, not new dosing advice. Use controlled demo clock and label simulated reminders in operator view. Foreground first; sleep, permission denial, tab closure or clock changes can prevent alerts. No guaranteed background delivery claims. Test due cue once, plan switch/cancellation, end date, no PRN or zero alerts, wordless states.

### A4 Adherence
Explicit patient tap records self-reported taken, with reversible correction. Unreported ≠ medically verified missed. Audio playback/notification dismissal ≠ ingestion. No automatic advice to take missed doses or adjust future doses. Distinguish scheduled course from reported progress, unsynced from confirmed receipt through tested wordless graphics. Stable occurrence ID, idempotency and plan-version attribution; timestamps/time zone. Test repeat tap, undo, refresh, offline replay, conflict handling and no cross-plan events. If storage not approved, labeled synthetic local demo only or defer.

### B1 Authorization, history and operator workspace
Server-enforced operator session, patient scoped plan access and explicit caregiver permission before exposing non-sample history. Never use a client role flag as authorization. Use synthetic profiles; avoid forcing patients through text-heavy login. Operator dashboard: new prescription, verified plan history, search and status; drafts metadata only unless retention explicitly approved. Plan revisions require re-verification and rematching; prior events stay attached to prior version. Completed/discontinued status derives from agreed source not event absence. Patient history must remain wordless; caregiver view separated and separately authorized. Test isolation, expiry, revocation, session/cache cleanup.

### B2 Caregiver visibility
Original FR-62 permits a labeled static prototype. Live view only with shared authorization and event store; distinguish reported/unreported without implying clinical observation. No claim of live functionality if mock.

## Explicitly defer
Background push alarms until separate delivery/permission design and actual device testing; analytics without meaningful data; decorative animations and dark mode until integration; diagnosis, interactions, clinical recommendations or real patient deployment.

## Evidence
Keep original regression suite; verify actual backend and reviewed audio independently from mocks. Test physical phone, QR and airplane-mode reload, formative comprehension with synthetic data. A small usability check is not clinical validation. Report only measured accuracy, tested languages and observed results.
