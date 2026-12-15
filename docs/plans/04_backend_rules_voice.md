# Person 4: shorthand table and voice

Read [00_start_here.md](00_start_here.md) first.

**Your job:** turn the written instruction into a schedule without ever guessing, then speak it. A wrong line here is a wrong dose, so this is the most safety-critical seat.

There are **three kinds of audio**. Keep them in separate functions:

| Kind | Function | Used for | May it sound like an instruction? |
|---|---|---|---|
| Medication instruction audio | `make_clips(drug, language)` | verified plans and the sample only | Yes |
| Extraction readback | `make_readback_clip(extraction, language)` | Patient Mode, unverified data | **No** |
| Spoken prompts, warning, sample notice | `scripts/make_prompts.py` | guiding the patient | No |

The same `normalise()` serves both modes. Do not write a patient version.

**You receive:** drug records from Person 3.
**You give:**

```python
normalise(drug: dict) -> tuple[dict, list[str]]
#   dict: slots, food, days, as_needed, flags
#   list: fields to review, from "slots", "food", "days"

make_clips(drug: dict, language: str) -> dict
#   {"morning": "/audio/x.mp3" or None, "noon": ..., "night": ...}

make_readback_clip(extraction: dict, language: str) -> str | None
#   one clip for the whole extraction: {"drugs": [...], "needs_review": [...]}
```

## Learn tonight (about 1.5 hours)

