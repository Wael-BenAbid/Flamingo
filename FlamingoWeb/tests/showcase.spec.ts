import { test, expect as baseExpect, type Page } from '@playwright/test'

const expect = baseExpect.configure({ timeout: 15_000 })

/** The page for clients, from the settings to a visitor who has no account. Emulators only. */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

const PAGE = 'http://127.0.0.1:8181/v1/projects/demo-flamingo/databases/(default)/documents/public_site/page'

async function open(page: Page, email: string, path: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

const picture = async (page: Page) => Buffer.from(await page.evaluate(() => {
  const canvas = document.createElement('canvas')
  canvas.width = 2400
  canvas.height = 1600
  const c = canvas.getContext('2d')!
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `hsl(${(i * 47) % 360} 70% 55%)`
    c.fillRect((i * 137) % 2400, (i * 211) % 1600, 300, 200)
  }
  return canvas.toDataURL('image/png').split(',')[1]
}), 'base64')

test('la page vitrine se règle, se publie, puis se cache', async ({ page, browser }, info) => {
  test.setTimeout(90_000)
  await fetch(PAGE, { method: 'DELETE', headers: { authorization: 'Bearer owner' } })
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: info.project.use.viewport })
  const visitor = await context.newPage()
  await visitor.goto('/bienvenue.html')
  await expect(visitor.getByText('Notre page arrive bientôt.')).toBeVisible()

  await open(page, 'admin@flamingo.test', '/settings?section=vitrine')
  const save = page.getByRole('button', { name: 'Enregistrer' })
  // It starts from the prices of the club.
  await expect(page.getByLabel('Nom du forfait').nth(1)).toHaveValue('Cabane')
  await expect(page.getByLabel('Adulte').nth(1)).toHaveValue('60')
  await page.getByLabel('Adulte').nth(1).fill('72,5')
  await page.getByLabel('Titre').fill('La mer à Ghar El Melh')
  await page.getByLabel('Facebook').fill('javascript:alert(1)')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText("L'adresse Facebook doit commencer par https://")
  await page.getByLabel('Facebook').fill('https://www.facebook.com/flamingocoucoubeach')
  const plage = { name: 'plage.png', mimeType: 'image/png', buffer: await picture(page) }
  await page.locator('input[type="file"]').setInputFiles([plage, { ...plage, name: 'bateau.png' }])
  await page.getByLabel('Légende').first().fill('Les paillotes')
  await page.getByLabel('Légende').nth(1).fill('Le bateau')
  await page.getByRole('button', { name: 'Le bateau pour Cabane', exact: true }).click()

  await page.getByRole('button', { name: 'Aperçu' }).click()
  const preview = page.getByRole('dialog', { name: 'Aperçu de la page vitrine' })
  await expect(preview.getByRole('heading', { level: 1, name: 'La mer à Ghar El Melh' })).toBeVisible()
  await preview.getByRole('button', { name: "Fermer l'aperçu" }).click()

  // Saved, but still hidden.
  await save.click()
  await expect(page.getByText('Elle reste cachée aux clients.')).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByText('Notre page arrive bientôt.')).toBeVisible()

  await page.getByRole('switch', { name: 'Visible par les clients' }).click()
  await expect(page.getByText('Pas encore enregistré : les clients ne voient pas ces changements.')).toBeVisible()
  await save.click()
  await page.getByRole('button', { name: 'Oui, publier' }).click()
  await expect(page.getByText('Les clients voient les changements.')).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByRole('heading', { level: 1, name: 'La mer à Ghar El Melh' })).toBeVisible()
  await expect(visitor.getByRole('region', { name: 'Forfaits et prix' }).getByRole('listitem').filter({ hasText: 'Cabane' })).toContainText('72,5 DT')
  await expect(visitor.getByRole('region', { name: 'Infos pratiques' }).getByRole('link', { name: '50 180 150' })).toHaveAttribute('href', 'tel:+21650180150')
  // The message already names the package.
  await expect(visitor.getByRole('link', { name: 'Réserver Cabane sur WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/21650180150\?text=.*Cabane/)
  await expect(visitor.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/flamingocoucoubeach')
  // The photo chosen for the package, the first photo beside the lunch, the second one in the gallery.
  await visitor.getByRole('region', { name: 'Forfaits et prix' }).scrollIntoViewIfNeeded()
  await expect(visitor.getByRole('listitem').filter({ has: visitor.getByRole('link', { name: 'Réserver Cabane sur WhatsApp' }) }).locator('img')).toHaveAttribute('src', /^data:image\/jpeg/)
  await visitor.getByRole('heading', { name: 'Tout est compris' }).scrollIntoViewIfNeeded()
  expect(await visitor.getByRole('img', { name: 'Les paillotes' }).evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight))).toBe(1200)
  await visitor.getByRole('region', { name: 'Photos' }).scrollIntoViewIfNeeded()
  await visitor.getByRole('button', { name: 'Agrandir : Le bateau' }).click()
  await visitor.getByRole('dialog', { name: 'Photo' }).getByRole('button', { name: 'Fermer la photo' }).click()
  await expect(visitor.getByRole('dialog', { name: 'Photo' })).toHaveCount(0)
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  // The way around the page, on a phone too.
  const opener = visitor.getByRole('button', { name: 'Ouvrir le menu' })
  if (await opener.isVisible()) await opener.click()
  await visitor.getByRole('navigation').getByRole('link', { name: 'Forfaits' }).click()
  await expect(visitor.getByRole('heading', { name: 'Choisissez votre place' })).toBeInViewport()

  await page.getByRole('switch', { name: 'Visible par les clients' }).click()
  await save.click()
  await expect(page.getByText('Elle reste cachée aux clients.').last()).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByText('Notre page arrive bientôt.')).toBeVisible()
  await context.close()
})

test('un responsable ne voit pas ce réglage', async ({ page }) => {
  await open(page, 'responsable@flamingo.test', '/settings?section=vitrine')
  await expect(page.getByRole('heading', { name: 'Apparence' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Page vitrine/ })).toHaveCount(0)
})

test('sans animations, la vitrine garde la photo de la mer', async ({ browser }, info) => {
  await fetch(PAGE, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: {
    published: { booleanValue: true }, title: { stringValue: 'La mer' }, phone: { stringValue: '50 180 150' }, address: { stringValue: 'Ghar El Melh' },
  } }) })
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: info.project.use.viewport, reducedMotion: 'reduce' })
  const visitor = await context.newPage()
  await visitor.goto('/bienvenue.html')
  await expect(visitor.getByRole('heading', { level: 1, name: 'La mer' })).toBeVisible()
  await expect(visitor.locator('.sea canvas')).toHaveCount(0)
  expect(await visitor.locator('.sea img').first().evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth > 0))).toBe(true)
  // The evening comes at the bottom of the page.
  await visitor.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(visitor.locator('.sea img')).toHaveCount(2)
  await expect(visitor.getByRole('link', { name: '50 180 150' }).last()).toBeVisible()
  await context.close()
  await fetch(PAGE, { method: 'DELETE', headers: { authorization: 'Bearer owner' } })
})
