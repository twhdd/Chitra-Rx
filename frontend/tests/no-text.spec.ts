import { expect, test, type Page } from '@playwright/test'

// Minimal valid 1x1 PNG buffer for upload tests
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

async function assertZeroTextInPatientPlan(page: Page) {
  const root = page.getByTestId('patient-plan')
  await expect(root).toBeVisible()

  const text = await root.innerText()
  expect(text.trim()).toBe('')

  expect(await root.locator('svg text').count()).toBe(0)
  expect(await root.locator('svg title').count()).toBe(0)
  expect(await root.locator('[title]').count()).toBe(0)
  expect(await root.locator('img').count()).toBe(0)

  const buttonTexts = await root.locator('button').allInnerTexts()
  for (const t of buttonTexts) {
    expect(t.trim()).toBe('')
  }

  const pseudoContents = await root.evaluate((el) => {
    const violations: string[] = []
    const nodes = [el, ...Array.from(el.querySelectorAll('*'))]
    for (const node of nodes) {
      for (const pseudo of ['::before', '::after'] as const) {
        const content = getComputedStyle(node, pseudo).content
        if (content && content !== 'none' && content !== 'normal' && content !== '""') {
          violations.push(`${node.tagName}${pseudo}: ${content}`)
        }
      }
    }
    return violations
  })
  expect(pseudoContents).toEqual([])
}

