import { test, expect as baseExpect, type Page } from '@playwright/test'

const expect = baseExpect.configure({ timeout: 15_000 })

/** A photo from the menu to the order screen. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, path: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

/** A picture larger than a phone's screen, as a camera gives. */
const picture = async (page: Page) => Buffer.from(await page.evaluate(() => {
  const canvas = document.createElement('canvas')
  canvas.width = 2400
  canvas.height = 1600
  const c = canvas.getContext('2d')!
  for (let i = 0; i < 400; i++) {
    c.fillStyle = `hsl(${(i * 47) % 360} 70% 55%)`
    c.fillRect((i * 137) % 2400, (i * 211) % 1600, 260, 180)
  }
  return canvas.toDataURL('image/png').split(',')[1]
}), 'base64')

test('la photo d’un plat remplace l’icône à la prise de commande', async ({ page, browser }, info) => {
  test.setTimeout(90_000)
  await open(page, 'responsable@flamingo.test', '/menu-tables')
  const card = page.getByRole('listitem').filter({ hasText: 'Salade méchouia' })
  await page.getByRole('button', { name: 'Modifier Salade méchouia' }).click()
  const dialog = page.getByRole('dialog', { name: "Modifier l'article" })

  await dialog.getByLabel('Fichier de la photo').setInputFiles({ name: 'note.png', mimeType: 'image/png', buffer: Buffer.from('pas une image') })
  await expect(dialog.getByText('Cette image ne peut pas être lue.')).toBeVisible()
  await dialog.getByLabel('Fichier de la photo').setInputFiles({ name: 'plat.png', mimeType: 'image/png', buffer: await picture(page) })
  const chosen = dialog.getByRole('img', { name: 'Photo choisie' })
  await expect(chosen).toBeVisible()
  expect(await chosen.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight, img.src.length <= 90_000])).toEqual([320, 320, true])
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(card.locator('img')).toHaveCount(1)

  // The waiter sees it, and may not change the menu.
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: info.project.use.viewport })
  const waiter = await context.newPage()
  await open(waiter, 'serveur@flamingo.test', '/place-order')
  await waiter.getByRole('button', { name: /^Table 7/ }).first().click()
  const dish = waiter.getByRole('article').filter({ hasText: 'Salade méchouia' })
  await expect(dish.locator('img')).toHaveCount(1)
  await expect(waiter.getByRole('article').filter({ hasText: 'Loup grillé' }).locator('img')).toHaveCount(0)
  await context.close()

  await page.getByRole('button', { name: 'Modifier Salade méchouia' }).click()
  await dialog.getByRole('button', { name: 'Retirer la photo' }).click()
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(card.locator('img')).toHaveCount(0)
})
