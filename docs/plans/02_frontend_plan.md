# Person 2: the wordless plan

Read [00_start_here.md](00_start_here.md) first.

**Your job:** the screen the patient sees. A person who cannot read must work out *what to take, when, how much, and with or without food*. The same plan component serves both modes:

- a **verified plan** from Pharmacist Mode (`/plan/:id`), and
- the **verified sample plan** in Patient Mode (`/patient/sample`), which is not made from the patient's photo.

Person 1 builds the Patient Mode screens before the plan (language, capture, readback, warning). Those are not your screens; the no-text rule you guard is for the plan view.

**You receive:** the plan JSON (use `fixtures/plan.json` and `fixtures/verified_sample_plan.json` until the backend works), the project setup and `prompts.ts` from Person 1, prompt clips from Person 4.
**You give:** `Plan.tsx`, the icon components, the sounds, and a `Marker` component for Person 1's key.

**Already there:** the icon components, `Marker`, `IconGallery.tsx` and `sounds.ts` (`playMorning`, `playNoon`, `playNight`, `stopChime`) are on branch `p2-plan`, not yet merged.

## Learn tonight (about 1 hour)

- Drawing simple SVG shapes: `circle`, `rect`, `polygon`, `path`, `viewBox`.
- Playing audio in the browser (`new Audio(url).play()`), and that browsers only allow it **after a tap**.
- Search for "pictogram medication instructions low literacy" and note what confuses people.

## Tonight: sketch on paper

Draw each item below, show the sketches to someone who has not seen the project, and ask what each means. Change any they get wrong. This is design work, not code.

## Layout

One card per medicine, stacked. Three columns: morning, noon, night.

```text
┌──────────────────────────────────────────┐
│ [marker]  [tablet icon]      [plate →]   │
│   🌅            ☀️              🌙        │
│    ●             ·               ●       │
│ ○○○○○○○○○○ (days)                        │
└──────────────────────────────────────────┘
```

The emoji above only show position. Draw your own SVG icons.

## Steps

### 1. Icon components (0:00 to 1:00)

Mostly done on `p2-plan`: merge, then check every icon on the gallery.

All in `src/components/icons/`, inline SVG, no `<text>`, no `<title>`, no image files.

| Component | Shows |
|---|---|
| `SlotIcon` | sun half above the horizon (morning), full sun (noon), moon (night) |
| `Marker` | one of five shapes filled with its colour; props `shape`, `colour`, `size` |
| `FormIcon` | tablet, capsule, spoon (syrup), syringe, dropper, generic bottle (other) |
| `FoodIcon` | plate and fork with an arrow before it, after it, or nothing for `any` |
| `DoseDots` | 1 to 4 large dots; a half is a half-filled pill |
| `DaysRow` | one circle per day up to 14; above 14 a filled bar |
| `AsNeededIcon` | something that reads as "only when unwell", for example a person holding their head with a pill |

- [ ] Make a scratch route that shows every icon at once, so you can check them together.
- [ ] Give `Marker` to Person 1 as soon as it exists.

### 2. Plan screen (1:00 to 3:00)

- [ ] Root element has `data-testid="patient-plan"`.
- [ ] One `PlanView({ plan })` component. `/plan/:id` loads with `getPlan(id)`; `/patient/sample` loads with `getSamplePlan(language)`. No second rendering path.
- [ ] Draw medicines **only when `plan.status` is `verified` or `verified_demo`**. Anything else shows the error shape.
- [ ] One card per drug. An empty slot is faint, not missing, so the columns line up.
- [ ] A medicine with `as_needed` shows `AsNeededIcon` instead of the three columns.
- [ ] Tap targets at least 48 px, strong contrast, fits 360 px width.
- [ ] No text anywhere, including while loading and on errors. Use a spinner icon and a "!" drawn as a shape, not typed.

### 3. Tap to hear (3:00 to 4:00)

- [ ] Same behaviour in the sample plan. If playback fails, never read out anything from another source.
- [ ] Each non-empty slot is a `<button>` with only icons inside. Tapping plays `'/api' + drug.audio[slot]`.
- [ ] While a clip plays, give the button a visible ring. Stop the previous clip first.
- [ ] If the clip is missing, play the slot chime so the tap still does something.

### 3a. Sample plan entry (4:00 to 4:45)

For `plan.status === 'verified_demo'`:

- [ ] A large play button on entry. Tapping it plays the **sample notice** ("this is an example, not made from your prescription"), then "tap a picture to hear it". Slot buttons stay disabled until the notice has finished.
- [ ] A distinct striped frame around the whole plan, with no text, so it never looks like a real plan.
- [ ] A speaker button that replays the notice.
- [ ] Opening `/patient/sample` directly still plays the notice first.

### 4. Sounds and reminders (4:45 to 5:15)

`src/sounds.ts`, using Web Audio, no files needed:

- morning: two rising notes
- noon: one long note
- night: two falling notes

- [ ] Start the audio context on the first tap, for example a large sun button on entry.
- [ ] For the demo, holding the slot icon for one second sets off that reminder: chime, then the column pulses.
- [ ] No phone notifications. They contain text.

### 5. Check with people (5:15 to 6:00)

- [ ] Show the plan to 3 to 5 people outside the team. Ask: "What do you take in the morning?", "Before or after food?", "Which packet?"
- [ ] On the sample plan also ask: "Is this your medicine plan?" The right answer is no.
- [ ] Write down correct and wrong answers, and give the count to Person 5.
- [ ] Fix the worst confusion only.

### 6. Polish (6:00 to 6:30)

- [ ] Run Person 1's no-text test on both plan routes and fix any failure.
- [ ] Check it on the demo phone at full brightness, from arm's length.

## Done when

- [ ] Dots, food, days and markers match the plan JSON for every test case, including a half tablet, a 30-day course and an as-needed medicine.
- [ ] Two medicines of the same form are still easy to tell apart, also in greyscale.
- [ ] Tapping a slot plays audio.
- [ ] No text on the screen.
- [ ] The sample plan plays its notice before any dose audio, and looks different from a real plan.
- [ ] A plan with any other `status` draws no medicines (test by editing the fixture).

## If you get stuck

| Problem | Try |
|---|---|
| No sound on the phone | The first sound must come from a tap; check the silent switch and volume |
| Icon takes too long | Use the simplest shape that reads, and move on |
| Shapes look alike when small | Increase size before changing the shape |

**Depends on:** Person 3 (sample fixture by 0:30, sample route by 4:00), Person 4 (sample notice clip by 3:30, sample dose clips by 4:45; until then use chimes), Person 1 (routes, `prompts.ts`, API helpers).

**Cut first:** reminder pulse, then the dropper and syringe icons (use the generic bottle). Never cut the sample notice or the status check.
