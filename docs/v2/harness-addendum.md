# V2 adoption and team decision ledger

Active instructions live in root AGENTS.md, CLAUDE.md, PRODUCT.md and docs/frontend/{frontend,design,api,testing}.md. This file is a concise coordination ledger, not a competing coding guide. Original SRS and team plans remain baseline; duplicate old frontend copies are archival.

## Confirmed from user and local audit
- User confirmed pre-build implementation is permitted; keep honest provenance.
- Antigravity implementation worktree is chitra_rx_frontend_implementation, not the older main checkout containing Vite starter; verify before edits.
- Four-screen flow and packet-matching gate, revised calm clinical layout, separate wordless patient shell.
- Reported build pass, lint 0 errors/4 warnings, Playwright 4/4 deterministic mock/fixture cases. Backend, canonical schema/fixtures and actual reviewed audio still absent in worktree; no live test claim.

## Open decisions before backend-dependent work
- P3 agrees final schema, actual backend branch and fixture version. P4 supplies reviewed audio/templates and supported schedule semantics.
- QR: remotely resolvable exact version, matched/verified status, server access grant/expiry/revocation or isolated synthetic public sample. SessionStorage ID cannot share edited plan across devices.
- Offline: prepare on recipient device; allowed cache entries, immutable audio/version, stale/revoked behavior, removal.
- Timers: explicit configured times/date/time zone and plan status. No invented dose time.
- Event/history: immutable version, stable occurrence, self-report/correction, idempotency/conflict, receipt/sync status, server authorization and scopes.
- Judge interpretation of nonvisual accessibility labels/platform prompts; actual target device, deployment and event rules.

Do not implement unapproved backend endpoints, move or delete duplicated docs, or call proposed security and persistence functionality complete. Read product-v2.md for acceptance and roadmap.md for sequence. Each agent session is one milestone.
