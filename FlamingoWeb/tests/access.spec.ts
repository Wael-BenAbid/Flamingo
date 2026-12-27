import { test, expect, type Page } from '@playwright/test'
import { APP_VERSIONS } from '../src/lib/appVersions'

/** Only the owner accepts people. Runs on the emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

const PASSWORD = 'flamingo123'

async function login(page: Page, email: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', PASSWORD)
  await page.click('button[type="submit"]')
}

test('une personne attend, le propriétaire choisit son rôle, elle entre', async ({ browser }, info) => {
  const email = `nouveau-${info.project.name.replace(/\W/g, '')}-${info.retry}@flamingo.test`.toLowerCase()
  const created = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  })
  expect(created.ok).toBe(true)

  const person = await (await browser.newContext()).newPage()
  await login(person, email)
  await expect(person.getByText('En attente du propriétaire')).toBeVisible({ timeout: 30_000 })
  await person.goto('/payment')
  await expect(person.getByText('En attente du propriétaire')).toBeVisible()

  const owner = await (await browser.newContext()).newPage()
  await login(owner, 'proprietaire@flamingo.test')
  await expect(owner).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await owner.goto('/tracking')
  const request = owner.getByRole('listitem').filter({ hasText: email }).filter({ has: owner.getByRole('button', { name: 'Accepter' }) })
  await expect(request.getByRole('button', { name: 'Accepter' })).toBeDisabled()
  await request.getByRole('combobox').selectOption('serveur')
  await request.getByRole('button', { name: 'Accepter' }).click()
  await expect(request).toHaveCount(0)

  // Without reloading: the page of the person opens by itself.
  await expect(person.getByText('En attente du propriétaire')).toHaveCount(0)
  await expect(person).not.toHaveURL(/\/login/)
})

test('un administrateur ne voit pas les demandes', async ({ page }) => {
  await login(page, 'admin@flamingo.test')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto('/tracking')
  await expect(page.getByRole('button', { name: 'Accepter' })).toHaveCount(0)
  await expect(page).not.toHaveURL(/\/tracking/)
})

test("le propriétaire rend la mise à jour de l'application obligatoire", async ({ page }) => {
  await login(page, 'proprietaire@flamingo.test')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto('/settings?section=application')
  const latest = APP_VERSIONS.android[APP_VERSIONS.android.length - 1].name
  const lock = page.getByRole('switch', { name: "Mise à jour de l'application obligatoire" })
  await expect(lock).not.toBeChecked()
  await expect(page.getByLabel('Application Flamingo sur Android')).toContainText(`Flamingo ${latest} (dernière)`)
  await lock.click()
  await expect(page.getByText(`avant la version ${latest}`)).toBeVisible()
  await page.getByRole('button', { name: 'Bloquer', exact: true }).click()
  await expect(lock).toBeChecked()
  // The website keeps working for the owner, who can undo the setting.
  await page.goto('/workers')
  await expect(page.getByText('Nadia Ben Salah').first()).toBeVisible({ timeout: 20_000 })
  await page.goto('/settings?section=application')
  await expect(lock).toBeChecked()
  await lock.click()
  await expect(lock).not.toBeChecked()
})
