# Frontend architecture and ownership — V2

## Existing baseline (reported local audit)
Implemented React/TS/Vite + React Router, simple CSS/hooks; no external UI or global state framework. Verify actual source, not starter in main checkout. Keep existing layout and validation; no re-scaffold. Audit reports 4/4 Playwright fixture/mocked cases, build pass, lint 4 warnings, no live backend. Root schema.json and fixtures/ belong to P3 and were absent. Use original tests as baseline, not evidence of live integration.

| Path (under frontend/ unless stated) | Owner | Role |
|---|---|---|
| package.json, lockfile, vite.config.ts, src/main.tsx, src/App.tsx | P1 (shared with P2) | router, shell, npm config, /api proxy |
| src/types.ts, src/api.ts, src/validation.ts | P1 | frozen wire model, explicit demo adapter/runtime validation |
| src/index.css | P1/P2 coordinated | shared tokens and layouts |
| src/screens/Capture.tsx, Verify.tsx, MarkerKey.tsx | P1 | operator flow + QR |
| src/screens/Plan.tsx, src/components/icons/, src/sounds.ts | P2 | wordless patient experience and audio |
| tests/no-text.spec.ts and incremental suites | P1/P2 coordinated | regression and milestone evidence |
| root schema.json, root fixtures/, backend/ | P3/P4 | not frontend ownership |
| model/ | P5 | not frontend ownership |

Original flow:
- / capture and validate/resize only synthetic image, preview and retry; empty manual fallback against original photo.
- /verify uses in-memory router draft, redirect to capture on missing state. Keep photo inspectable, stable row IDs and original extraction separate. Confirm every flagged field and every row; edits invalidate; block missing/unrepresentable data, QID and invalid count/length; require counseling acknowledgment for removal; preserve edits on API failure and prevent duplicate submissions.
- /key/:id canonical plan, print sticker cards, all packet acknowledgments, operator warnings about removed medicine and missing audio. Handoff to /plan/:id only through matched workflow. This supersedes older direct-to-plan frontend navigation. Backend baseline still trusts UI; server enforcement not claimed.
- /plan/:id isolated wordless shell, data-testid="patient-plan", validated canonical data, exact positive/zero/unknown handling; one clip at a time, wordless missing/error/loading. No stale plan while loading a new ID.
- /icons developer scratch page; do not expose in normal product flow.

Vite host true; /api proxy strips prefix to localhost:8000. Direct phone links use actual reachable LAN/hosted origin. Never create source app in duplicate worktree. Ephemeral image Blob and router state; revoke URLs. Explicit synthetic plan mode currently reported in sessionStorage under chitra_rx_demo_plans_v1, which is only a current-session demo; no cross-device storage evidence.

## Incremental V2 architecture
Read only requested milestone in docs/v2/roadmap.md/product-v2.md.
1. Baseline integration (G1): P3 canonical schema + fixtures; retain runtime validation, reconcile exact nullability and type names, test real endpoint/audio and reviewed spoken clips. Do not rework architecture to hide missing backend. Make sample source image accurately match source fixture if approved; intentional discrepancies flagged.
2. Handoff (G2): introduce minimal operator-side HandoffQr component in MarkerKey after all required confirmation. Only show real share link for approved remotely accessible exact canonical version; use approved server grant if required. Explicit standalone synthetic preview can point to independently retrievable public sample, not a session-only edited plan or a different plan masquerading as it. Never serialize prescription into QR. Test second device; distinguish demo QR from true handoff. If server grant absent, gated/unavailable live handoff or clearly synthetic preview; do not invent API.
3. PWA shell (G3a): manifest, local install icons, cache app shell by version, navigation fallback limited to app routes. Respect existing Vite dev/prod setup. Use one appropriate service-worker strategy; document how to unregister/reset cache for developers. Keep /api dynamic by default; no blanket caching. No claim of offline data yet.
4. Offline plan/audio (G3b): explicit download/prepare on receiving patient device (operator can guide). Validate exact plan version, authorized access, associated audio, expected assets and cache completeness. Separate offline repository module and status; only approved selected synthetic data. Do not cache photos/extraction/auth or arbitrary responses. No accidental cross-plan fallback. Reload while all network disabled. Unprepared/partial show wordless failure, not stale or fake success. Reconnect/version/status review, clear selected plan/cache; offline copies can be stale.
5. Daily cue (G4a): extend existing plan by meaningful wordless daily interaction only. Operator-approved time config, time zone/start date separate from dose; unknown means no alert, no automatic time inference. Foreground controlled timer, cancel on route/version changes; no PRN/zero/unsupported/after-end cue. Audio tap unchanged. No background push promises.
6. Adherence (G4b): separate occurrence/event state, explicit self-report and correction; dedupe events and reconcile by immutable version; no inferred intake/catch-up advice. Local labeled synthetic proof if server absent, no mock live claims. If shared persistence approved, module for sync/outbox as necessary; no speculative state framework.
7. Authorized history/accounts/caregiver (G5): add operator routes only after scoped backend contract. Preserve current patient route and no-text shell. Expired or denied access fails closed. Server ownership and grants, not route guard alone. History lists authorized version/status only; caregiver static sample clearly labeled until live store. No patient text-heavy login.

## Working conventions
Reuse actual file organization; small feature helpers/components only as needed, no speculative empty folders or all-at-once refactor. Existing React 19/Vite/TS and package lock; add QR/PWA dependency only if necessary, choose minimal maintained dependency and report it. Use CSS/inline SVG; no remote asset fonts. Do not remove template files or lint warnings unless verified unused and part of current increment. Four lint warnings are reported, not permission to suppress rules.

Targeted frontend mock tests can continue alongside P3 integration; do not claim G1/G2/G3 live checks until tested. Team scope and cut lines in roadmap.md; original safety checks always required.
