import { test, expect as baseExpect, type Page } from '@playwright/test'

const expect = baseExpect.configure({ timeout: 15_000 })

/** From the ingredient to the payment of the account. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, path: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

test('ingrédient, achat du matin, comptage, puis paiement', async ({ page, browser }, info) => {
  test.setTimeout(120_000)
  const name = `Tomate ${info.project.name} ${info.retry}`
  await open(page, 'responsable@flamingo.test', '/stock?vue=ingredients')
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })

  await page.getByRole('button', { name: 'Ajouter un ingrédient' }).click()
  const add = page.getByRole('dialog', { name: 'Nouvel ingrédient' })
  await add.getByLabel('Nom').fill(name)
  await add.getByLabel('Catégorie').selectOption('hout')
  await add.getByLabel('Prix habituel').fill('2,5')
  await add.getByLabel('Quantité', { exact: true }).fill('0,5')
  await expect(add.getByText('40 clients arrivés = 5 kg en moins.')).toBeVisible()
  await add.getByLabel('Quantité déjà en stock').fill('100')
  await add.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(add).toHaveCount(0)
  // Clients already arrived today have eaten some.
  await expect(row.getByText(/[1-9]\d* clients depuis le comptage/)).toBeVisible()
  const left = async () => Number((await row.getByRole('status').innerText()).replace(/[^\d,]/g, '').replace(',', '.'))
  const before = await left()
  expect(before).toBeLessThan(100)

  await page.getByRole('radio', { name: 'Achats' }).click()
  await page.getByRole('button', { name: 'Achats du matin' }).click()
  const buy = page.getByRole('dialog', { name: 'Achats du matin' })
  await buy.getByLabel(`${name}, en kg`).fill('2,5')
  const shop = buy.getByRole('region', { name: 'Hout' })
  await expect(shop.getByText('Prévu')).toContainText('6,25 DT')
  await buy.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(buy.getByRole('alert')).toHaveText('Entrez le total payé : Hout.')
  await shop.getByLabel('Total payé, Hout').fill('7')
  await expect(shop.getByText('0,75 DT de plus')).toBeVisible()
  await buy.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(buy).toHaveCount(0)
  const purchase = page.getByRole('list', { name: 'Achats' }).locator('> li').filter({ hasText: `${name} 2,5 kg` })
  await expect(purchase).toContainText('+0,75 DT')
  // The manager notes; only the administrator pays.
  await expect(page.getByRole('button', { name: /^Payer/ })).toHaveCount(0)

  await page.getByRole('radio', { name: 'Ingrédients' }).click()
  await expect.poll(left).toBe(before + 2.5)

  const context = await browser.newContext({ baseURL: info.project.use.baseURL })
  const admin = await context.newPage()
  await open(admin, 'admin@flamingo.test', '/stock?vue=achats')
  await admin.getByRole('button', { name: /^Payer/ }).click()
  await admin.getByRole('alertdialog').getByRole('button', { name: /^Oui/ }).click()
  const paid = admin.getByRole('list', { name: 'Achats' }).locator('> li').filter({ hasText: `${name} 2,5 kg` })
  await expect(paid.getByText('Payé')).toBeVisible()
  await expect(paid.getByRole('button')).toHaveCount(0)
  await expect(admin.getByRole('list', { name: 'Paiements' }).getByRole('listitem').first()).toBeVisible()
  // The report of the day shows it with the fish.
  await admin.goto('/reports')
  await expect(admin.getByRole('region', { name: 'Achats Hout' }).getByRole('listitem').filter({ hasText: name })).toContainText('2,5 kg')
  await context.close()

  await row.getByRole('button', { name: `Compter ${name}` }).click()
  const count = page.getByRole('dialog', { name: `Compter : ${name}` })
  await count.getByLabel('Quantité réelle').fill('80')
  await count.getByRole('button', { name: 'Enregistrer' }).click()
  await expect.poll(left).toBeLessThan(80)
})
