import {
  FOOD_OPTIONS,
  FORM_OPTIONS,
  LANGUAGE_LABELS,
  MARKER_SPECS,
  PLAN_SLOTS,
  type Confidence,
  type ConfirmedDrug,
  type Extraction,
  type ExtractionSource,
  type ExtractedDrug,
  type FlagType,
  type FoodType,
  type FormType,
  type LanguageCode,
  type Plan,
  type PlanAudio,
  type PlanDrug,
  type ReadbackResponse,
  type Slots,
} from './types.ts'

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const AUDIO_PATTERN = /^\/audio\/[A-Za-z0-9._-]+\.mp3$/
const REVIEW_PATTERN = /^drugs\[(0|[1-9]\d*)\]\.(name|form|slots|food|days)$/
const FLAGS: readonly FlagType[] = ['qid', 'sos', 'stat']
const LANGUAGES = Object.keys(LANGUAGE_LABELS) as LanguageCode[]
const FOODS = FOOD_OPTIONS.map(({ value }) => value)
const FORMS = FORM_OPTIONS

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function invalid(path: string): never {
  throw new TypeError(`Invalid contract-v1 value at ${path}`)
}

function exactKeys(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  path: string,
): void {
  for (const key of required) {
    if (!Object.hasOwn(value, key)) invalid(`${path}.${key}`)
  }
  const allowed = new Set([...required, ...optional])
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) invalid(`${path}.${key}`)
  }
}

function string(value: unknown, path: string, nonempty = false): string {
  if (typeof value !== 'string' || (nonempty && value.trim().length === 0)) invalid(path)
  return value
}

function nullableString(value: unknown, path: string): string | null {
  return value === null ? null : string(value, path)
}

function enumValue<const T extends readonly string[]>(
  value: unknown,
  choices: T,
  path: string,
): T[number] {
  if (typeof value !== 'string' || !choices.includes(value)) invalid(path)
  return value as T[number]
}

function id(value: unknown, path: string): string {
  const parsed = string(value, path)
  if (!ID_PATTERN.test(parsed)) invalid(path)
  return parsed
}

function dose(value: unknown, path: string): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 4 ||
    !Number.isInteger(value * 2)
  ) {
    invalid(path)
  }
  return value
}

function positiveDays(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) invalid(path)
  return value
}

function parseSlots(value: unknown, path: string): Slots | null {
  if (value === null) return null
  if (!isRecord(value)) invalid(path)
  exactKeys(value, PLAN_SLOTS, [], path)
  return {
    morning: dose(value.morning, `${path}.morning`),
    noon: dose(value.noon, `${path}.noon`),
    night: dose(value.night, `${path}.night`),
  }
}

function parseFlags(value: unknown, path: string, plan = false): FlagType[] {
  if (!Array.isArray(value)) invalid(path)
  const parsed = value.map((flag, index) =>
    enumValue(flag, plan ? (['sos'] as const) : FLAGS, `${path}[${index}]`),
  )
  if (new Set(parsed).size !== parsed.length) invalid(path)
  return parsed
}

function parseConfidence(value: unknown, path: string): Confidence {
  if (!isRecord(value)) invalid(path)
  const keys = ['name', 'slots', 'food', 'days'] as const
  exactKeys(value, keys, [], path)
  const result = {} as Confidence
  for (const key of keys) {
    const confidence = value[key]
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      invalid(`${path}.${key}`)
    }
    result[key] = confidence
  }
  return result
}

