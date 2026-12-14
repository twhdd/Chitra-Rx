# Person 2: the wordless plan

Read [00_start_here.md](00_start_here.md) first.

**Your job:** the screen the patient sees. A person who cannot read must work out *what to take, when, how much, and with or without food*.

**You receive:** the plan JSON (use `fixtures/plan.json` until the backend works) and the project setup from Person 1.
**You give:** `Plan.tsx`, the icon components, the sounds, and a `Marker` component for Person 1's key.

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

### 1. Icon components (0:00 to 2:00)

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

### 2. Plan screen (2:00 to 3:00)

- [ ] Root element has `data-testid="patient-plan"`.
- [ ] Load the plan by id from the route.
- [ ] One card per drug. An empty slot is faint, not missing, so the columns line up.
- [ ] A medicine with `as_needed` shows `AsNeededIcon` instead of the three columns.
- [ ] Tap targets at least 48 px, strong contrast, fits 360 px width.
- [ ] No text anywhere, including while loading and on errors. Use a spinner icon and a "!" drawn as a shape, not typed.

### 3. Tap to hear (3:00 to 4:00)

- [ ] Each non-empty slot is a `<button>` with only icons inside. Tapping plays `'/api' + drug.audio[slot]`.
- [ ] While a clip plays, give the button a visible ring. Stop the previous clip first.
- [ ] If the clip is missing, play the slot chime so the tap still does something.

### 4. Sounds and reminders (4:00 to 5:00)

`src/sounds.ts`, using Web Audio, no files needed:

- morning: two rising notes
- noon: one long note
- night: two falling notes

- [ ] Start the audio context on the first tap, for example a large sun button on entry.
- [ ] For the demo, holding the slot icon for one second sets off that reminder: chime, then the column pulses.
- [ ] No phone notifications. They contain text.

### 5. Check with people (5:00 to 6:00)

- [ ] Show the plan to 3 to 5 people outside the team. Ask: "What do you take in the morning?", "Before or after food?", "Which packet?"
- [ ] Write down correct and wrong answers, and give the count to Person 5.
- [ ] Fix the worst confusion only.

### 6. Polish (6:00 to 6:30)

- [ ] Run Person 1's no-text test and fix any failure.
- [ ] Check it on the demo phone at full brightness, from arm's length.

## Done when

- [ ] Dots, food, days and markers match the plan JSON for every test case, including a half tablet, a 30-day course and an as-needed medicine.
- [ ] Two medicines of the same form are still easy to tell apart, also in greyscale.
- [ ] Tapping a slot plays audio.
- [ ] No text on the screen.

## If you get stuck

| Problem | Try |
|---|---|
| No sound on the phone | The first sound must come from a tap; check the silent switch and volume |
| Icon takes too long | Use the simplest shape that reads, and move on |
| Shapes look alike when small | Increase size before changing the shape |

**Cut first:** reminder pulse, then the dropper and syringe icons (use the generic bottle).
