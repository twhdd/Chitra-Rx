# Product
<!-- impeccable:product-schema 1 -->

## Platform and stack
React + TypeScript + Vite, React Router, local hooks and CSS. Use /api proxy; no direct browser calls to vendor AI.

## Users and purpose
Pharmacists verify synthetic prescription extraction, explicitly approve each medicine/flag and match physical packet stickers. Patients who may not read use a wordless schedule, deterministic pictograms, exact marker shape/colour and reviewed spoken audio in Tamil/Hindi/English. Caregivers may support the patient only through an approved separate experience. A controlled hackathon prototype, not a real clinical system.

Core journey: Capture → Verify → Match → Handoff. V2 extends this through QR, explicitly prepared offline access, configured in-app reminders and self-reported adherence. Private history, operator dashboard and caregiver access depend on backend authorization and persistence. See docs/v2/product-v2.md for scope; do not add all features in one session.

## Design commitments
Preserve the redesigned clinical workstation: near-white #F6F8FA, white cards, slate #182531 and teal #136F69, workflow stepper, inspectable source/verification, printable marker cards. Patient shell remains isolated, large meaningful inline SVG, mobile-first, no visible words/numbers in every app-controlled state. Fixed dual-coded medicine markers, nonvisual accessible labels per agreed policy. No text-heavy patient login or dashboard. No motion/colour-only meaning. Use the six canonical harness files; no repeat design overhaul.

## Product constraints and evidence
Only verified instructions, no guessed schedule/translations, no fake spoken audio or data; synthetic records only, no raw image persistence. Respect existing workflow and safety tests. Antigravity audit reports build passed, lint 0 errors/4 warnings, Playwright 4/4 mocked/fixture tests. Backend, canonical schema and actual audio not yet present in audited worktree; live functionality, QR handoff, offline, reminders and adherence not established. Treat those as implementation goals, not demonstrated capabilities.
