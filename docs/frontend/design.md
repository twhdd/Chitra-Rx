# Shared visual system and patient experience

## Approved baseline design direction
Use a calm, modern clinical interface: clear hierarchy, spacious but efficient forms, restrained accent, strong legibility, no ornamental badges or filler text. The operator and patient views should feel like the same product, but the patient view communicates using meaningful symbols and sound only.

Apply Impeccable for a coherent visual pass after the behavior is working. Do not allow a design tool to replace safety-critical controls, change the API contract, alter marker identity, introduce visible patient text, or substitute decorative icons for meaning.

## Visual foundations
Suggested starting tokens (CSS custom properties in shared styles; adjust together, never change the marker palette):
- Canvas: warm near-white `#F6F8FA`; surface `#FFFFFF`; ink `#182531`; secondary ink `#526170`; line `#D8E0E7`.
- Primary action: deep teal `#136F69`, white text; operator warning pale amber background/dark amber text; errors distinct dark red with clear icon + explanation.
- System sans-serif; operator body 16px, labels 14px+, headlines sized by hierarchy. Consistent spacing of 4, 8, 12, 16, 24, 32px. 12–16px card radii, thin borders, restrained shadows.
- Do not use a drug marker as a status colour. Test contrast and focus rings; no colour-only error indications. Use visible labels on operator actions and meaningful accessible names for icon-only patient controls.
- Responsive desktop and 360px-wide phone. Patient touch targets at least 48×48 CSS px, readable at arm's length. Let cards stack and scroll if necessary; never shrink icons to force all five medicines above the fold.
- Prefer CSS and inline SVG; no dependencies on remote fonts/assets in the demo. Patient icons must not contain words or numbers.

## Operator screens
### Capture
Preserve the redesigned two-column intake workspace: clear camera/file picker and preview on the left, operator checklist/manual/sample options on the right; stack on mobile. Show progress and retry errors without exposing raw vendor payloads. Do not pretend an unknown file was successfully extracted. Synthetic demo status is visible to operator only.

### Verification
Desktop: photo on left; editable medication rows/cards on right. Mobile: source preview above or readily accessible while reviewing rows. A reviewer must be able to inspect the original Rx at all times. Keep row field labels visible, `sig_text` read-only, counts aligned, and review flags explicit (not only yellow). Show unresolved-field/row confirmation status and a clear reason when Generate is disabled. An edit of one field never implicitly approves other fields. Persist edits in memory while requests run. Include add/remove, language picker (Tamil/Hindi/English), and safety notice. Clearly communicate unsupported/removed medicines and missing audio.

### Marker key
Preserve packet-matching cards: name and strength (operator text allowed), prominent filled colour/shape per drug, sticker-applied checkbox and dedicated printable sticker sheet with monochrome test. Make the marker visible on physical stickers and on the patient card; a drug of the same form may have a completely different marker. Operator applies matching stickers before handoff.

## Patient screen — wordless by design
Patient root is separate from the operator shell, `data-testid="patient-plan"`. No words, letters, digits, visible tooltips, printed labels, toasts, text inside images/SVG, or text from CSS-generated content. No patient language picker; language is selected by the operator.

Proposed accessibility interpretation: screen-reader-only accessible names (e.g. `aria-label` on an icon button, localized where available) are allowed because they are not visual text and serve nonvisual access. Do not use visible `title` or tooltip attributes; confirm with the team if judging interprets zero text more strictly. Patient error/loading/empty states must obey the same rule. Do not rely on a lone ambiguous symbol to explain a safety error; handoff back to the operator, and never show a fabricated schedule.

### Card layout
Each card: physical marker + form pictogram; food relation pictogram; three equal-width time-slot blocks; course-duration graphic. A zero-dose slot stays faint/aligned, without dose dots or a playable control. An unknown count is NOT an explicit zero. Patient data should only be received after verification. Tapping a positive slot plays its corresponding cached voice clip, with a visible outline while playing. Play one clip at a time. Missing/failed audio gets a nontext indicator; it is not a confirmation that the dose was taken or instructions were heard.

### SVG vocabulary (Person 2)
| Component | Meaning |
|---|---|
| SlotIcon | Morning: rising sun over horizon; noon: full sun; night: crescent moon |
| Marker | Exact colour/shape of physical sticker; same component on operator key and patient card |
| FormIcon | Tablet, capsule, syrup, injection, drops or other; form icon alone never specifies a unit or dose |
| FoodIcon | Plate/fork plus clear ordering cue for before/after; no food icon when food=any |
| DoseDots | One dot per confirmed whole unit up to 4; a confirmed half uses a half-filled pill glyph. Combine whole dots and a half glyph for 1.5/2.5/3.5 if verified and representable; never round |
| DaysRow | Course-length circles up to 14; above 14 use a static bar indicating longer course, without inventing elapsed/remaining days |
| AsNeededIcon | Distinct non-timed icon requiring pharmacist/caregiver guidance; not a generic cue to self-select a dose |

No `<text>`, `<title>` or raster images in patient SVG assets. Use shapes, paths and consistent line weights. Exact fixed markers from the team guide:

| Colour enum | Hex | Shape |
|---|---|---|
| blue | #1F6FEB | circle |
| orange | #E8710A | square |
| black | #111111 | triangle |
| yellow | #F5C400 | star |
| pink | #D63384 | diamond |

Keep outlined borders for shapes if necessary (especially yellow). Distinct shapes must remain recognisable in greyscale. Max five drugs; assignments originate from backend.

### Audio and reminders
Play only returned audio paths through the shared API adapter. No automatic playback before the user's first gesture. Use a ring/pulse for audio feedback; avoid sound-only status. Do not replace missing speech with any chime. Configured in-app reminders may use distinguishable neutral chimes only as cues, not medication instructions. No fake long-press reminder feature. Respect reduced motion; defer OS/push notification text to separate approved caregiver/operator policy.

## Design QA
View pharmacist and patient at 360px and desktop width; ensure long names and flagged rows fit without clipping. Check patient in grayscale, at arm's length, and with audio disabled. Ask 3–5 people (if time allows) which physical packet, what time, quantity, and food relation; record actual results. Fix the worst ambiguity, not aesthetics alone. A tiny convenience sample is not a validated clinical comprehension result.

## V2 visual increments
Do not restart prior redesign. Preserve the workflow stepper, sticky review footer, zoomable original source and compact printable cards. On the matched key show QR/copy link only after eligibility, with explicit synthetic or unavailable state; never label a session-only plan as shared. On patient's receiving device, depict offline preparation/loading, ready, partial, unavailable and stale/reconnect states with distinct wordless symbols and permitted nonvisual names. Avoid success indicators until required plan/audio assets truly ready. Keep clinical instructions and cache/sync status separated. For active plans, use clear differing positive/zero slot shapes and form icons, visible activation/feedback, no hidden guesswork or invented duration. Long course bar is qualitative only; exact duration requires verified speech/operator guidance, not visual inference. For self-reported taken, confirmation/correction/pending/synced must be unmistakably distinct from audio heard and dose scheduled. Do not add progress-as-adherence unless recorded events are shown. Operator dashboard, history and caregiver are separate text-allowed shells only after approved authorization. No color-only cues, navigation or abstract decoration.