function parseExtractedDrug(value: unknown, index: number): ExtractedDrug {
  const path = `drugs[${index}]`
  if (!isRecord(value)) invalid(path)
  const fields = [
    'name',
    'strength',
    'form',
    'sig_text',
    'slots',
    'food',
    'days',
    'as_needed',
    'flags',
    'notes',
    'confidence',
  ] as const
  exactKeys(value, fields, [], path)

  const form =
    value.form === null ? null : enumValue(value.form, FORMS, `${path}.form`) as FormType
  const food =
    value.food === null ? null : enumValue(value.food, FOODS, `${path}.food`) as FoodType
  const days = value.days === null ? null : positiveDays(value.days, `${path}.days`)
  if (typeof value.as_needed !== 'boolean') invalid(`${path}.as_needed`)
  const flags = parseFlags(value.flags, `${path}.flags`)
  const slots = parseSlots(value.slots, `${path}.slots`)
  if (flags.includes('sos') && !value.as_needed) invalid(`${path}.as_needed`)
  if ((flags.includes('qid') || flags.includes('stat') || value.as_needed) && slots !== null) {
    invalid(`${path}.slots`)
  }
  if (flags.includes('stat') && days !== null) invalid(`${path}.days`)
  if (!value.as_needed && slots === null && !flags.includes('qid') && !flags.includes('stat')) {
    // A null schedule is valid only when explicitly unresolved and reviewable.
    // The response-level review list is checked in parseExtractionResponse.
  }

  return {
    name: nullableString(value.name, `${path}.name`),
    strength: nullableString(value.strength, `${path}.strength`),
    form,
    sig_text: nullableString(value.sig_text, `${path}.sig_text`),
    slots,
    food,
    days,
    as_needed: value.as_needed,
    flags,
    notes: string(value.notes, `${path}.notes`),
    confidence: parseConfidence(value.confidence, `${path}.confidence`),
  }
}

function validateReviewList(value: unknown, drugs: readonly ExtractedDrug[]): string[] {
  if (!Array.isArray(value)) invalid('needs_review')
  const paths = value.map((item, index) => {
    const path = string(item, `needs_review[${index}]`)
    const match = REVIEW_PATTERN.exec(path)
    if (!match || Number(match[1]) >= drugs.length) invalid(`needs_review[${index}]`)
    return path
  })
  if (new Set(paths).size !== paths.length) invalid('needs_review')

  const listed = new Set(paths)
  drugs.forEach((drug, index) => {
    const requiresReview: (keyof Pick<ExtractedDrug, 'name' | 'form' | 'slots' | 'food' | 'days'>)[] = []
    if (drug.name === null) requiresReview.push('name')
    if (drug.form === null) requiresReview.push('form')
    if (drug.food === null) requiresReview.push('food')
    if (drug.slots === null && !drug.as_needed) requiresReview.push('slots')
    if (drug.days === null && !drug.as_needed) requiresReview.push('days')
    if (drug.confidence.name < 0.8) requiresReview.push('name')
    if (drug.confidence.slots < 0.8) requiresReview.push('slots')
    if (drug.confidence.food < 0.8) requiresReview.push('food')
    if (drug.confidence.days < 0.8) requiresReview.push('days')
    for (const field of requiresReview) {
      if (!listed.has(`drugs[${index}].${field}`)) invalid('needs_review')
    }
  })
  return paths
}

export function parseExtractionResponse(value: unknown, expectedMode?: 'pharmacist' | 'patient'): Extraction {
  if (!isRecord(value)) invalid('extraction')
  exactKeys(value, ['extraction_id', 'status', 'source', 'drugs', 'needs_review'], [], 'extraction')
  const extractionId = id(value.extraction_id, 'extraction.extraction_id')
  if (value.status !== 'unverified') invalid('extraction.status')
  const source = enumValue(
    value.source,
    ['pharmacist_upload', 'patient_upload'] as const,
    'extraction.source',
  ) as ExtractionSource
  if (expectedMode && source !== `${expectedMode}_upload`) invalid('extraction.source')
  if (!Array.isArray(value.drugs)) invalid('extraction.drugs')
  const drugs = value.drugs.map(parseExtractedDrug)
  const needs_review = validateReviewList(value.needs_review, drugs)
  return { extraction_id: extractionId, status: 'unverified', source, drugs, needs_review }
}