test.describe('Chitra Rx Safety & E2E Flow', () => {
  test('patient plan has zero text across loaded, loading, and error states at 360px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })

    // 1. Loaded state (demo fixture)
    await page.goto('/plan/demo')
    await page.waitForSelector('.patient-card')
    await assertZeroTextInPatientPlan(page)

    // Verify >= 48px patient touch targets & zero horizontal overflow
    const box = await page.locator('.patient-slot-btn').first().boundingBox()
    expect(box).not.toBeNull()
    expect(box!.height).toBeGreaterThanOrEqual(48)
    expect(box!.width).toBeGreaterThanOrEqual(48)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflow).toBe(false)

    // 2. Loading state (deferred GET)
    await page.route('**/api/plan/deferred-test', async (route) => {
      await new Promise((r) => setTimeout(r, 400))
      await route.fulfill({ status: 404, body: JSON.stringify({ detail: 'Not found' }) })
    })
    await page.goto('/plan/deferred-test')
    await page.waitForSelector('.patient-spin')
    await assertZeroTextInPatientPlan(page)

    // 3. Error state (after 404 completes)
    await page.waitForSelector('[data-testid="patient-plan"] polygon')
    await assertZeroTextInPatientPlan(page)
  })

  test('patient plan rejects malformed backend JSON with wordless error', async ({ page }) => {
    await page.route('**/api/plan/bad-json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          plan_id: 'bad-json',
          language: 'ta',
          drugs: [
            {
              name: 'Bad Drug',
              strength: '10 mg',
              form: 'tablet',
              sig_text: 'QID',
              slots: { morning: 1, noon: 1, night: 1 },
              food: 'any',
              days: 5,
              as_needed: false,
              flags: ['qid'], // Invalid in patient plan!
              notes: '',
              marker_colour: 'blue',
              marker_shape: 'circle',
              audio: { morning: null, noon: null, night: null },
            },
          ],
        }),
      })
    })

    await page.goto('/plan/bad-json')
    await page.waitForSelector('[data-testid="patient-plan"] polygon')
    await assertZeroTextInPatientPlan(page)
    expect(await page.locator('.patient-card').count()).toBe(0)
  })

  test('extraction failure does not substitute synthetic fixtures and preserves photo for manual entry', async ({
    page,
  }) => {
    await page.route('**/api/extract', async (route) => {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Vision model timed out.' }),
      })
    })

    await page.goto('/')
    await page.locator('#prescription-file-input').setInputFiles({
      name: 'rx.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    })

    await page.getByRole('button', { name: 'Read prescription' }).click()
    await expect(page.getByText(/Vision model timed out/i)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()

    // Enter manually with photo preserved
    await page.getByRole('alert').getByRole('button', { name: /Enter manually with this photo/i }).click()
    await expect(page).toHaveURL(/\/verify/)
    await expect(page.locator('.verify-photo')).toBeVisible()
    await expect(page.getByText(/No medicines added yet/i)).toBeVisible()

    // Add manual row -> starts empty without guessed schedule
    await page.getByRole('button', { name: /\+ Add first medicine/i }).click()
    await expect(page.getByRole('button', { name: /Generate & review marker key/i })).toBeDisabled()
  })

  test('full mocked e2e workflow: capture -> verify (editing invalidates confirm, QID blocked) -> marker key (sticker ack) -> patient plan audio', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })

    await page.route('**/api/extract', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          drugs: [
            {
              name: 'Metformin',
              strength: '500 mg',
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
            {
              name: 'Amoxicillin',
              strength: '500 mg',
              form: 'capsule',
              sig_text: 'QID x 5d',
              slots: { morning: null, noon: null, night: null },
              food: 'any',
              days: 5,
              as_needed: false,
              flags: ['qid'],
              notes: '',
              confidence: { name: 0.9, slots: 0.5, food: 0.9, days: 0.9 },
            },
          ],
          needs_review: ['drugs[0].slots', 'drugs[1].slots'],
        }),
      })
    })

    let createdPlanPayload: unknown = null
    await page.route('**/api/plan', async (route) => {
      if (route.request().method() === 'POST') {
        createdPlanPayload = route.request().postDataJSON()
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            plan_id: 'live-e2e-1',
            language: 'ta',
            drugs: [
              {
                name: 'Metformin',
                strength: '500 mg',
                form: 'tablet',
                sig_text: '1-0-1 AC x 30d',
                slots: { morning: 1, noon: 0, night: 1 },
                food: 'before',
                days: 30,
                as_needed: false,
                flags: [],
                notes: '',
                marker_colour: 'blue',
                marker_shape: 'circle',
                audio: {
                  morning: '/audio/met-morning.mp3',
                  noon: null,
                  night: null,
                },
              },
            ],
          }),
        })
        return
      }
      await route.continue()
    })

    let audioRequested = false
    await page.route('**/api/audio/met-morning.mp3', async (route) => {
      audioRequested = true
      await route.fulfill({ status: 404, body: 'missing' })
    })

    // 1. Capture
    await page.goto('/')
    await page.locator('#prescription-file-input').setInputFiles({
      name: 'rx.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    })
    await page.getByRole('button', { name: 'Read prescription' }).click()
    await expect(page).toHaveURL(/\/verify/)

    // 2. Verify: QID row blocks removal until acknowledged
    const removeQidBtn = page.getByRole('button', { name: 'Remove from plan' })
    await expect(removeQidBtn).toBeDisabled()
    await page.getByLabel(/acknowledge this medicine will be explained in person/i).check()
    await expect(removeQidBtn).toBeEnabled()
    await removeQidBtn.click()

    // Confirm schedule & medicine row, then edit days -> confirm must invalidate!
    await page.getByLabel('Confirm schedule').check()
    await page.getByLabel(/Confirm medicine #1 against prescription/i).check()
    const generateKeyBtn = page.getByRole('button', { name: /Generate & review marker key/i })
    await expect(generateKeyBtn).toBeEnabled()

    await page.getByLabel(/^Days/i).fill('28')
    await expect(generateKeyBtn).toBeDisabled()

    await page.getByLabel(/Confirm medicine #1 against prescription/i).check()
    await expect(generateKeyBtn).toBeEnabled()
    await generateKeyBtn.click()

    expect(createdPlanPayload).not.toBeNull()

    // 3. Marker Key: mandatory sticker-applied ack
    await expect(page).toHaveURL(/\/key\/live-e2e-1/)
    const openPlanBtn = page.getByRole('button', { name: /Open wordless patient plan/i })
    await expect(openPlanBtn).toBeDisabled()
    await page.getByLabel('Sticker applied').check()
    await expect(openPlanBtn).toBeEnabled()
    await openPlanBtn.click()

    // 4. Wordless Patient Plan: zero text + audio request on tap
    await expect(page).toHaveURL(/\/plan\/live-e2e-1/)
    await page.waitForSelector('.patient-card')
    await assertZeroTextInPatientPlan(page)

    await page.getByRole('button', { name: 'Play morning dose audio' }).click()
    await expect.poll(() => audioRequested).toBe(true)
  })
})
