import { expect, test, type Page } from '@playwright/test'
import { BACKUP_READER_NOTE } from '../src/screens/verifyModel.ts'

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

function extractionWithNotes(notes: string) {
  return {
    extraction_id: '3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10',
    status: 'unverified',
    source: 'pharmacist_upload',
    drugs: [
      {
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
      },
    ],
    needs_review: ['drugs[0].name', 'drugs[0].form', 'drugs[0].slots', 'drugs[0].food', 'drugs[0].days'],
  }
}

async function openVerify(page: Page, notes: string) {
  await page.route('**/api/extract', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(extractionWithNotes(notes)),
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
}

test('Verify tells the pharmacist when the backup reader read the photo', async ({ page }) => {
  await openVerify(page, BACKUP_READER_NOTE)
  await expect(page.getByText('This photo was read by the backup reader.')).toBeVisible()
  await expect(page.getByText(BACKUP_READER_NOTE)).toHaveCount(0)
})

test('Verify shows no backup-reader banner for a normal reading', async ({ page }) => {
  await openVerify(page, '')
  await expect(page.getByText('This photo was read by the backup reader.')).toHaveCount(0)
})
