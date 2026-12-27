import { test, expect, type Page } from '@playwright/test'

/** The menu is edited on one page and ordered on another. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, path: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

test('un administrateur crée une catégorie et un article, change son prix, le retire et supprime tout', async ({ page }) => {
  const category = `Glaces ${Date.now()}`
  await open(page, 'admin@flamingo.test', '/menu-tables')
  const categories = page.getByRole('navigation', { name: 'Catégories du menu' })
  const dialog = page.getByRole('dialog')

  // A name already used is refused, even without its accents.
  await page.getByRole('button', { name: 'Nouvelle catégorie' }).click()
  await dialog.getByLabel('Nom').fill('entrees')
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Cette catégorie existe déjà.')
  await dialog.getByLabel('Nom').fill(category)
  await dialog.getByRole('radio', { name: 'Bar' }).click()
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog).toHaveCount(0)
  await categories.getByRole('button', { name: category }).click()

  await page.getByRole('button', { name: 'Article', exact: true }).click()
  await dialog.getByLabel('Nom').fill('Glace pistache')
  await expect(dialog.getByLabel('Catégorie')).toContainText(category)
  await dialog.getByLabel('Prix').fill('-2')
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Entrez un prix.')
  await dialog.getByLabel('Prix').fill('9,5')
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog).toHaveCount(0)
  const card = page.getByRole('listitem').filter({ hasText: 'Glace pistache' })
  await expect(card).toContainText('9,5 DT')

  await card.getByRole('button', { name: 'Modifier Glace pistache' }).click()
  await dialog.getByLabel('Prix').fill('11')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(card).toContainText('11 DT')
  await card.getByRole('switch').click()
  await expect(card).toContainText('Indisponible')
  await page.reload()
  await categories.getByRole('button', { name: category }).click()
  await expect(card).toContainText('Indisponible')

  // A category that still has items stays.
  const remove = page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' })
  await page.getByRole('button', { name: `Supprimer la catégorie ${category}` }).click()
  await expect(page.getByText('Catégorie non vide')).toBeVisible()
  await card.getByRole('button', { name: 'Supprimer Glace pistache' }).click()
  await remove.click()
  await expect(card).toHaveCount(0)
  await page.getByRole('button', { name: `Supprimer la catégorie ${category}` }).click()
  await remove.click()
  await expect(categories.getByRole('button', { name: category })).toHaveCount(0)
})

test('un responsable change la carte, mais ne supprime rien et lit les tables', async ({ page }) => {
  await open(page, 'responsable@flamingo.test', '/menu-tables')
  await expect(page.getByRole('button', { name: 'Modifier Citronnade' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: /^Supprimer/ })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Tables' }).click()
  await expect(page.getByText('Seul un administrateur peut changer ces prix.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Plan de salle' })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Desserts' }).click()
  await expect(page.getByText('Seul un administrateur peut changer ce calcul.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0)
})

test('le calcul des desserts se règle et se garde', async ({ page }) => {
  await open(page, 'admin@flamingo.test', '/menu-tables?vue=desserts')
  const save = page.getByRole('button', { name: 'Enregistrer' })
  const people = page.getByRole('group', { name: 'personnes' })
  await expect(save).toBeDisabled({ timeout: 20_000 })
  const before = Number(await people.getByRole('status').textContent())
  await people.getByRole('button', { name: 'Plus de personnes' }).click()
  await save.click()
  await expect(page.getByText('Desserts enregistrés')).toBeVisible()
  await page.reload()
  await expect(people.getByRole('status')).toHaveText(String(before + 1), { timeout: 20_000 })
  await people.getByRole('button', { name: 'Moins de personnes' }).click()
  await save.click()
  await expect(save).toBeDisabled()
})
