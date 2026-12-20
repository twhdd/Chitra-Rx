import { expect, test, type Page } from '@playwright/test'
import { asNeededAudio } from './fixtures/as-needed-audio.ts'
import { PLAN_LABELS } from '../src/planLabels.ts'

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

const extraction = {
  extraction_id: '3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10',
  status: 'unverified',
  source: 'pharmacist_upload',
  drugs: [
    {
      name: 'Cefalexin',
      strength: '250 mg',
      form: 'capsule',
      sig_text: 'QID x 5d',
      slots: null,
      food: 'any',
      days: 5,
      as_needed: false,
      flags: ['qid'],
      notes: '',
      confidence: { name: 0.9, slots: 0.5, food: 0.9, days: 0.9 },
    },
    {
      name: 'Dexamethasone',
      strength: '4 mg',
      form: 'tablet',
      sig_text: 'STAT',
      slots: null,
      food: 'any',
      days: null,
      as_needed: false,
      flags: [],
      notes: '',
      confidence: { name: 0.9, slots: 0.4, food: 0.9, days: 0.4 },
    },
    {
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
      confidence: { name: 0.96, slots: 0.92, food: 0.95, days: 0.9 },
    },
    {
      name: 'Metformin',
      strength: null,
      form: 'tablet',
      sig_text: '1-0-1 AC x 30d',
      slots: { morning: 1, noon: 0, night: 1 },
      food: 'before',
      days: 30,
      as_needed: false,
      flags: [],
      notes: '',
      confidence: { name: 0.96, slots: 0.92, food: 0.95, days: 0.9 },
    },
  ],
  needs_review: [
    'drugs[0].slots',
    'drugs[1].slots',
    'drugs[1].days',
  ],
}

const verifiedPlan = {
  plan_id: 'plan-e2e-001',
  status: 'verified',
  source: 'pharmacist_review',
  language: 'ta',
  drugs: [
    {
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
      marker_colour: 'blue',
      marker_shape: 'circle',
      audio: asNeededAudio,
    },
    {
      name: 'Metformin',
      strength: null,
      form: 'tablet',
      sig_text: '1-0-1 AC x 30d',
      slots: { morning: 1, noon: 0, night: 1 },
      food: 'before',
      days: 30,
      as_needed: false,
      flags: [],
      notes: '',
      marker_colour: 'orange',
      marker_shape: 'square',
      audio: {
        morning: '/audio/metformin-am.mp3',
        noon: null,
        night: '/audio/metformin-pm.mp3',
      },
    },
  ],
}

async function assertZeroTextInPatientPlan(page: Page) {
  const root = page.getByTestId('patient-plan')
  await expect(root).toBeVisible()
  await expect(root).toHaveText('')
  expect(await root.locator('svg text, svg title, [title], img').count()).toBe(0)
}

test('direct patient-plan navigation and refresh load only verified pharmacist plans', async ({
  page,
}) => {
  await page.route('**/api/plan/plan-e2e-001', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(verifiedPlan),
    })
  })

  await page.goto('/plan/plan-e2e-001')
  await expect(page.getByTestId('patient-plan').locator('article')).toHaveCount(2)
  await assertZeroTextInPatientPlan(page)

  const clipUrl = `**/api${asNeededAudio.as_needed}`
  await page.route(clipUrl, (route) => route.fulfill({ status: 404, body: '' }))
  const button = page.getByRole('button', { name: PLAN_LABELS.ta.as_needed })
  await Promise.all([page.waitForResponse(clipUrl), button.click()])
  await expect(button).toHaveCSS('outline-width', '4px')
  await assertZeroTextInPatientPlan(page)
  await expect(button).not.toHaveCSS('outline-width', '4px')

  await page.reload()
  await expect(page.getByTestId('patient-plan').locator('article')).toHaveCount(2)
  await assertZeroTextInPatientPlan(page)
})

test('unverified or patient-upload plan responses render no medicine cards', async ({ page }) => {
  await page.route('**/api/plan/unsafe-plan', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...verifiedPlan, plan_id: 'unsafe-plan', status: 'unverified', source: 'patient_upload' }),
    })
  })

  await page.goto('/plan/unsafe-plan')
  const root = page.getByTestId('patient-plan')
  await expect(root.locator('svg path').first()).toBeVisible()
  await expect(root.locator('article')).toHaveCount(0)
  await assertZeroTextInPatientPlan(page)
})

