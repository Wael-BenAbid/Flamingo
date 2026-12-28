import { test, expect as baseExpect, type Page } from '@playwright/test'

const expect = baseExpect.configure({ timeout: 15_000 })

/** The stock goes down with the orders. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

const DOCS = 'http://127.0.0.1:8181/v1/projects/demo-flamingo/databases/(default)/documents'
const headers = { authorization: 'Bearer owner', 'content-type': 'application/json' }
const text = (stringValue: string) => ({ stringValue })

/** What every app writes when a waiter sends an order. */
async function order(id: string, at: Date, items: [string, number][], status = 'pending') {
  const fields = {
    table_number: text('Table 9'), server_id: text('s'), server_name: text('Karim'), status: text(status),
    total_price: { integerValue: '1' }, created_at: { timestampValue: at.toISOString() }, updated_at: { timestampValue: at.toISOString() },
    items: { arrayValue: { values: items.map(([item, quantity]) => ({ mapValue: { fields: {
      item_id: text(item), name: text(item), notes: text(''), quantity: { integerValue: String(quantity) }, unit_price: { integerValue: '1' },
    } } })) } },
  }
  const answer = await fetch(`${DOCS}/table_orders/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) })
  if (!answer.ok) throw new Error(await answer.text())
}

const card = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })

test('le stock relié au menu suit les commandes', async ({ page }, info) => {
  test.setTimeout(90_000)
  const id = (n: string) => `lien-${info.project.name.replace(/\W/g, '')}-${info.retry}-${n}`
  await fetch(`${DOCS}/stock_links/menu`, { method: 'DELETE', headers })
  await page.goto('/')
  await page.fill('input[type="email"]', 'responsable@flamingo.test')
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto('/stock')
  const water = card(page, 'Eau minérale 1L').getByRole('status')
  const tub = card(page, 'Glace vanille (bac)').getByRole('status')
  await expect(water).toHaveText(/^\d+$/)
  const left = async (place: typeof water) => Number(await place.innerText())
  const recorded = await left(water)
  await order(id('z'), new Date(Date.now() - 60_000), [['m-eau', 7]])

  await page.getByRole('button', { name: 'Relier au menu' }).click()
  const dialog = page.getByRole('dialog', { name: 'Relier le menu au stock' })
  // Same names: proposed. A tub makes several scoops: the number has to be given.
  await expect(dialog.getByLabel('Produit du stock pour Eau minérale 1L').locator('option:checked')).toHaveText('Eau minérale 1L')
  await expect(dialog.getByLabel('Produit du stock pour Loup grillé').locator('option:checked')).toHaveText('Non suivi')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Combien de ventes pour une pièce : Glace vanille ?')
  await dialog.getByLabel('Ventes de Glace vanille pour une pièce').fill('10')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(card(page, 'Eau minérale 1L')).toContainText('Suit les commandes')
  // Orders sent before the link were already out of the stock (the test data holds 2 bottles for later today).
  const [waterBefore, tubBefore] = [await left(water), await left(tub)]
  expect(waterBefore).toBeGreaterThanOrEqual(recorded - 2)

  await order(id('a'), new Date(), [['m-eau', 5], ['m-loup', 2], ['m-glace', 9]])
  await expect(water).toHaveText(String(waterBefore - 5))
  await expect(tub).toHaveText(String(tubBefore))
  await order(id('b'), new Date(), [['m-glace', 1], ['m-eau', 1]])
  await expect(water).toHaveText(String(waterBefore - 6))
  await expect(tub).toHaveText(String(tubBefore - 1))
  // Corrected, then cancelled.
  await order(id('a'), new Date(), [['m-eau', 2]])
  await expect(water).toHaveText(String(waterBefore - 3))
  await order(id('a'), new Date(), [['m-eau', 2]], 'cancelled')
  await expect(water).toHaveText(String(waterBefore - 1))
  // A delivery is added to what the person sees.
  await card(page, 'Eau minérale 1L').getByRole('button', { name: /^Plus d/ }).click()
  await expect(water).toHaveText(String(waterBefore))

  // The next day: links set two days ago, with 4 bottles ordered since then and one today.
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000)
  await order(id('c'), ago(1), [['m-eau', 4]], 'paid')
  await fetch(`${DOCS}/stock_links/menu?updateMask.fieldPaths=through`, { method: 'PATCH', headers, body: JSON.stringify({ fields: { through: { timestampValue: ago(2).toISOString() } } }) })
  const stored = async () => {
    const found = await (await fetch(`${DOCS}:runQuery`, { method: 'POST', headers, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'inventory' }], where: { fieldFilter: { field: { fieldPath: 'name' }, op: 'EQUAL', value: text('Eau minérale 1L') } } } }) })).json()
    return Number(found[0].document.fields.stockQuantity.integerValue)
  }
  // The seed also has water ordered in the last two days: what is shown must match what is stored.
  await expect(card(page, 'Eau minérale 1L')).toContainText(/en moins aujourd'hui|Suit les commandes/)
  await expect.poll(async () => (await (await fetch(`${DOCS}/stock_links/menu`, { headers })).json()).fields.through.timestampValue > ago(1.2).toISOString()).toBe(true)
  const after = await stored()
  expect(after).toBeLessThanOrEqual(recorded + 1 - 4)
  await page.reload()
  await expect(water).toHaveText(/^\d+$/)
  expect(await stored()).toBe(after)
  expect(await left(water)).toBeLessThanOrEqual(after)
  await fetch(`${DOCS}/stock_links/menu`, { method: 'DELETE', headers })
})