export function parsePlanRequest(value: unknown): {
  extraction_id: string
  language: LanguageCode
  drugs: ConfirmedDrug[]
} {
  if (!isRecord(value)) invalid('plan_request')
  exactKeys(value, ['extraction_id', 'language', 'drugs'], [], 'plan_request')
  const extraction_id = id(value.extraction_id, 'plan_request.extraction_id')
  const language = enumValue(value.language, LANGUAGES, 'plan_request.language') as LanguageCode
  if (!Array.isArray(value.drugs) || value.drugs.length < 1 || value.drugs.length > 5) {
    invalid('plan_request.drugs')
  }

  const drugs = value.drugs.map((drug, index): ConfirmedDrug => {
    const path = `plan_request.drugs[${index}]`
    if (!isRecord(drug)) invalid(path)
    exactKeys(
      drug,
      ['name', 'form', 'slots', 'food', 'days', 'as_needed', 'flags'],
      ['strength', 'sig_text', 'notes', 'confidence'],
      path,
    )
    const name = string(drug.name, `${path}.name`, true)
    const form = enumValue(drug.form, FORMS, `${path}.form`) as FormType
    const slots = parseSlots(drug.slots, `${path}.slots`)
    const food = enumValue(drug.food, FOODS, `${path}.food`) as FoodType
    const days = drug.days === null ? null : positiveDays(drug.days, `${path}.days`)
    if (typeof drug.as_needed !== 'boolean') invalid(`${path}.as_needed`)
    const flags = parseFlags(drug.flags, `${path}.flags`, true) as Array<'sos'>
    if (flags.includes('sos') && !drug.as_needed) invalid(`${path}.as_needed`)
    if (drug.as_needed ? slots !== null : slots === null) invalid(`${path}.slots`)
    if (!drug.as_needed && days === null) invalid(`${path}.days`)
    if (!drug.as_needed && slots && !PLAN_SLOTS.some((slot) => slots[slot] > 0)) {
      invalid(`${path}.slots`)
    }

    return {
      name,
      form,
      slots,
      food,
      days,
      as_needed: drug.as_needed,
      flags,
      ...(drug.strength === undefined ? {} : { strength: nullableString(drug.strength, `${path}.strength`) }),
      ...(drug.sig_text === undefined ? {} : { sig_text: nullableString(drug.sig_text, `${path}.sig_text`) }),
      ...(drug.notes === undefined ? {} : { notes: string(drug.notes, `${path}.notes`) }),
      ...(drug.confidence === undefined ? {} : { confidence: parseConfidence(drug.confidence, `${path}.confidence`) }),
    }
  })

  return { extraction_id, language, drugs }
}

function parseAudio(value: unknown, path: string): string | null {
  if (value === null) return null
  if (typeof value !== 'string' || !AUDIO_PATTERN.test(value)) invalid(path)
  return value
}

