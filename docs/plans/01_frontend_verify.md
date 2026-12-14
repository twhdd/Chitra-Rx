# Person 1: capture and verify screen

Read [00_start_here.md](00_start_here.md) first.

**Your job:** the pharmacist takes a photo, checks what was read, fixes it and presses "Generate plan". This screen is the safety net of the whole product.

**You receive:** `/extract` results from Person 3.
**You give:** a confirmed list of drugs to `POST /plan`, and the front end setup that Person 2 builds in.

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

- [ ] Routes: `/` (capture), `/verify`, `/plan/:id`, `/key/:id`.
- [ ] `src/types.ts`: `Drug`, `Extraction`, `Plan`, copied field for field from the contract.
- [ ] Push this early so Person 2 can start.

### 2. API helper (0:30 to 0:45)

`src/api.ts` with three functions: `extract(file)`, `createPlan(language, drugs)`, `getPlan(id)`. Each throws an error with a readable message when the response is not OK.

- [ ] While the backend is not ready, `extract` returns `fixtures/prescription.json`.

### 3. Capture screen (0:45 to 1:30)

- [ ] `<input type="file" accept="image/*" capture="environment">`. On a phone this opens the camera and works without HTTPS.
- [ ] Before upload, draw the image on a `canvas` with the long edge at 1600 px and export JPEG at quality 0.85.
- [ ] Show a preview with "Retake" and "Read prescription".
- [ ] Show a loading state, and an error message with a retry button.

### 4. Verify screen (1:30 to 3:00)

Layout: photo on the left (top on a phone), one editable row per medicine.

- [ ] Fields per row: name, strength, form (dropdown), written instruction (`sig_text`, read-only), morning, noon, night (dropdown: 0 to 4 in steps of 0.5), food, days, as needed.
- [ ] A field named in `needs_review` gets a yellow background and its own "Confirm" tick box. Editing the field also confirms it.
- [ ] A row with `flags` containing `qid` shows: "Four times a day is not supported. Explain this medicine in person." The only action is "Remove from plan".
- [ ] "Add medicine" and "Remove" buttons.
- [ ] Language picker: Tamil, Hindi, English.
- [ ] A visible notice: "An aid, not medical advice. Check against the prescription."

### 5. The generate button (3:00 to 3:30)

Keep it **disabled** while any of these is true:

- a highlighted field is not confirmed
- a `qid` row is still there
- `days` is empty on a medicine that is not "as needed"
- a medicine that is not "as needed" has 0 in all three slots
- there are no medicines, or more than five

- [ ] Show in one line *why* it is disabled.
- [ ] On click, call `createPlan` and go to `/plan/{plan_id}`.

### 6. Marker key (3:30 to 4:15)

`/key/:id`: a printable table of medicine name, marker shape in marker colour, and strength. Ask Person 2 for the shape component.

- [ ] Add a "Print" button (`window.print()`).
- [ ] Print it in black and white: can you still tell the markers apart?

### 7. No-text test (4:15 to 5:00)

- [ ] Copy the test in section 3 of [03_Claude_Code_Uses.md](../03_Claude_Code_Uses.md) into `tests/no-text.spec.ts`.
- [ ] Ask Person 2 to put `data-testid="patient-plan"` on the plan root.
- [ ] Add one more check: no CSS `::before` or `::after` content inside the plan.
- [ ] Prove the test works: add a word to the plan, watch it fail, remove it.

### 8. Caregiver mock, only if on time (5:00 to 5:45)

- [ ] A static text screen with sample taken and missed doses, clearly labelled "Prototype".

### 9. Integrate and test (5:00 to 6:30)

- [ ] Run all 10 test prescriptions from photo to plan on a real phone. Note every failure and tell its owner.
- [ ] Open the app on the phone at `http://<laptop-ip>:5173`, both on the same hotspot.

## Done when

- [ ] A flagged field blocks plan generation until it is confirmed.
- [ ] An edit on this screen shows up in the plan.
- [ ] The no-text test passes.
- [ ] It works on a 360 px wide screen.

## If you get stuck

| Problem | Try |
|---|---|
| Phone cannot open the app | Same hotspot? `host: true` set? Allow Node through the Windows firewall |
| Upload fails | Check the form field is named `image` and do not set `Content-Type` yourself |
| Backend not ready | Keep using the fixture |

**Cut first:** caregiver mock, then the print button.
