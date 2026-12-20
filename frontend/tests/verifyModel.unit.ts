import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BACKUP_READER_NOTE,
  buildInitialRows,
  usedBackupReader,
} from '../src/screens/verifyModel.ts'
import type { ExtractedDrug } from '../src/types.ts'

function drug(notes: string): ExtractedDrug {
  return {
    name: 'Dolo 650',
    strength: null,
    form: 'tablet',
    sig_text: '1-0-1 AC x 5d',
    slots: { morning: 1, noon: 0, night: 1 },
    food: 'before',
    days: 5,
    as_needed: false,
    flags: [],
    notes,
    confidence: { name: 0, slots: 0, food: 0, days: 0 },
  }
}

function extractionWith(notes: string) {
  return {
    extraction_id: '3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10',
    status: 'unverified' as const,
    source: 'pharmacist_upload' as const,
    drugs: [drug(notes)],
    needs_review: [],
  }
}

test('the marker text matches the backend exactly', () => {
  assert.equal(BACKUP_READER_NOTE, 'Read by the backup reader. Check against the photo.')
})

test('usedBackupReader is true only when a note starts with the marker', () => {
  assert.equal(usedBackupReader([drug(BACKUP_READER_NOTE)]), true)
  assert.equal(usedBackupReader([drug(''), drug(`${BACKUP_READER_NOTE} Take with water`)]), true)
  assert.equal(usedBackupReader([drug('')]), false)
  assert.equal(usedBackupReader([]), false)
  assert.equal(usedBackupReader([drug(`Note: ${BACKUP_READER_NOTE}`)]), false)
})

test('buildInitialRows removes the marker so it never reaches a plan', () => {
  const only = buildInitialRows(extractionWith(BACKUP_READER_NOTE)).rows[0]
  assert.equal(only.notes, '')
  const withMore = buildInitialRows(extractionWith(`${BACKUP_READER_NOTE} Take with water`)).rows[0]
  assert.equal(withMore.notes, 'Take with water')
  const untouched = buildInitialRows(extractionWith('Take with water')).rows[0]
  assert.equal(untouched.notes, 'Take with water')
})
