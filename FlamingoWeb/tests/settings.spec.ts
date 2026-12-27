import { test, expect, type Page } from '@playwright/test'

/** Every setting does what it says. Runs on the emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, section: string) {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(`/settings?section=${section}`)
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible({ timeout: 20_000 })
}

test('le thème, la couleur et les animations restent après un rechargement', async ({ page }) => {
  await open(page, 'admin@flamingo.test', 'apparence')
  const html = page.locator('html')
  await page.getByRole('radio', { name: /Sombre/ }).click()
  await expect(html).toHaveClass(/dark/)
  await page.getByRole('radio', { name: 'Lagon' }).click()
  await expect(html).toHaveAttribute('data-accent', 'lagon')
  await page.getByRole('switch', { name: 'Animations' }).click()
  await expect(html).toHaveAttribute('data-motion', 'off')

  await page.reload()
  await expect(page.getByRole('radio', { name: /Sombre/ })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Lagon' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Animations' })).not.toBeChecked()
  await expect(html).toHaveClass(/dark/)
  await expect(html).toHaveAttribute('data-accent', 'lagon')

  await page.getByRole('radio', { name: /Clair/ }).click()
  await expect(html).not.toHaveClass(/dark/)
})

test('un administrateur ajoute un espace, change son prix et le supprime', async ({ page }) => {
  const name = `Terrasse ${Date.now()}`
  await open(page, 'admin@flamingo.test', 'positions')
  const row = page.getByRole('listitem').filter({ hasText: name })

  await page.getByRole('button', { name: 'Ajouter' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nouvel espace' })
  await dialog.getByLabel('Nom').fill('transat')
  await dialog.getByLabel('Places').fill('8')
  await dialog.getByLabel('Adulte').fill('40')
  await dialog.getByLabel('Enfant').fill('12,5')
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Cet espace existe déjà.')
  await dialog.getByLabel('Nom').fill(name)
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row.getByLabel('Enfant')).toHaveValue('12.5')

  // A wrong number cannot be saved.
  await row.getByLabel('Adulte').fill('-3')
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  await row.getByLabel('Adulte').fill('45')

  // Leaving with unsaved prices asks first.
  await page.getByRole('navigation', { name: 'Sections des paramètres' }).getByRole('button', { name: /^Alertes/ }).click()
  await page.getByRole('button', { name: 'Continuer à modifier' }).click()
  await expect(row.getByLabel('Adulte')).toHaveValue('45')

  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Places et prix enregistrés')).toBeVisible()
  await page.reload()
  await expect(row.getByLabel('Adulte')).toHaveValue('45', { timeout: 20_000 })
  await expect(row.getByLabel('Places')).toHaveValue('8')

  await row.getByRole('button', { name: `Supprimer ${name}` }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(row).toHaveCount(0)
})

test('un responsable lit les prix sans pouvoir les changer', async ({ page }) => {
  await open(page, 'responsable@flamingo.test', 'positions')
  await expect(page.getByText("Seul un administrateur peut changer ces prix.")).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Transat' })).toContainText('25')
  await expect(page.getByRole('button', { name: 'Ajouter' })).toHaveCount(0)
  await expect(page.getByLabel('Adulte')).toHaveCount(0)
})

test('une nouvelle réservation prévient, sauf si cette alerte est coupée', async ({ page }) => {
  await open(page, 'admin@flamingo.test', 'alertes')
  const day = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10)
  const reservations = 'http://127.0.0.1:8181/v1/projects/demo-flamingo/databases/(default)/documents/reservations'
  const headers = { authorization: 'Bearer owner', 'content-type': 'application/json' }
  const text = (stringValue: string) => ({ stringValue })
  const book = async (firstName: string) => {
    const answer = await fetch(reservations, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fields: {
        firstName: text(firstName), lastName: text('Essai'), date: text(day), time: text('12:30'), status: text('pending'),
        positionType: text('Transat'), positionNumber: text('1'), adults: { integerValue: '2' }, children: { integerValue: '1' },
      } }),
    })
    return ((await answer.json()) as { name: string }).name
  }
  const booked: string[] = []
  const said = (firstName: string) => page.getByText(`Nouvelle réservation : ${firstName} Essai`)

  try {
    // The bell counts what already exists: from there on, everything is new.
    await expect(page.getByRole('button', { name: /^Alertes : \d+ à traiter/ })).toBeVisible()
    await page.waitForTimeout(1500)
    booked.push(await book('Yasmine'))
    await expect(said('Yasmine')).toBeVisible()
    await expect(page.getByText('à 12:30, 3 personnes')).toBeVisible()

    const choice = page.getByRole('switch', { name: 'Nouvelles réservations' })
    await choice.click()
    await expect(choice).not.toBeChecked()
    booked.push(await book('Farès'))
    await page.waitForTimeout(3000)
    await expect(said('Farès')).toHaveCount(0)

    await page.reload()
    await expect(choice).not.toBeChecked()
  } finally {
    await Promise.all(booked.map((name) => fetch(`http://127.0.0.1:8181/v1/${name}`, { method: 'DELETE', headers })))
  }
})
