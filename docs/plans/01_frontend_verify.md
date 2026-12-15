# Person 1: role screen, capture, verify and Patient Mode screens

Read [00_start_here.md](00_start_here.md) first.

**Your job:** two journeys on the front end.

- **Pharmacist Mode:** the pharmacist takes a photo, checks what was read, fixes it and presses "Generate plan". This screen is the safety net of the whole product.
- **Patient Mode:** a person who cannot read picks a language, photographs the prescription with spoken help, hears what was read and the warning, then opens the sample plan.

**You receive:** `/extract`, `/readback` and `/demo/verified-plan` from Person 3; audio files and wording from Person 4; the plan component from Person 2.
**You give:** a confirmed list of drugs to `POST /plan` (Pharmacist Mode only), the role screen, the Patient Mode screens, and the front end setup that Person 2 builds in.

**Safety line you own:** the patient flow never calls `createPlan`, never navigates to `/verify`, and draws no slots, dots or markers from the uploaded photo. Keep its extraction in component state, not in router state.

**Already there** (working copy of `twhds-version-p1`, not committed): the Vite setup, routes, `extract()`, `Capture.tsx` and image resize. Needed changes: add the role screen at `/`, move capture to `/pharmacist`, and send `mode` from `extract`.

## Learn tonight (about 1 hour)

- React basics: components, `useState`, rendering a list, controlled inputs.
- `fetch` with `FormData` to upload a file.
- What the shorthand means: `OD`, `BD`, `TDS`, `QID`, `1-0-1`, `AC`, `PC`, `HS`, `SOS` (plan section 3.3).

## Steps

