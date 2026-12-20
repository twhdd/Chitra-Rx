import type { ExtractionResult } from '../api'
import type { ExtractedDrug, FlagType, FoodType, FormType, SlotKey } from '../types'

/** Stamped into each drug's notes by the backend when the backup reader (OCR) read the photo. */
export const BACKUP_READER_NOTE = 'Read by the backup reader. Check against the photo.'

export function usedBackupReader(drugs: readonly { notes: string }[]): boolean {
  return drugs.some((drug) => drug.notes.startsWith(BACKUP_READER_NOTE))
}

/** The marker is for the pharmacist's screen only: it must not travel into the plan's notes. */
function withoutBackupReaderNote(notes: string): string {
  return notes.startsWith(BACKUP_READER_NOTE) ? notes.slice(BACKUP_READER_NOTE.length).trim() : notes
}

export type ReviewFieldKey = 'name' | 'strength' | 'form' | 'slots' | 'food' | 'days' | 'row'

export interface VerifyLocationState {
  extraction?: ExtractionResult
  extractionId?: string
  imageBlob?: Blob | null
  manual?: boolean
}

export interface EditableDrugState {
  id: string
  name: string
  strength: string
  strengthRequired: boolean
  form: FormType | ''
  sig_text: string | null
  sourceSigText: string | null
  slots: {
    morning: number | null
    noon: number | null
    night: number | null
  }
  food: FoodType | ''
  days: number | null
  as_needed: boolean
  flags: FlagType[]
  sourceFlags: FlagType[]
  notes: string
  confidence?: ExtractedDrug['confidence']
  flaggedFields: Set<ReviewFieldKey>
  confirmedFields: Set<ReviewFieldKey>
  rowConfirmed: boolean
  qidAcknowledged: boolean
  hasEdits: boolean
}

let nextRowSeq = 1
export function makeRowId(): string {
  nextRowSeq += 1
  return `rx-row-${Date.now().toString(36)}-${nextRowSeq}`
}

export function createEmptyManualRow(): EditableDrugState {
  return {
    id: makeRowId(),
    name: '',
    strength: '',
    strengthRequired: false,
    form: '',
    sig_text: null,
    sourceSigText: null,
    slots: { morning: null, noon: null, night: null },
    food: '',
    days: null,
    as_needed: false,
    flags: [],
    sourceFlags: [],
    notes: '',
    flaggedFields: new Set(),
    confirmedFields: new Set(),
    rowConfirmed: false,
    qidAcknowledged: false,
    hasEdits: false,
  }
}

export function requireDose(value: number | null, medicine: string, slot: SlotKey): number {
  if (value === null) {
    throw new Error(`Resolve the ${slot} dose for "${medicine}" before submitting.`)
  }
  return value
}

export function hasOriginalFlag(row: EditableDrugState, flag: FlagType): boolean {
  if (row.sourceFlags.includes(flag)) return true
  const sig = row.sourceSigText ?? ''
  const token =
    flag === 'qid' ? /\bQID\b/i : flag === 'stat' ? /\bSTAT\b/i : /\b(?:SOS|PRN)\b/i
  return token.test(sig)
}

export function buildInitialRows(extraction: ExtractionResult): {
  rows: EditableDrugState[]
  unrecognizedPaths: string[]
} {
  const recognizedPerRow = new Map<number, Set<ReviewFieldKey>>()
  const unrecognizedPaths: string[] = []

  for (const path of extraction.needs_review) {
    const m = /^drugs\[(\d+)\](?:\.(name|form|slots|food|days))?$/.exec(path)
    if (!m) {
      unrecognizedPaths.push(path)
      continue
    }
    const idx = Number(m[1])
    if (idx < 0 || idx >= extraction.drugs.length) {
      unrecognizedPaths.push(path)
      continue
    }
    const field = (m[2] as ReviewFieldKey | undefined) ?? 'row'
    const set = recognizedPerRow.get(idx) ?? new Set<ReviewFieldKey>()
    set.add(field)
    recognizedPerRow.set(idx, set)
  }

  const rows: EditableDrugState[] = extraction.drugs.map((drug, idx) => {
    const flaggedFields = new Set<ReviewFieldKey>(recognizedPerRow.get(idx) ?? [])
    if (drug.strength !== null) flaggedFields.add('strength')
    // Flag confidence < 0.8 even if omitted from needs_review
    if (drug.confidence) {
      if (typeof drug.confidence.name === 'number' && drug.confidence.name < 0.8) {
        flaggedFields.add('name')
      }
      if (typeof drug.confidence.slots === 'number' && drug.confidence.slots < 0.8) {
        flaggedFields.add('slots')
      }
      if (typeof drug.confidence.food === 'number' && drug.confidence.food < 0.8) {
        flaggedFields.add('food')
      }
      if (typeof drug.confidence.days === 'number' && drug.confidence.days < 0.8) {
        flaggedFields.add('days')
      }
    }

    return {
      id: makeRowId(),
      name: drug.name ?? '',
      strength: drug.strength ?? '',
      strengthRequired: drug.strength !== null,
      form: drug.form ?? '',
      sig_text: drug.sig_text,
      sourceSigText: drug.sig_text,
      slots: drug.slots
        ? { ...drug.slots }
        : { morning: null, noon: null, night: null },
      food: drug.food ?? '',
      days: drug.days,
      as_needed: drug.as_needed,
      flags: [...drug.flags],
      sourceFlags: [...drug.flags],
      notes: withoutBackupReaderNote(drug.notes),
      confidence: drug.confidence,
      flaggedFields,
      confirmedFields: new Set<ReviewFieldKey>(),
      rowConfirmed: false,
      qidAcknowledged: false,
      hasEdits: false,
    }
  })

  return { rows, unrecognizedPaths }
}
