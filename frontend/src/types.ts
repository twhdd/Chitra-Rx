export const PLAN_SLOTS = ['morning', 'noon', 'night'] as const

export type SlotKey = (typeof PLAN_SLOTS)[number]
export type PlanSlot = SlotKey
export type FormType = 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drops' | 'other'
export type FoodType = 'before' | 'after' | 'any'
export type FlagType = 'qid' | 'sos' | 'stat'
export type LanguageCode = 'ta' | 'hi' | 'en'
export type MarkerColour = 'blue' | 'orange' | 'black' | 'yellow' | 'pink'
export type MarkerShape = 'circle' | 'square' | 'triangle' | 'star' | 'diamond'
export type Slots = Record<SlotKey, number>
export type PlanAudio = Record<SlotKey, string | null> & { as_needed?: string | null }

export interface Confidence {
  name: number
  slots: number
  food: number
  days: number
}

export interface ExtractedDrug {
  name: string | null
  strength: string | null
  form: FormType | null
  sig_text: string | null
  slots: Slots | null
  food: FoodType | null
  days: number | null
  as_needed: boolean
  flags: FlagType[]
  notes: string
  confidence: Confidence
}

export type ExtractionSource = 'pharmacist_upload' | 'patient_upload'

export interface Extraction {
  extraction_id: string
  status: 'unverified'
  source: ExtractionSource
  drugs: ExtractedDrug[]
  needs_review: string[]
}

export type ExtractionResult = Extraction

export interface ConfirmedDrug {
  name: string
  form: FormType
  slots: Slots | null
  food: FoodType
  days: number | null
  as_needed: boolean
  flags: Array<'sos'>
  strength?: string | null
  sig_text?: string | null
  notes?: string
  confidence?: Confidence
}

export type Drug = ConfirmedDrug

export interface PlanDrug extends Omit<ConfirmedDrug, 'strength' | 'sig_text' | 'notes'> {
  strength: string | null
  sig_text: string | null
  notes: string
  marker_colour: MarkerColour
  marker_shape: MarkerShape
  audio: PlanAudio
  confidence?: Confidence
}

export interface Plan {
  plan_id: string
  status: 'verified'
  source: 'pharmacist_review'
  language: LanguageCode
  drugs: PlanDrug[]
}

export type PlanResult = Plan

export interface ReadbackResponse {
  status: 'unverified'
  source: 'patient_upload'
  language: LanguageCode
  audio: string | null
}

export interface MarkerSpec {
  colour: MarkerColour
  shape: MarkerShape
  hex: string
  label: string
}

export const MARKER_SPECS: readonly MarkerSpec[] = [
  { colour: 'blue', shape: 'circle', hex: '#1F6FEB', label: 'Blue circle' },
  { colour: 'orange', shape: 'square', hex: '#E8710A', label: 'Orange square' },
  { colour: 'black', shape: 'triangle', hex: '#111111', label: 'Black triangle' },
  { colour: 'yellow', shape: 'star', hex: '#F5C400', label: 'Yellow star' },
  { colour: 'pink', shape: 'diamond', hex: '#D63384', label: 'Pink diamond' },
]

export const MARKER_HEX: Record<MarkerColour, string> = {
  blue: '#1F6FEB',
  orange: '#E8710A',
  black: '#111111',
  yellow: '#F5C400',
  pink: '#D63384',
}

export const MARKER_PAIR_MAP: Record<MarkerColour, MarkerShape> = {
  blue: 'circle',
  orange: 'square',
  black: 'triangle',
  yellow: 'star',
  pink: 'diamond',
}

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  ta: 'Tamil (தமிழ்)',
  hi: 'Hindi (हिन्दी)',
  en: 'English',
}

export const FORM_OPTIONS: readonly FormType[] = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'drops',
  'other',
]

export const FOOD_OPTIONS: readonly { value: FoodType; label: string }[] = [
  { value: 'before', label: 'Before food (AC)' },
  { value: 'after', label: 'After food (PC)' },
  { value: 'any', label: 'No food instruction' },
]

export const DOSE_STEPS: readonly number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
