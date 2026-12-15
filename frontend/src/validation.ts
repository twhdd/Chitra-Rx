import {
  FORM_OPTIONS,
  MARKER_PAIR_MAP,
  type ExtractedDrug,
  type Extraction,
  type FlagType,
  type FoodType,
  type FormType,
  type LanguageCode,
  type MarkerColour,
  type MarkerShape,
  type Plan,
  type PlanDrug,
} from './types'

const VALID_FORMS = new Set<string>(FORM_OPTIONS)
const VALID_FOODS = new Set<string>(['before', 'after', 'any'])
const VALID_FLAGS = new Set<string>(['qid', 'sos', 'stat'])
const VALID_LANGUAGES = new Set<string>(['ta', 'hi', 'en'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isValidDoseNumber(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false
  if (value < 0 || value > 4) return false
  // Must be a 0.5 increment
  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-9
}

function validateAudioPath(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') {
    throw new Error(`Invalid audio path for ${field}.`)
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  // Reject external URLs or malformed /api/null strings
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed === '/api/null' ||
    trimmed === 'null' ||
    !trimmed.startsWith('/audio/')
  ) {
    throw new Error(`Unsupported audio path "${trimmed}" for ${field}.`)
  }
  return trimmed
}

function validateExtractedDrug(raw: unknown, index: number): ExtractedDrug {
  if (!isRecord(raw)) {
    throw new Error(`Extraction item ${index + 1} is not an object.`)
  }

  const name = raw.name === null || raw.name === undefined ? null : String(raw.name)
  const strength =
    raw.strength === null || raw.strength === undefined ? null : String(raw.strength)

  let form: FormType | null = null
  if (raw.form !== null && raw.form !== undefined && raw.form !== '') {
    if (typeof raw.form !== 'string' || !VALID_FORMS.has(raw.form)) {
      throw new Error(`Unsupported form "${String(raw.form)}" on item ${index + 1}.`)
    }
    form = raw.form as FormType
  }

  if (!isRecord(raw.slots)) {
    throw new Error(`Missing slots object on item ${index + 1}.`)
  }

  const parseExtractionSlot = (v: unknown): number | null => {
    if (v === null || v === undefined) return null
    if (!isValidDoseNumber(v)) return null
    return v
  }

  let food: FoodType | null = null
  if (raw.food !== null && raw.food !== undefined && raw.food !== '') {
    if (typeof raw.food !== 'string' || !VALID_FOODS.has(raw.food)) {
      throw new Error(`Unsupported food relation "${String(raw.food)}" on item ${index + 1}.`)
    }
    food = raw.food as FoodType
  }

  let days: number | null = null
  if (raw.days !== null && raw.days !== undefined) {
    if (typeof raw.days !== 'number' || !Number.isInteger(raw.days) || raw.days <= 0) {
      days = null
    } else {
      days = raw.days
    }
  }

  const flagsRaw = Array.isArray(raw.flags) ? raw.flags : []
  const flags: FlagType[] = []
  for (const f of flagsRaw) {
    if (typeof f === 'string' && VALID_FLAGS.has(f)) {
      flags.push(f as FlagType)
    }
  }

  return {
    name,
    strength,
    form,
    sig_text: typeof raw.sig_text === 'string' ? raw.sig_text : '',
    slots: {
      morning: parseExtractionSlot(raw.slots.morning),
      noon: parseExtractionSlot(raw.slots.noon),
      night: parseExtractionSlot(raw.slots.night),
    },
    food,
    days,
    as_needed: Boolean(raw.as_needed),
    flags,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    confidence: isRecord(raw.confidence)
      ? {
          name: typeof raw.confidence.name === 'number' ? raw.confidence.name : undefined,
          slots: typeof raw.confidence.slots === 'number' ? raw.confidence.slots : undefined,
          food: typeof raw.confidence.food === 'number' ? raw.confidence.food : undefined,
          days: typeof raw.confidence.days === 'number' ? raw.confidence.days : undefined,
        }
      : undefined,
  }
}

export function validateExtractionResponse(raw: unknown): Extraction {
  if (!isRecord(raw)) {
    throw new Error('Extraction response is not a valid JSON object.')
  }
  if (!Array.isArray(raw.drugs)) {
    throw new Error('Extraction response is missing the drugs list.')
  }
  if (!Array.isArray(raw.needs_review)) {
    throw new Error('Extraction response is missing needs_review.')
  }

  return {
    drugs: raw.drugs.map((d, i) => validateExtractedDrug(d, i)),
    needs_review: raw.needs_review.map((p) => String(p)),
  }
}

function validatePlanDrug(
  raw: unknown,
  index: number,
  seenColours: Set<MarkerColour>,
): PlanDrug {
  if (!isRecord(raw)) {
    throw new Error(`Plan medicine ${index + 1} is malformed.`)
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new Error(`Plan medicine ${index + 1} is missing a name.`)
  }
  if (typeof raw.form !== 'string' || !VALID_FORMS.has(raw.form)) {
    throw new Error(`Plan medicine ${index + 1} has an invalid form.`)
  }
  if (typeof raw.food !== 'string' || !VALID_FOODS.has(raw.food)) {
    throw new Error(`Plan medicine ${index + 1} has an invalid food relation.`)
  }
  if (!isRecord(raw.slots)) {
    throw new Error(`Plan medicine ${index + 1} is missing dose slots.`)
  }

  const { morning, noon, night } = raw.slots
  if (
    !isValidDoseNumber(morning) ||
    !isValidDoseNumber(noon) ||
    !isValidDoseNumber(night)
  ) {
    throw new Error(`Plan medicine ${index + 1} has invalid dose counts.`)
  }

  const asNeeded = Boolean(raw.as_needed)
  const flagsRaw = Array.isArray(raw.flags) ? raw.flags : []
  const flags = flagsRaw.filter(
    (f): f is FlagType => typeof f === 'string' && VALID_FLAGS.has(f),
  )
  if (flags.includes('qid')) {
    throw new Error('QID medications cannot appear in a patient plan.')
  }

  let days: number | null = null
  if (raw.days !== null && raw.days !== undefined) {
    if (typeof raw.days !== 'number' || !Number.isInteger(raw.days) || raw.days <= 0) {
      throw new Error(`Plan medicine ${index + 1} has an invalid duration.`)
    }
    days = raw.days
  }
  if (!asNeeded && days === null) {
    throw new Error(`Plan medicine ${index + 1} is missing required course days.`)
  }
  if (!asNeeded && morning + noon + night <= 0) {
    throw new Error(`Scheduled medicine ${index + 1} has zero doses.`)
  }

  const colour = raw.marker_colour
  const shape = raw.marker_shape
  if (
    typeof colour !== 'string' ||
    !(colour in MARKER_PAIR_MAP) ||
    typeof shape !== 'string' ||
    MARKER_PAIR_MAP[colour as MarkerColour] !== shape
  ) {
    throw new Error(`Plan medicine ${index + 1} has an invalid marker pair.`)
  }

  const typedColour = colour as MarkerColour
  if (seenColours.has(typedColour)) {
    throw new Error(`Duplicate marker "${typedColour}" in plan.`)
  }
  seenColours.add(typedColour)

  if (!isRecord(raw.audio)) {
    throw new Error(`Plan medicine ${index + 1} is missing audio metadata.`)
  }

  return {
    name: raw.name.trim(),
    strength: typeof raw.strength === 'string' ? raw.strength : '',
    form: raw.form as FormType,
    sig_text: typeof raw.sig_text === 'string' ? raw.sig_text : '',
    slots: { morning, noon, night },
    food: raw.food as FoodType,
    days,
    as_needed: asNeeded,
    flags,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    marker_colour: typedColour,
    marker_shape: shape as MarkerShape,
    audio: {
      morning: validateAudioPath(raw.audio.morning, 'morning'),
      noon: validateAudioPath(raw.audio.noon, 'noon'),
      night: validateAudioPath(raw.audio.night, 'night'),
    },
  }
}

export function validatePlanResponse(raw: unknown): Plan {
  if (!isRecord(raw)) {
    throw new Error('Plan response is not a valid JSON object.')
  }
  if (typeof raw.plan_id !== 'string' || !raw.plan_id.trim()) {
    throw new Error('Plan response is missing plan_id.')
  }
  if (typeof raw.language !== 'string' || !VALID_LANGUAGES.has(raw.language)) {
    throw new Error('Plan response has an unsupported language.')
  }
  if (!Array.isArray(raw.drugs) || raw.drugs.length === 0 || raw.drugs.length > 5) {
    throw new Error('Plan must contain between 1 and 5 medicines.')
  }

  const seenColours = new Set<MarkerColour>()
  const drugs = raw.drugs.map((d, i) => validatePlanDrug(d, i, seenColours))

  return {
    plan_id: raw.plan_id,
    language: raw.language as LanguageCode,
    drugs,
  }
}
