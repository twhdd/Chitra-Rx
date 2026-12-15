# Chitra Rx — shared engineering instructions (V2)

## Mission and authority
Chitra Rx is a synthetic-data hackathon prototype: prescription capture → authoritative backend extraction/normalization → pharmacist verification → matching physical packet markers → wordless patient plan and reviewed spoken instructions. Extend with staged cross-device access, offline use and self-reported adherence. Persons 1 and 2 own frontend; Persons 3–5 own API/storage, rules/voice and model/evaluation respectively. Never implement another person's backend or change shared wire contracts without their explicit agreement.

Canonical active frontend instructions are this file, PRODUCT.md, and docs/frontend/{frontend,design,api,testing}.md. Duplicate guides under docs/plans/Person 1 + 2 or docs/Person 1 + 2 are archival; do not edit or load them as active instructions. Preserve original SRS and team plans. The latest team guide and agreed P3 schema govern wire fields; SRS safety and no-text requirements remain binding. Where a conflict affects safety or data, stop and report rather than silently choosing.

Read only task-relevant guides:
- Architecture, ownership, routes: docs/frontend/frontend.md
- Visual design: docs/frontend/design.md
- API, fixtures, security boundaries: docs/frontend/api.md
- Acceptance and regression tests: docs/frontend/testing.md
- Expanded requirements and ordered milestones: docs/v2/product-v2.md and docs/v2/roadmap.md (read relevant milestone only).
- Original requirement details if needed: docs/plans/00_start_here.md, role-specific guide, docs/04_SRS_Chitra_Rx.md.

## Repository and workflow
The 15 Dec audit reports implemented React/Vite frontend in branch chitra_rx_frontend_implementation in Antigravity's worktree. Typical main checkout is /Users/partha/Chitra-Rx; it is NOT assumed to contain the implemented frontend. Verify git root, branch, status, and frontend/src/screens, validation.ts and tests before edits. If missing, stop; never recreate the Vite starter. The user confirmed pre-build development is permitted. Keep honest provenance and comply with event rules; no app work outside permitted scope.
1. Identify one requested milestone; inspect relevant code and actual schema/fixtures. State intended edits and ownership.
2. Preserve unrelated work. No destructive branch operations, broad redesign, new dependency or backend expansion without necessity/agreement.
3. Use existing React Router, strict TS, local hooks, CSS, inline SVG and npm. Centralize API/types/validation; no client medical parsing or direct vendor API calls.
4. Implement smallest working increment. If backend dependency absent, build only explicitly labeled synthetic/mock behavior or stop. Never claim mock tests passed against live server.
5. Run existing build/lint/Playwright plus milestone checks. Inspect changed states on target phone/desktop; report exact changes, actual test outcomes, untested states and teammate blockers. Commit only when requested.

## Binding safety and privacy
- Only synthetic, non-identifying data; no persistent raw Rx images, keys, or client secrets. Demo is not medical advice or clinically validated.
- Never infer or change dose, unit, timing, duration, food instruction, translation, catch-up advice or treatment. P4 rules + pharmacist approval + validated canonical plan govern display. Unknown is not zero. Block unrepresentable/unsupported instructions and require counseling acknowledgment for exclusions.
- Explicit per-field and per-medicine review; any edit invalidates corresponding approval. Preserve source and edits in memory. Mandatory Capture → Verify → MarkerKey → Plan. All packets matched before operator handoff. Marker pairing fixed and plan/version-specific, maximum five.
- All app-controlled patient states zero visible words/numbers/labels/tooltips/text-bearing images. Nonvisual accessible names allowed provisionally; confirm judge interpretation. Preserve separate patient shell. No system notification text inside patient UI.
- Live failure is an error, not synthetic substitution; explicit demo only. Missing audio is unavailable, not a chime-as-speech substitute. Self-report is not medically verified ingestion.
- Baseline backend trusts UI; don't claim server-verified approval/auth. Secure plan links, private history and caregiver access require server-enforced permission/versioning. Do not assume raw ID or sessionStorage is shareable or secure. No new wire endpoints/fields until P3 agrees.
- Offline preparation is on the receiving device; cache only approved synthetic plan/audio and app assets. No promise of background alerts or instant offline revocation. No fake adherence or cache success.

## Scope gates
G0: worktree confirmed. G1: real integration and canonical schema, reviewed Tamil voice first. G2: QR/handoff contract and phone scan. G3: actual offline reload/audio. G4: explicitly approved clock mapping and self-report model. G5: authorization/persistence before private history/live caregiver. G6: honest demo and freeze. User authorizes frontend V2 planning and incremental work; shared backend-dependent milestones still require owner approval. Synthetic QR UI and PWA app shell may proceed in parallel while G1 blocked, but remain labeled prototypes and do not claim full handoff/offline readiness.
