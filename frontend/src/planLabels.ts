import type { LanguageCode } from './types'

/**
 * Accessible names for the wordless patient plan. They are never painted on screen
 * (the plan stays a zero-text zone) — only assistive technology reads them, in the
 * language the plan was verified for, so the voice matches the patient.
 * Tamil and Hindi strings need a native-speaker review before release.
 */
export interface PlanLabels {
  plan: string
  morning: string
  noon: string
  night: string
  as_needed: string
}

export const PLAN_LABELS: Record<LanguageCode, PlanLabels> = {
  en: {
    plan: 'Medicine plan',
    morning: 'morning dose',
    noon: 'noon dose',
    night: 'night dose',
    as_needed: 'as needed dose',
  },
  ta: {
    plan: 'மருந்து திட்டம்',
    morning: 'காலை மருந்தளவு',
    noon: 'மதிய மருந்தளவு',
    night: 'இரவு மருந்தளவு',
    as_needed: 'தேவைப்படும்போது மருந்தளவு',
  },
  hi: {
    plan: 'दवा योजना',
    morning: 'सुबह की खुराक',
    noon: 'दोपहर की खुराक',
    night: 'रात की खुराक',
    as_needed: 'ज़रूरत पड़ने पर खुराक',
  },
}

/** The plan language is unknown while loading or after a failed load, so these stay English. */
export const PLAN_STATE_LABELS = {
  loading: 'Loading your medicine plan',
  error: 'The medicine plan could not be loaded. Ask a pharmacist for help.',
} as const
