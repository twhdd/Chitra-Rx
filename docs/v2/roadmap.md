# Chitra Rx V2 — Proposed execution roadmap

Status: Incremental frontend execution plan. User confirmed permission to proceed; backend-owner/API agreements still pending.

## 0. Verified-by-local-audit workspace and prior archive mismatch

Chitra-Rx(1).zip includes the Vite starter (frontend/src/App.tsx imports Vite and React logos), not the implemented screens, validation, API or acceptance tests. Nested frontend.zip is also starter. No backend/, schema.json or root fixtures/ are present. Product docs exist, including duplicate copies of frontend guides in docs/frontend, docs/Person 1 + 2, and docs/plans/Person 1 + 2. Root AGENTS.md references docs/frontend; PRODUCT.md references docs/plans/Person 1 + 2. Use docs/frontend as canonical active guide location; preserve duplicate copies as archival until intentionally consolidated. Keep baseline team plans and SRS unchanged. Do not scaffold again.

Local audit confirms the implemented checkout and branch chitra_rx_frontend_implementation. Build passed, lint zero errors/four warnings, four deterministic Playwright cases passed. No live backend/schema/audio testing reported. Actual source was not supplied to ChatGPT so verify before modifying. Worktree path:
~/.gemini/antigravity/worktrees/Chitra-Rx/chitra_rx_frontend_implementation

On Mac, verify actual branch/path and that frontend/src/screens and frontend/tests exist before exporting. Include latest source, relevant docs, root instructions, package manifests, and shared schema/fixtures if available. Exclude node_modules, dist, test outputs, .git, credentials, raw records and nested ZIPs. Review file list for secrets. Use only approved synthetic data.

## 1. Gates

- G0: user confirmed event permission; verify actual reported implementation branch and scope before edits. Shared owner approval needed before any wire/backend-dependent expansion. Safe frontend synthetic QR UI and app shell may proceed while G1 blocked; no claim of live handoff/offline Rx.
- G1: agreed canonical schema/fixtures; real synthetic extraction through reviewed audio playback; original acceptance tests.
- G2: agreed handoff/access contract plus second-device retrieval.
- G3: actual target-phone offline reload and audio, explicit limitations.
- G4: approved configured timing and self-report event model, deterministic tests.
- G5: authorized persistence/access isolation before non-sample history or caregiver access.
- G6: tested demo, feature freeze, honest results.

## 2. Ownership

| Person | Baseline unchanged | Proposed extensions |
|---|---|---|
| 1 | Capture, Verify, MarkerKey, frontend types/API/test coordination | QR, operator workspace |
| 2 | Plan, icons and audio | Offline, daily cues, adherence interactions |
| 3 | FastAPI/schema/storage/markers | Versioning, authorized handoff, persistence/event API |
| 4 | Authoritative rules and voice | Consistent/cacheable reviewed audio and timing semantics |
| 5 | Model/evaluation/slides | Synthetic case evaluation, record factual demo metrics |

P3 owns final wire schema after agreement; P4 owns clinical normalization. P1/P2 coordinate shared files. Do not implement teammates' backend or model.

## 3. Focused sessions

| Session | Deliverable | Stop condition |
|---|---|---|
| 0 | Recover branch, permission, team scope | G0 |
| 1 | Latest code audit and baseline live integration | G1; mocks are not live tests |
| 2 | QR and matching handoff | G2; no secure claim without contract |
| 3 | PWA and offline cache | G3; defer if deployment/platform prevents reliable behavior |
| 4 | Wordless daily schedule, foreground timer | G4 timing; no guessed times |
| 5 | Self-reported adherence | G4 events; if no server persistence label local demo or defer |
| 6 | Authorized history/dashboard then caregiver | G5; stop if authorization absent |
| 7 | Regression and demo | G6 |

Use a fresh focused coding-agent session for each approved increment. Read relevant canonical docs, root instructions, branch status and actual source. State files/owner before edits; stop on missing contracts. Run targeted tests and visually inspect changed states; review/commit and record actual limitations. Do not reset or overwrite uncommitted teammate work.

## 4. Cut line

Original team guide: build day 15 Dec 08:00–17:00 with 8 hours building, contract freeze at 0:30, real plan and voice at 5:00, full feature freeze by 6:30. Preserve that schedule unless team explicitly revises it. Core integration outranks all extensions. Prioritize QR + offline audio, then foreground reminders, adherence, then authorized history/caregiver. Cut background push, analytics, decorative motion and dark mode first. No safety compromises.

## 5. Decisions needed

- Written pre-build and submission rules; how existing implementation must be disclosed.
- Actual latest worktree, canonical guide path, backend branch, schema and fixture version.
- Approved feature increments and owners.
- LAN or hosted deployment and reachable link, actual device/browser, offline/permission behavior.
- Access grant, plan version, retention/revocation, idempotency and offline cache semantics.
- Who approves timing configuration, verified speech and unsupported cases?
- Judge interpretation of nonvisual accessible names and system prompts.
