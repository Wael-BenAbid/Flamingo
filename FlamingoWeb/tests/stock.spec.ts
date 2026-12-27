import { test, expect as baseExpect, type Page } from '@playwright/test'

// The local database slows down when two browsers write at once.
const expect = baseExpect.configure({ timeout: 15_000 })

/** A product from its purchase to its sale. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto('/stock')
}

test('un produit : ajout, modification, vente, réapprovisionnement, suppression', async ({ page }, info) => {
  const name = `Jus ${info.project.name} ${info.retry}`
  await open(page, 'admin@flamingo.test')
  const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })
  const left = card.getByRole('status')

  await page.getByRole('button', { name: 'Ajouter un produit' }).click()
  const add = page.getByRole('dialog', { name: 'Nouveau produit' })
  await add.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(add.getByRole('alert')).toHaveText('Donnez un nom au produit.')
  await add.getByLabel('Nom').fill('eau minerale 1l')
  await expect(add.getByRole('alert')).toHaveText('Ce produit existe déjà.', { timeout: 20_000 })
  await add.getByLabel('Nom').fill(name)
  await add.getByRole('button', { name: 'Ajouter 6 à la quantité' }).click()
  await add.getByLabel("Seuil d'alerte").fill('3')
  await add.getByLabel("Prix d'achat").fill('1,2')
  await add.getByLabel('Prix de vente').fill('4,5')
  await expect(add.getByText('Gain par pièce : 3,30 DT')).toBeVisible()
  await add.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(add).toHaveCount(0)
  await expect(left).toHaveText('6')
  await expect(card).toContainText('En stock')

  await card.getByRole('button', { name: 'Vendre' }).click()
  const sale = page.getByRole('dialog', { name: `Vendre : ${name}` })
  await sale.getByRole('textbox', { name: 'pièces' }).fill('4')
  await sale.getByRole('button', { name: 'Vendre pour 18 DT' }).click()
  await expect(sale).toHaveCount(0)
  await expect(left).toHaveText('2')
  await expect(card).toContainText('Stock bas')

  // Bought again: it stays under the finger until the view changes.
  await page.getByRole('navigation', { name: 'Catégories du stock' }).getByRole('button', { name: /À racheter/ }).click()
  const more = card.getByRole('button', { name: `Plus de ${name}` })
  await more.click()
  await expect(left).toHaveText('3')
  await more.click()
  await expect(left).toHaveText('4')
  await expect(card).toContainText('En stock')

  await card.getByRole('button', { name: `Modifier ${name}` }).click()
  const edit = page.getByRole('dialog', { name: 'Modifier le produit' })
  await edit.getByRole('button', { name: 'Ajouter 24 à la quantité' }).click()
  await edit.getByLabel('Prix de vente').fill('')
  await edit.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(edit).toHaveCount(0)
  await expect(left).toHaveText('28')
  await expect(card.getByRole('button', { name: 'Vendre' })).toHaveCount(0)

  // It is still there after a reload, and the sale is in the journal.
  await page.reload()
  await expect(left).toHaveText('28', { timeout: 20_000 })
  await card.getByRole('button', { name: `Supprimer ${name}` }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(card).toHaveCount(0)
  await page.goto('/audit')
  await expect(page.getByRole('listitem').filter({ hasText: name }).filter({ hasText: '18 DT' }).first()).toBeVisible({ timeout: 20_000 })
})

test('un responsable gère le stock sans supprimer', async ({ page }) => {
  await open(page, 'responsable@flamingo.test')
  await expect(page.getByRole('button', { name: 'Modifier Produit vaisselle' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: /^Supprimer/ })).toHaveCount(0)
})
