import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createPlan } from '../src/api.ts'
import {
  parseExtractionResponse,
  parsePlanRequest,
  parsePlanResponse,
  parseReadbackResponse,
} from '../src/validation.ts'
import type { ConfirmedDrug, Plan } from '../src/types.ts'
import { asNeededAudio } from './fixtures/as-needed-audio.ts'

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../fixtures')

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8'))
}

test('validates canonical extraction, patient extraction, readback, and plan fixtures', () => {
  const pharmacist = parseExtractionResponse(fixture('prescription.json'), 'pharmacist')
  const patient = parseExtractionResponse(fixture('prescription_patient.json'), 'patient')
  const readback = parseReadbackResponse(fixture('readback.json'), 'ta')
  const plan = parsePlanResponse(fixture('plan.json'))

  assert.equal(pharmacist.drugs[1].slots?.night, 0.5)
  assert.equal(pharmacist.drugs[2].slots, null)
  assert.equal(pharmacist.drugs[2].as_needed, true)
  assert.equal(pharmacist.drugs[3].food, null)
  assert.equal(pharmacist.drugs[3].days, null)
  assert.equal(patient.drugs[2].slots, null)
  assert.equal(readback.source, 'patient_upload')
  assert.equal(plan.status, 'verified')
})

test('validates the canonical plan request and keeps SOS slots wholly null', () => {
  const request = parsePlanRequest(fixture('plan_request.json'))
  const statelessAsNeeded = request.drugs.find((drug) => drug.as_needed)

  assert.ok(statelessAsNeeded)
  assert.equal(statelessAsNeeded.slots, null)
  assert.deepEqual(request.drugs[1].slots, { morning: 0, noon: 0, night: 0.5 })
})

test('only accepts a local as-needed clip on an as-needed medicine', () => {
  const plan = fixture('plan.json') as Plan
  plan.drugs[2].audio = { ...asNeededAudio }
  assert.deepEqual(parsePlanResponse(plan).drugs[2].audio, asNeededAudio)

  plan.drugs[0].audio.as_needed = asNeededAudio.as_needed
  assert.throws(() => parsePlanResponse(plan), /drugs\[0\]\.audio\.as_needed/)
  plan.drugs[0].audio.as_needed = null
  plan.drugs[2].audio.as_needed = 'https://example.test/cetirizine.mp3'
  assert.throws(() => parsePlanResponse(plan), /drugs\[2\]\.audio\.as_needed/)
})

test('rejects QID and STAT flags, unreadable fixed fields, and invalid SOS schedules', () => {
  const request = structuredClone(fixture('plan_request.json')) as {
    drugs: Array<Record<string, unknown>>
  }
  const qid = structuredClone(request)
  qid.drugs[0].flags = ['qid']
  assert.throws(() => parsePlanRequest(qid), /flags/)

  const stat = structuredClone(request)
  stat.drugs[0].flags = ['stat']
  assert.throws(() => parsePlanRequest(stat), /flags/)

  const unreadable = structuredClone(request)
  unreadable.drugs[0].food = null
  assert.throws(() => parsePlanRequest(unreadable), /food/)

  const badSos = structuredClone(request)
  badSos.drugs[2].slots = { morning: 0, noon: 0, night: 0 }
  assert.throws(() => parsePlanRequest(badSos), /slots/)
})

test('createPlan sends extraction_id and only canonical plan request fields', async () => {
  const originalFetch = globalThis.fetch
  let posted: unknown
  globalThis.fetch = async (_input, init) => {
    posted = JSON.parse(String(init?.body))
    return new Response(JSON.stringify(fixture('plan.json')), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const sos: ConfirmedDrug = {
    name: 'Cetirizine',
    strength: '10 mg',
    form: 'tablet',
    sig_text: '1 tab SOS',
    slots: null,
    food: 'any',
    days: null,
    as_needed: true,
    flags: ['sos'],
    notes: '',
  }
  try {
    await createPlan('3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10', 'ta', [sos])
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.deepEqual(posted, {
    extraction_id: '3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10',
    language: 'ta',
    drugs: [sos],
  })
})
