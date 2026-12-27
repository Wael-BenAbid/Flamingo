import { test, expect as baseExpect, type Page } from '@playwright/test'

// The local database slows down when two browsers write at once.
const expect = baseExpect.configure({ timeout: 15_000 })

/** From the booking to the arrival. Emulators only (npm run test:e2e:emulators). */
test.skip(!process.env.E2E_EMULATORS, 'Émulateurs uniquement')

async function open(page: Page, email: string, path = '/reservations') {
  await page.goto('/')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'flamingo123')
  await page.click('button[type="submit"]')
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 })
  await page.goto(path)
}

const places = (window: ReturnType<Page['getByRole']>) => window.getByRole('radiogroup', { name: 'Place' })

test("une réservation, de l'ajout à l'arrivée puis à la suppression", async ({ page }, info) => {
  const lastName = `Essai ${info.project.name} ${info.retry}`
  const name = `Client ${lastName}`
  await open(page, 'admin@flamingo.test')
  await expect(page.getByRole('radiogroup', { name: 'Jours de la semaine' })).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Nouvelle réservation' }).click()
  const form = page.getByRole('dialog', { name: 'Nouvelle réservation' })
  await form.getByRole('button', { name: 'Réserver' }).click()
  await expect(form.getByRole('alert')).toHaveText('Entrez le prénom.')
  await form.getByLabel('Prénom').fill('Client')
  await form.getByLabel('Nom', { exact: true }).fill(lastName)
  await form.getByLabel('Téléphone').fill('123')
  await expect(form.getByRole('alert')).toHaveText('Entrez un numéro de téléphone valide.')
  await form.getByLabel('Téléphone').fill('22 345 678')
  await form.getByRole('button', { name: "Plus d'adultes" }).click()
  await expect(form.getByRole('alert')).toHaveText('Choisissez une place.')
  // A place already booked cannot be chosen.
  await expect(places(form).getByRole('radio', { name: /prise par/ }).first()).toBeDisabled()
  const free = places(form).getByRole('radio', { disabled: false }).last()
  const place = (await free.textContent())!.trim()
  await free.click()
  await form.getByRole('button', { name: 'Réserver' }).click()
  await expect(form).toHaveCount(0)

  const card = page.getByRole('article').filter({ hasText: name })
  await expect(card).toContainText('3 adultes')
  await expect(card).toContainText('En attente')
  await card.getByRole('button', { name: new RegExp(name) }).click()
  await card.getByRole('button', { name: 'Modifier' }).click()
  const edit = page.getByRole('dialog', { name: 'Modifier la réservation' })
  await edit.getByRole('button', { name: "Plus d'enfants" }).click()
  await edit.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(edit).toHaveCount(0)
  await expect(card).toContainText('3 adultes, 1 enfant')

  // The arrival offers the place that was booked.
  await page.goto('/arrivals')
  const row = page.getByRole('listitem').filter({ hasText: name })
  await row.getByRole('button', { name: 'Arrivé' }).click({ timeout: 20_000 })
  const arrival = page.getByRole('dialog', { name: `Arrivée de ${name}` })
  await arrival.getByRole('button', { name: new RegExp(`^Installer à .+ n°${place}$`) }).click()
  await expect(arrival).toHaveCount(0)
  await expect(row).toContainText('Arrivé')
  await row.getByRole('button', { name: 'Remettre en attente' }).click()
  await expect(row).toContainText('En attente')

  await page.goto('/reservations')
  await card.getByRole('button', { name: new RegExp(name) }).click({ timeout: 20_000 })
  await card.getByRole('radio', { name: 'Annulé' }).click()
  await expect(card.getByRole('radio', { name: 'Annulé' })).toBeChecked()
  await card.getByRole('button', { name: 'Supprimer' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(card).toHaveCount(0)
})

test('la recherche trouve sans accent et par téléphone, un responsable ne supprime pas', async ({ page }) => {
  await open(page, 'responsable@flamingo.test')
  const search = page.getByRole('searchbox', { name: 'Rechercher une réservation' })
  await search.fill('MEJRI')
  const card = page.getByRole('article').first()
  await expect(card).toContainText('Anis Mejri', { timeout: 20_000 })
  await card.getByRole('button', { expanded: false }).click()
  await expect(card.getByRole('button', { name: 'Modifier' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Supprimer' })).toHaveCount(0)
  await search.fill('24 909')
  await expect(card).toContainText('Anis Mejri')
  await search.fill('zzz')
  await expect(page.getByText('Personne de ce nom')).toBeVisible()
})
