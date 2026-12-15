import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { parseVerifiedPlan } from '../src/validation.ts'
import type { Plan } from '../src/types.ts'
import { asNeededAudio } from './fixtures/as-needed-audio.ts'

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../fixtures')

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8'))
}

test('accepts the canonical verified plan fixture and preserves fractional bedtime dose', () => {
  const parsed = parseVerifiedPlan(fixture('plan.json'))

  assert.equal(parsed.status, 'verified')
  assert.equal(parsed.source, 'pharmacist_review')
  assert.equal(parsed.drugs[1].slots?.morning, 0)
  assert.equal(parsed.drugs[1].slots?.night, 0.5)
  assert.equal(parsed.drugs[2].as_needed, true)
  assert.equal(parsed.drugs[2].slots, null)
})

test('fails closed for missing, unverified, or non-pharmacist plan provenance', () => {
  const plan = fixture('plan.json') as Record<string, unknown>

  assert.throws(() => parseVerifiedPlan({ ...plan, status: 'unverified' }), /plan.status/)
  const missingStatus = { ...plan }
  delete missingStatus.status
  assert.throws(() => parseVerifiedPlan(missingStatus), /plan.status/)
  assert.throws(() => parseVerifiedPlan({ ...plan, source: 'patient_upload' }), /plan.source/)
  const missingSource = { ...plan }
  delete missingSource.source
  assert.throws(() => parseVerifiedPlan(missingSource), /plan.source/)
})

test('preserves absent and null as-needed audio on both medication schedules', () => {
  const plan = fixture('plan.json') as Plan
  for (const drug of plan.drugs) delete drug.audio.as_needed
  for (const drug of parseVerifiedPlan(plan).drugs) {
    assert.equal(Object.hasOwn(drug.audio, 'as_needed'), false)
  }
  for (const drug of plan.drugs) drug.audio.as_needed = null
  for (const drug of parseVerifiedPlan(plan).drugs) assert.equal(drug.audio.as_needed, null)
})

test('a verified SOS medicine can have an as-needed clip only', () => {
  const plan = fixture('plan.json') as Plan
  plan.drugs[2].audio = { ...asNeededAudio }
  assert.deepEqual(parseVerifiedPlan(plan).drugs[2].audio, asNeededAudio)
  plan.drugs[2].audio.night = '/audio/night.mp3'
  assert.throws(() => parseVerifiedPlan(plan), /drugs\[2\]\.audio\.night/)
})

test('rejects SOS zero slots and invalid fixed-schedule dose sets', () => {
  const plan = structuredClone(fixture('plan.json')) as {
    drugs: Array<Record<string, unknown>>
  }
  plan.drugs[2].slots = { morning: 0, noon: 0, night: 0 }
  assert.throws(() => parseVerifiedPlan(plan), /drugs\[2\]\.slots/)

  const fixedPlan = structuredClone(fixture('plan.json')) as {
    drugs: Array<Record<string, unknown>>
  }
  fixedPlan.drugs[0].slots = { morning: 0, noon: 0, night: 0 }
  assert.throws(() => parseVerifiedPlan(fixedPlan), /drugs\[0\]\.slots/)
})

test('rejects invalid status/source, food, dose, audio, and plan identifiers', () => {
  const plan = structuredClone(fixture('plan.json')) as {
    plan_id: string
    drugs: Array<Record<string, unknown>>
  }
  const badFood = structuredClone(plan)
  badFood.drugs[0].food = 'before_food'
  assert.throws(() => parseVerifiedPlan(badFood), /drugs\[0\]\.food/)

  const badDose = structuredClone(plan)
  badDose.drugs[0].slots = { morning: 0.25, noon: 0, night: 1 }
  assert.throws(() => parseVerifiedPlan(badDose), /drugs\[0\]\.slots\.morning/)

  const badAudio = structuredClone(plan)
  const audio = badAudio.drugs[0].audio as Record<string, unknown>
  audio.morning = 'https://example.test/morning.mp3'
  assert.throws(() => parseVerifiedPlan(badAudio), /drugs\[0\]\.audio\.morning/)
  assert.throws(() => parseVerifiedPlan(plan, 'another-plan'), /plan.plan_id/)
})
