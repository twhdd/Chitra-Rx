export type FormType =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'injection'
  | 'drops'
  | 'other'

export type FoodType = 'before' | 'after' | 'any'

export type FlagType = 'qid' | 'sos' | 'stat'

export type LanguageCode = 'ta' | 'hi' | 'en'

export type SlotKey = 'morning' | 'noon' | 'night'

export type MarkerColour = 'blue' | 'orange' | 'black' | 'yellow' | 'pink'

export type MarkerShape = 'circle' | 'square' | 'triangle' | 'star' | 'diamond'

export interface ExtractionSlots {
  morning: number | null
  noon: number | null
  night: number | null
}

export interface Slots {
  morning: number
  noon: number
  night: number
}

export interface Confidence {
  name?: number
  slots?: number
  food?: number
  days?: number
}

/** Raw drug item as returned by /extract (fields may be unknown/null). */
export interface ExtractedDrug {
  name: string | null
  strength: string | null
  form: FormType | null
  sig_text: string
  slots: ExtractionSlots
  food: FoodType | null
  days: number | null
  as_needed: boolean
  flags: FlagType[]
  notes: string
  confidence?: Confidence
}

/** Confirmed drug item sent to POST /plan. */
export interface Drug {
  name: string
  strength: string
  form: FormType
  sig_text: string
  slots: Slots
  food: FoodType
  days: number | null
  as_needed: boolean
  flags: FlagType[]
  notes: string
  confidence?: Confidence
}

export interface Extraction {
  drugs: ExtractedDrug[]
  needs_review: string[]
}

export interface PlanAudio {
  morning: string | null
  noon: string | null
  night: string | null
}

export interface PlanDrug extends Drug {
  marker_colour: MarkerColour
  marker_shape: MarkerShape
  audio: PlanAudio
}

export interface Plan {
  plan_id: string
  language: LanguageCode
  drugs: PlanDrug[]
}

export interface MarkerSpec {
  colour: MarkerColour
  shape: MarkerShape
  hex: string
  label: string
}

/** Fixed 5-marker order mandated by the Chitra Rx contract. */
export const MARKER_SPECS: readonly MarkerSpec[] = [
  { colour: 'blue', shape: 'circle', hex: '#1F6FEB', label: 'Blue circle' },
  { colour: 'orange', shape: 'square', hex: '#E8710A', label: 'Orange square' },
  { colour: 'black', shape: 'triangle', hex: '#111111', label: 'Black triangle' },
  { colour: 'yellow', shape: 'star', hex: '#F5C400', label: 'Yellow star' },
  { colour: 'pink', shape: 'diamond', hex: '#D63384', label: 'Pink diamond' },
] as const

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
  { value: 'any', label: 'No food restriction' },
]

export const DOSE_STEPS: readonly number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