test('Patient Mode performs readback only and never requests a medication plan', async ({ page }) => {
  let readbackRequest: Record<string, unknown> | null = null
  let planRequested = false
  await page.route('**/api/extract', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...extraction, source: 'patient_upload' }),
    })
  })
  await page.route('**/api/readback', async (route) => {
    readbackRequest = route.request().postDataJSON() as Record<string, unknown>
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'unverified',
        source: 'patient_upload',
        language: 'ta',
        audio: '/audio/ta-readback.mp3',
      }),
    })
  })
  await page.route('**/api/plan', async (route) => {
    planRequested = true
    await route.fulfill({ status: 500, body: JSON.stringify({ detail: 'Unexpected plan request' }) })
  })

  await page.goto('/patient')
  await page.getByRole('button', { name: /Tamil/ }).click()
  await page.locator('#prescription-file-input').setInputFiles({
    name: 'rx.png',
    mimeType: 'image/png',
    buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
  })
  await page.getByRole('button', { name: 'Read prescription' }).click()
  await expect(page.getByRole('button', { name: 'Play readback and warning' })).toBeVisible()
  await expect(page.getByText(/does not create a medication plan/i)).toBeVisible()

  expect(readbackRequest).toEqual({
    extraction_id: extraction.extraction_id,
    language: 'ta',
  })
  expect(planRequested).toBe(false)
})

test('pharmacist workflow blocks QID/STAT and sends SOS slots as null with extraction_id', async ({
  page,
}) => {
  let createdPlanPayload: Record<string, unknown> | null = null
  await page.route('**/api/extract', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(extraction),
    })
  })
  await page.route('**/api/plan', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue()
      return
    }
    createdPlanPayload = route.request().postDataJSON() as Record<string, unknown>
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(verifiedPlan),
    })
  })
  await page.route('**/api/plan/plan-e2e-001', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(verifiedPlan),
    })
  })

  await page.goto('/pharmacist')
  await page.locator('#prescription-file-input').setInputFiles({
    name: 'rx.png',
    mimeType: 'image/png',
    buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
  })
  await page.getByRole('button', { name: 'Read prescription' }).click()
  await expect(page).toHaveURL(/\/verify/)

  const unsupportedRows = page.getByRole('button', { name: 'Remove from plan' })
  await expect(unsupportedRows).toHaveCount(2)
  await expect(unsupportedRows.nth(0)).toBeDisabled()
  await page.getByLabel(/acknowledge this medicine will be explained in person/i).nth(0).check()
  await unsupportedRows.nth(0).click()

  const remainingUnsupported = page.getByRole('button', { name: 'Remove from plan' })
  await expect(remainingUnsupported).toHaveCount(1)
  await page.getByLabel(/acknowledge this medicine will be explained in person/i).check()
  await remainingUnsupported.click()

  await page.getByLabel('Confirm strength').check()
  await page.getByLabel(/Confirm medicine #1 against prescription/i).check()
  await page.getByLabel(/Confirm medicine #2 against prescription/i).check()
  const submit = page.getByRole('button', { name: /Generate & review marker key/i })
  await expect(submit).toBeEnabled()
  await submit.click()

  await expect(page).toHaveURL(/\/key\/plan-e2e-001/)
  expect(createdPlanPayload).not.toBeNull()
  expect(createdPlanPayload?.extraction_id).toBe(extraction.extraction_id)
  const postedDrugs = createdPlanPayload?.drugs as Array<Record<string, unknown>>
  expect(postedDrugs).toHaveLength(2)
  expect(postedDrugs[0].slots).toBeNull()
  expect(postedDrugs[0].flags).toEqual(['sos'])
  expect(postedDrugs.every((drug) => !['qid', 'stat'].includes(String((drug.flags as string[])[0])))).toBe(true)

  await page.getByLabel('Sticker applied to packet').nth(0).check()
  await page.getByLabel('Sticker applied to packet').nth(1).check()
  await page.getByRole('button', { name: /Open wordless patient plan/i }).click()
  await expect(page).toHaveURL(/\/plan\/plan-e2e-001/)
  await expect(page.getByTestId('patient-plan').locator('article')).toHaveCount(2)
  await assertZeroTextInPatientPlan(page)
})
