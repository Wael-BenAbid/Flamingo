import { test, expect, type Page } from '@playwright/test'

/**
 * Tests E2E du flux de paiement.
 *
 * ⚠ Ces tests écrivent de vrais documents dans Firestore (sales, table_orders).
 * Ils ne tournent que si un compte de test est fourni via l'environnement :
 *   E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
 * À lancer contre un projet Firebase de test / émulateur, jamais la production.
 */
const E2E_EMAIL = process.env.E2E_EMAIL
const E2E_PASSWORD = process.env.E2E_PASSWORD

test.skip(!E2E_EMAIL || !E2E_PASSWORD, 'E2E_EMAIL / E2E_PASSWORD non définis')

async function login(page: Page) {
  await page.goto('/')
  await page.fill('input[type="email"]', E2E_EMAIL!)
  await page.fill('input[type="password"]', E2E_PASSWORD!)
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/)
}

test.describe('Payment Flow', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await page.goto('/payment')
    await expect(page.getByRole('heading', { name: 'Paiement' })).toBeVisible()
  })

  test('walk-in : saisie client, consommation et paiement', async ({ page }) => {
    await page.getByRole('button', { name: 'Sans réservation' }).click()

    // Étape 1 — informations client
    await page.fill('input[placeholder="Nom (optionnel)"]', 'Client E2E')
    await page.getByRole('radio', { name: '10%' }).click()
    await page.fill('textarea[placeholder^="Note interne"]', 'Test E2E paiement')
    await page.getByRole('button', { name: 'Consommation' }).click()

    // Étape 2 — total visible puis paiement
    await expect(page.getByText('Total net')).toBeVisible()
    await page.getByRole('button', { name: 'Payer' }).click()
    await expect(page.getByRole('button', { name: 'Enregistré' })).toBeVisible({ timeout: 15000 })
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).first().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('annulation d\'un paiement (admin / responsable)', async ({ page }) => {
    // Ouvre la première table déjà payée (tuile marquée d'une coche)
    const paidTile = page.locator('button.cursor-default').first()
    // Les tuiles arrivent avec les données Firestore : on les attend avant de décider.
    await paidTile.waitFor({ timeout: 10000 }).catch(() => {})
    test.skip((await paidTile.count()) === 0, 'Aucune table payée aujourd\'hui')
    await paidTile.click()

    await page.getByRole('button', { name: /Annuler le paiement/ }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Oui, annuler' }).click()

    await expect(page.getByRole('button', { name: 'Payer' })).toBeEnabled({ timeout: 15000 })
  })
})
