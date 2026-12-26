import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import * as XLSX from 'xlsx'

/** Every page opens without an error. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

const PAGES = ['/', '/reservations', '/arrivals', '/workers', '/stock', '/reports', '/settings', '/menu-tables',
  '/kitchen', '/place-order', '/payment', '/audit', '/tracking']

test('toutes les pages et les exports du bilan', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(`${page.url()} : ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${page.url()} : ${message.text()}`)
  })

  await page.goto('/')
  await page.fill('input[type="email"]', 'proprietaire@flamingo.test')
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })

  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.getByRole('heading').first(), path).toBeVisible({ timeout: 20_000 })
    expect(new URL(page.url()).pathname).toBe(path)
  }

  await page.goto('/reports')
  // The day's data arrives after the page: export again until it is there.
  await expect(async () => {
    const [excel] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel' }).click(),
    ])
    const workbook = XLSX.read(await readFile(await excel.path()))
    expect(workbook.SheetNames).toEqual(expect.arrayContaining(['Résumé', 'Réservations', 'Commandes & Factures']))
    expect(XLSX.utils.sheet_to_json(workbook.Sheets['Réservations']).length).toBeGreaterThan(0)
  }).toPass({ timeout: 20_000 })

  expect(errors).toEqual([])
})
