import { test, expect, type Page } from '@playwright/test'

/** Presences and money of the team, from the tap to the journal. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, path = '/workers') {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

/** Today's team, on the home page. */
const team = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Équipe du jour' }) }).getByRole('listitem')

/** "− 1 234,50 DT" → 1234.5 */
const amountOf = (text: string | null) => Number((text ?? '').replace(/[^\d,]/g, '').replace(',', '.'))

test("la présence se note d'un geste et reste", async ({ page }) => {
  await open(page, 'admin@flamingo.test')
  const choices = page.getByRole('radiogroup', { name: 'Présence de Meriem Chaabane' })
  const off = choices.getByRole('radio', { name: 'Repos' })
  await expect(off).toBeEnabled({ timeout: 20_000 })
  const next = (await choices.getByRole('radio', { name: 'Présent' }).isChecked()) ? 'Demi-journée' : 'Présent'
  await choices.getByRole('radio', { name: next }).click()
  await expect(choices.getByRole('radio', { name: next })).toBeChecked()

  // Leaving the page at once loses nothing.
  await page.goto('/')
  await expect(team(page).filter({ hasText: 'Meriem Chaabane' })).toContainText(next, { timeout: 20_000 })
  await page.goto('/workers')
  await expect(choices.getByRole('radio', { name: next })).toBeChecked({ timeout: 20_000 })
  await page.getByRole('radio', { name: 'Mois' }).click()
  await expect(page.getByRole('button', { name: new RegExp(`^Meriem Chaabane, .* : ${next}$`, 'i') }).last()).toBeVisible()
})

test('corriger un jour passé ne change pas la présence du jour', async ({ page }) => {
  test.skip(new Date().getDate() === 1, "Il n'y a pas de jour passé dans le mois")
  await open(page, 'admin@flamingo.test')
  const choices = page.getByRole('radiogroup', { name: 'Présence de Youssef Khelifi' })
  await expect(choices.getByRole('radio', { name: 'Absent' })).toBeChecked({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Jour précédent' }).click()
  await choices.getByRole('radio', { name: 'Demi-journée' }).click()
  await expect(choices.getByRole('radio', { name: 'Demi-journée' })).toBeChecked()
  await page.getByRole('button', { name: "Aujourd'hui" }).click()
  await expect(choices.getByRole('radio', { name: 'Absent' })).toBeChecked()
  await page.goto('/')
  await expect(team(page).filter({ hasText: 'Youssef Khelifi' })).toContainText('Absent', { timeout: 20_000 })
})

test('une avance et un paiement baissent ce qui reste à payer', async ({ page }) => {
  await open(page, 'admin@flamingo.test')
  await page.getByRole('button', { name: /Amira Gharbi/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Amira Gharbi' })
  const left = panel.getByText('Reste à payer').locator('xpath=following-sibling::p')
  await expect(left).toHaveText(/\d/, { timeout: 20_000 })
  const before = amountOf(await left.textContent())
  expect(before).toBeGreaterThan(20)

  await panel.getByRole('button', { name: 'Avance' }).click()
  const advance = page.getByRole('dialog', { name: 'Donner une avance' })
  await advance.getByRole('button', { name: "Enregistrer l'avance" }).click()
  await expect(advance.getByRole('alert')).toHaveText('Entrez un montant plus grand que 0.')
  await advance.getByLabel('Montant').fill('7,5')
  await advance.getByLabel('Raison').fill('Transport')
  await advance.getByRole('button', { name: "Enregistrer l'avance" }).click()
  await expect(advance).toHaveCount(0)
  // The record stays open behind the window.
  await expect(panel).toBeVisible()
  await expect.poll(async () => amountOf(await left.textContent())).toBe(before - 7.5)

  await panel.getByRole('button', { name: 'Payer le salaire' }).click()
  const payment = page.getByRole('dialog', { name: 'Payer le salaire' })
  await payment.getByLabel('Montant').fill('5')
  await payment.getByRole('radio', { name: 'Virement' }).click()
  await payment.getByRole('button', { name: 'Enregistrer le paiement' }).click()
  await expect(payment).toHaveCount(0)
  await expect.poll(async () => amountOf(await left.textContent())).toBe(before - 12.5)

  await page.goto('/audit')
  const entries = page.getByRole('listitem').filter({ hasText: 'Amira Gharbi' })
  await expect(entries.filter({ hasText: '7,50 DT' }).first()).toBeVisible({ timeout: 20_000 })
  await expect(entries.filter({ hasText: /Virement/i }).first()).toBeVisible()
})

test('un responsable lit sa fiche et ne change rien', async ({ page }) => {
  await open(page, 'responsable@flamingo.test')
  await expect(page.getByRole('heading', { name: 'Ma fiche' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: /Nadia Ben Salah/ }).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Karim Jaziri')).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: /^Présence de/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ajouter un travailleur' })).toHaveCount(0)
  await page.getByRole('button', { name: /Nadia Ben Salah/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Nadia Ben Salah' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('button')).toHaveCount(1)
})