function parsePlanDrug(value: unknown, index: number): PlanDrug {
  const path = `drugs[${index}]`
  if (!isRecord(value)) invalid(path)
  const required = [
    'name',
    'form',
    'slots',
    'food',
    'days',
    'as_needed',
    'flags',
    'strength',
    'sig_text',
    'notes',
    'marker_colour',
    'marker_shape',
    'audio',
  ]
  exactKeys(value, required, ['confidence'], path)

  const name = string(value.name, `${path}.name`, true)
  const form = enumValue(value.form, FORMS, `${path}.form`) as FormType
  const food = enumValue(value.food, FOODS, `${path}.food`) as FoodType
  const slots = parseSlots(value.slots, `${path}.slots`)
  const days = value.days === null ? null : positiveDays(value.days, `${path}.days`)
  if (typeof value.as_needed !== 'boolean') invalid(`${path}.as_needed`)
  const flags = parseFlags(value.flags, `${path}.flags`, true) as Array<'sos'>
  if (flags.includes('sos') && !value.as_needed) invalid(`${path}.as_needed`)
  if (value.as_needed ? slots !== null : slots === null) invalid(`${path}.slots`)
  if (value.as_needed ? days !== null : days === null) invalid(`${path}.days`)
  if (!value.as_needed && slots && !PLAN_SLOTS.some((slot) => slots[slot] > 0)) {
    invalid(`${path}.slots`)
  }
  if (!isRecord(value.audio)) invalid(`${path}.audio`)
  exactKeys(value.audio, PLAN_SLOTS, ['as_needed'], `${path}.audio`)
  const audio = {} as PlanAudio
  for (const slot of PLAN_SLOTS) {
    audio[slot] = parseAudio(value.audio[slot], `${path}.audio.${slot}`)
    if ((value.as_needed || (slots && slots[slot] === 0)) && audio[slot] !== null) {
      invalid(`${path}.audio.${slot}`)
    }
  }
  if (Object.hasOwn(value.audio, 'as_needed')) {
    audio.as_needed = parseAudio(value.audio.as_needed, `${path}.audio.as_needed`)
    if (!value.as_needed && audio.as_needed !== null) invalid(`${path}.audio.as_needed`)
  }
  if (value.confidence !== undefined) parseConfidence(value.confidence, `${path}.confidence`)

  return {
    name,
    form,
    slots,
    food,
    days,
    as_needed: value.as_needed,
    flags,
    strength: nullableString(value.strength, `${path}.strength`),
    sig_text: nullableString(value.sig_text, `${path}.sig_text`),
    notes: string(value.notes, `${path}.notes`),
    marker_colour: enumValue(
      value.marker_colour,
      ['blue', 'orange', 'black', 'yellow', 'pink'] as const,
      `${path}.marker_colour`,
    ),
    marker_shape: enumValue(
      value.marker_shape,
      ['circle', 'square', 'triangle', 'star', 'diamond'] as const,
      `${path}.marker_shape`,
    ),
    audio,
    ...(value.confidence === undefined ? {} : { confidence: value.confidence as Confidence }),
  }
}

export function parseVerifiedPlan(value: unknown, expectedPlanId?: string): Plan {
  if (!isRecord(value)) invalid('plan')
  exactKeys(value, ['plan_id', 'status', 'source', 'language', 'drugs'], [], 'plan')
  const planId = id(value.plan_id, 'plan.plan_id')
  if (expectedPlanId !== undefined && planId !== expectedPlanId) invalid('plan.plan_id')
  if (value.status !== 'verified') invalid('plan.status')
  if (value.source !== 'pharmacist_review') invalid('plan.source')
  const language = enumValue(value.language, LANGUAGES, 'plan.language') as LanguageCode
  if (!Array.isArray(value.drugs) || value.drugs.length < 1 || value.drugs.length > 5) {
    invalid('plan.drugs')
  }
  const drugs = value.drugs.map(parsePlanDrug)
  drugs.forEach((drug, index) => {
    const expected = MARKER_SPECS[index]
    if (drug.marker_colour !== expected.colour || drug.marker_shape !== expected.shape) {
      invalid(`drugs[${index}].marker`)
    }
  })
  return {
    plan_id: planId,
    status: 'verified',
    source: 'pharmacist_review',
    language,
    drugs,
  }
}

export function parsePlanResponse(value: unknown, expectedPlanId?: string): Plan {
  return parseVerifiedPlan(value, expectedPlanId)
}

export function parseReadbackResponse(
  value: unknown,
  expectedLanguage?: LanguageCode,
): ReadbackResponse {
  if (!isRecord(value)) invalid('readback')
  exactKeys(value, ['status', 'source', 'language', 'audio'], [], 'readback')
  if (value.status !== 'unverified' || value.source !== 'patient_upload') invalid('readback.status/source')
  const language = enumValue(value.language, LANGUAGES, 'readback.language') as LanguageCode
  if (expectedLanguage && language !== expectedLanguage) invalid('readback.language')
  return {
    status: 'unverified',
    source: 'patient_upload',
    language,
    audio: parseAudio(value.audio, 'readback.audio'),
  }
}