### 1. Set up the front end (0:00 to 0:30)

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install react-router-dom
npm install -D @playwright/test
npx playwright install chromium
```

In `vite.config.ts`, add:

```ts
server: {
  host: true,
  proxy: { '/api': { target: 'http://localhost:8000', rewrite: p => p.replace(/^\/api/, '') } },
}
```

- [ ] Routes: `/` (role), `/pharmacist` (capture), `/verify`, `/plan/:id`, `/key/:id`, `/patient` (Patient Mode), `/patient/sample`.
- [ ] `RoleSelect.tsx`: two large icon buttons (mortar and pestle for pharmacist, a person for patient) and a speaker button that plays the role prompt in Tamil, Hindi, then English.
- [ ] `src/types.ts`: `Drug`, `Extraction` (with `extraction_id`, `status`, `source`), `Plan` (with `status`, `source`), copied field for field from the contract.
- [ ] Push this early so Person 2 can start.

### 2. API helper (0:30 to 0:45)

`src/api.ts` with five functions: `extract(file, mode)`, `readback(extractionId, language)`, `createPlan(extractionId, language, drugs)`, `getPlan(id)`, `getSamplePlan(language)`. Each throws an error with a readable message when the response is not OK.

- [ ] While the backend is not ready, `extract` returns `fixtures/prescription.json`.
- [ ] `createPlan` sends only `extraction_id`, `language`, `drugs`. Extra fields are refused.

### 3. Capture screen and role screen (0:45 to 1:15)

- [ ] `<input type="file" accept="image/*" capture="environment">`. On a phone this opens the camera and works without HTTPS.
- [ ] Before upload, draw the image on a `canvas` with the long edge at 1600 px and export JPEG at quality 0.85.
- [ ] Show a preview with "Retake" and "Read prescription". Call `extract(photo, 'pharmacist')`.
- [ ] Show a loading state, and an error message with a retry button.

### 4. Verify screen (1:15 to 2:45)

Layout: photo on the left (top on a phone), one editable row per medicine.

- [ ] Fields per row: name, strength, form (dropdown), written instruction (`sig_text`, read-only), morning, noon, night (dropdown: 0 to 4 in steps of 0.5), food, days, as needed.
- [ ] A field named in `needs_review` gets a yellow background and its own "Confirm" tick box. Editing the field also confirms it.
- [ ] A row with `flags` containing `qid` shows: "Four times a day is not supported. Explain this medicine in person." The only action is "Remove from plan".
- [ ] "Add medicine" and "Remove" buttons.
- [ ] Language picker: Tamil, Hindi, English.
- [ ] A visible notice: "An aid, not medical advice. Check against the prescription."

### 5. The generate button (2:45 to 3:15)

Keep it **disabled** while any of these is true:

- a highlighted field is not confirmed
- a `qid` row is still there
- `days` is empty on a medicine that is not "as needed"
- a medicine that is not "as needed" has 0 in all three slots
- there are no medicines, or more than five

- [ ] Show in one line *why* it is disabled.
- [ ] On click, call `createPlan` with the extraction's `extraction_id` and go to `/plan/{plan_id}`.

### 6. Patient Mode (3:15 to 4:45)

`screens/patient/PatientFlow.tsx`: one screen with steps. No words to read: big icon buttons, one action per step, and a replay button (speaker icon) on every step. `src/prompts.ts` has one `play(id, language)` function that stops the previous clip first and resolves when the clip ends.

| Step | Screen | Audio |
|---|---|---|
| Language | three large buttons, each with one script letter | tapping a button says the language's name; a tick button confirms |
| Position | picture of a paper in a frame, camera button | how to place the paper |
| Photo | preview, retake arrow, tick | retake or continue |
| Waiting | spinner | "please wait" |
| Readback | ear icon, replay | the clip from `readback()` |
| Warning | shield or caution shape, replay, arrow | the safety warning (SRS Appendix E) |
| Sample | arrow to `/patient/sample` | handled by Person 2's screen |

- [ ] Reuse `toJpeg` and `extract(photo, 'patient')`. Same upload code as the pharmacist.
- [ ] If `extract` fails, or `readback` gives `null`, play the "could not read, ask a pharmacist" prompt and offer retake. Never show the extraction instead.
- [ ] The warning's arrow is **disabled until the warning clip fires `ended`**. If the clip fails to play, it stays disabled and offers replay.
- [ ] Leaving or retaking clears the previous extraction and stops audio.
- [ ] Until Person 4's clips exist, use silent placeholder files with the final names.

### 7. Marker key (4:45 to 5:00)

`/key/:id`: a printable table of medicine name, marker shape in marker colour, and strength. Ask Person 2 for the shape component.

- [ ] Add a "Print" button (`window.print()`).
- [ ] Print it in black and white: can you still tell the markers apart?

### 8. Tests (5:00 to 5:30)

`tests/no-text.spec.ts`, run on a real plan and on `/patient/sample`:

```ts
const plan = page.getByTestId('patient-plan');
await expect(plan).toBeVisible();
expect((await plan.innerText()).trim()).toBe('');
expect(await plan.locator('svg text').count()).toBe(0);
expect(await plan.locator('[title]').count()).toBe(0);
expect(await plan.locator('img').count()).toBe(0);
```

- [ ] Ask Person 2 to put `data-testid="patient-plan"` on the plan root.
- [ ] Add one more check: no CSS `::before` or `::after` content inside the plan.
- [ ] Prove the test works: add a word to the plan, watch it fail, remove it.

`tests/patient-flow.spec.ts` (mock the API with `page.route`, and make audio `play()` fire `ended`):

- [ ] Running the patient flow sends `mode=patient` and **no request to `/api/plan`**.
- [ ] The warning's arrow is disabled before the clip ends and enabled after.
- [ ] A failing warning clip leaves it disabled.

### 9. Caregiver mock, only if on time

- [ ] A static text screen with sample taken and missed doses, clearly labelled "Prototype".

### 10. Integrate and test (5:30 to 6:30)

- [ ] Run all 10 test prescriptions from photo to plan in Pharmacist Mode on a real phone, and Patient Mode with 2. Note every failure and tell its owner.
- [ ] Try Patient Mode without reading the screen: close your eyes to the text and follow the voice.
- [ ] Open the app on the phone at `http://<laptop-ip>:5173`, both on the same hotspot.

## Done when

- [ ] A flagged field blocks plan generation until it is confirmed.
- [ ] An edit on this screen shows up in the plan.
- [ ] Pharmacist Mode works as before, entered from the role screen.
- [ ] Patient Mode goes from role screen to sample plan using only icons and voice.
- [ ] `patient-flow.spec.ts` passes.
- [ ] The no-text test passes.
- [ ] It works on a 360 px wide screen.

## If you get stuck

| Problem | Try |
|---|---|
| Phone cannot open the app | Same hotspot? `host: true` set? Allow Node through the Windows firewall |
| Upload fails | Check the form field is named `image` and do not set `Content-Type` yourself |
| Backend not ready | Keep using the fixture |
| No sound on the first screen | Browsers need a tap first; play only from a tap |
| Readback not ready by 5:00 | Play a fixed "a pharmacist must check what was read" clip and tell judges readback is not built |

**Depends on:** Person 3 (`/extract` by 3:00, `/plan` and sample by 4:00, `/readback` by 4:30), Person 4 (Tamil prompt clips by 3:30, real readback audio by 5:30), Person 2 (plan component by 4:00). Use stand-ins until then.

**Cut first:** caregiver mock, then the print button, then English and Hindi in Patient Mode. Never cut the warning gate.