- Shorthand: plan section 3.3 and SRS Appendix B.
- `pytest` basics and Python `re`.
- [ElevenLabs text to speech](https://elevenlabs.io/docs/capabilities/text-to-speech). Make an account and play a Tamil and a Hindi sentence.
- [ ] Get [Voice_Translation_Sheet.xlsx](../Voice_Translation_Sheet.xlsx) to the Tamil and Hindi reviewers tonight, if not already done. This can stop the voice feature.
- [ ] The sheet **does not yet contain** the Patient Mode sentences (prompts, warning, readback, sample notice). Add the rows below and send them too.

## Steps

### 1. Write the tests first (0:00 to 1:30)

`backend/tests/test_shorthand.py`. Slots are (morning, noon, night).

| Input | Slots | Food | Days | Review / flags |
|---|---|---|---|---|
| `1-0-1 AC x 1/12` | 1,0,1 | before | 30 | none |
| `BD PC x 5 days` | 1,0,1 | after | 5 | none |
| `TDS x 1/52` | 1,1,1 | any | 7 | none |
| `OD x 10/7` | 1,0,0 | any | 10 | slots |
| `HS x 5d` | 0,0,1 | any | 5 | none |
| `2 tab BD for 2 weeks` | 2,0,2 | any | 14 | none |
| `1/2 tab BD x 5 days` | 0.5,0,0.5 | any | 5 | slots |
| `QID x 5/7` | 0,0,0 | any | 5 | slots, flag `qid` |
| `SOS` | 0,0,0 | any | null | slots, flag `sos`, as needed |
| `Stat` | 0,0,0 | any | null | slots, days, flag `stat` |
| `1-0-1` | 1,0,1 | any | null | days |
| `1-0-1 x 1/2` | 1,0,1 | any | null | days |
| `5-0-0 x 3 days` | 0,0,0 | any | 3 | slots |
| `1-0-0-1 x 3 days` | 0,0,0 | any | 3 | slots |
| `XYZ x 3 days` | 0,0,0 | any | 3 | slots |
| empty string | 0,0,0 | any | null | slots, days |

- [ ] Add `QD`, `BID`, `TID`, `0-0-1`, `before food`, `after food` and mixed case.
- [ ] Add: two conflicting instructions (`BD TDS`) → review slots.
- [ ] Run them and watch them fail.

### 2. Write the parser (1:30 to 2:45)

`app/shorthand.py`. Work in this order:

1. Lower-case and tidy spaces.
2. **Take the duration out first**, using only the forms in the duration table. This stops `1/12` being read as a dose.
3. Take out food words.
4. Read a leading count (`1/2`, `½`, `2`) with an optional form word.
5. Read the frequency word or the `a-b-c` pattern.
6. **If anything is left over that you did not understand, add `slots` to review.** A leftover must never be ignored silently.

- [ ] All tests pass.
- [ ] Give `normalise` to Person 3.
- [ ] Ask one teammate to read your table against SRS Appendix B, line by line.

### 2a. Spoken prompts and warning (2:45 to 3:30)

Person 1 waits for these. Put the reviewed text in `app/prompts.json` as `{id: {ta, hi, en}}`. `scripts/make_prompts.py` writes `frontend/public/prompts/{language}/{id}.mp3`. Commit the MP3s so they play offline. Never commit the key.

| ID | English (baseline) |
|---|---|
| `role` | "Are you the patient, or the pharmacist? Tap the person if you are the patient." |
| `lang` | "English." (each language says its own name) |
| `position` | "Put the prescription flat, in good light. Then tap the camera." |
| `review_photo` | "To take the photo again, tap the arrow. To continue, tap the tick." |
| `wait` | "Please wait. The computer is reading your prescription." |
| `failed` | "The computer could not read this. Take the photo again, or ask a pharmacist." |
| `replay` | "Tap the speaker to hear it again." |
| `warning` | "This prescription has been interpreted using AI and has not been verified by a pharmacist. Please cross-check all medication names, strengths and instructions with a qualified pharmacist before following this schedule." |
| `sample_notice` | "What comes next is an example plan. It is not made from your prescription. Do not take any medicine because of it." |
| `sample_tap` | "Tap a picture to hear how a checked plan sounds." |

- [ ] Use the `warning` wording exactly; translate it with the reviewer, not a machine.
- [ ] Tamil first. A language without reviewed wording is not offered in the demo.
- [ ] Pre-generate the sample plan's dose clips with `make_clips()` for Person 3's sample fixture.
- [ ] Ask the team whether each sample dose clip should begin with "This is an example" (recommended).

### 3. Sentence templates (3:30 to 4:00)

`app/voice.py`, `sentence(drug, slot, language) -> str`.

English shape: *"From the packet with the blue circle sticker, take one tablet after food, in the morning."*

- [ ] Use the reviewers' exact wording for Tamil and Hindi. Never machine-translate a dose sentence on the day without a fluent check.
- [ ] Look up words for colour, shape, count, medicine form, food and time. Same input, same sentence.
- [ ] Leave out the food phrase when food is `any`.
- [ ] A missing word (an unusual form or count) means **no clip**, not an invented one. Note it for the pharmacist.
- [ ] Check the sheet covers halves, syrup spoons and "as needed". Ask the reviewers for what is missing.

### 4. Make the clips (4:00 to 4:45)

```python
r = requests.post(
    f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}",
    headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
    json={"text": text, "model_id": os.environ["ELEVENLABS_MODEL"]},
    timeout=30,
)
r.raise_for_status()
```

`r.content` is the MP3.

- [ ] Choose a model that lists both Tamil and Hindi on the [models page](https://elevenlabs.io/docs/models). Test both before fixing it in `.env`.
- [ ] Name each file by a hash of model, voice and text, in `backend/data/audio/`. If it exists, do not call again. This saves quota and works offline.
- [ ] No clip for a slot with 0 doses.
- [ ] Get Tamil working from end to end, then add Hindi.

### 4a. Extraction readback (4:45 to 5:30)

It says what the computer read. It is **not** advice.

| Part | English shape |
|---|---|
| Opening (always first) | "This is what the computer read. A pharmacist has not checked it." |
| Name | "Medicine one. The computer read the name Metformin." |
| Times | "It read one tablet in the morning, and one at night." |
| Food | "It read: before food." |
| Days | "It read a course of thirty days." |
| Unclear part | "It could not read the times clearly." |
| Ending | "Please show the paper to a pharmacist." |

- [ ] Never use "take". No marker colours or shapes: nothing has been assigned.
- [ ] A field in `needs_review`, or `null`, is **not spoken as a value**; say that part was not clear. This covers flagged slots, days, name and food, and `qid`, `sos` or `stat` medicines.
- [ ] Missing wording (unusual number, form or count) is treated as unclear, not invented.
- [ ] Cache by the same hash as other clips. Files stay in `backend/data/audio/`, never in `frontend/public/`.
- [ ] `tests/test_voice.py`: the text starts with the opening line; contains no "take"; a flagged slot yields no count or time; same input gives the same text.
- [ ] Strength and days are the first things to drop if time is short.

### 5. Verify and cache (5:30 to 6:30)

- [ ] A fluent speaker listens to every demo clip: doses, readback, prompts and warning. A wrong word is a safety bug.
- [ ] Generate and keep all clips for the demo prescriptions.
- [ ] Test playback with Wi-Fi off.
- [ ] Help Person 3 with any `needs_review` cases that look wrong.

## Done when

- [ ] Every test passes, and no unclear input produces a schedule without a review flag.
- [ ] Tamil and Hindi clips are checked by a fluent speaker.
- [ ] Clips play offline.
- [ ] `test_voice.py` passes: the readback never gives instructions or speaks a flagged value.

## If you get stuck

| Problem | Try |
|---|---|
| A new shorthand appears | Flag it. Do not add a rule you are unsure of |
| 401 from ElevenLabs | Key missing from `.env`, or server not restarted |
| Number or colour words sound wrong | Spell them as words in the template |

**Depends on:** the fluent reviewers (outside the team, start first), Person 3 (drug records, stored extraction).
**Others depend on you:** Person 1 for prompt clips (3:30), Person 3 for `normalise` (2:45), `make_clips` (4:45), readback (5:30), Person 2 for the sample notice (3:30) and sample dose clips (4:45). Get the reviewed Tamil wording by 2:45.

**Cut first:** English, then Hindi, then strength and days in the readback. **Never cut:** the tests, the warning, the sample notice.
