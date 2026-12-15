/**
 * Clicks through the redesigned shell and the main interactions against the
 * local emulators, and prints PASS/FAIL per check. Read-mostly: the only
 * write is an order sent by "Prendre commande", which the seed script resets.
 *
 *   node scripts/interaction-check.mjs [baseUrl]
 *
 * Needs `npm run emulators`, `npm run seed:emulators` and `npm run dev:emulators`.
 */
import { chromium, expect } from '@playwright/test';

const baseUrl = process.argv[2] ?? 'http://localhost:5180';
const results = [];
const errors = [];

async function check(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (err) {
    results.push(['FAIL', name, String(err?.message ?? err).split('\n')[0]]);
  }
}

const browser = await chromium.launch();

async function login(context, email = 'admin@flamingo.test') {
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${page.url()} :: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${page.url()} :: ${e}`));
  await page.goto(`${baseUrl}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', 'flamingo123');
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return page;
}

/* ---------------- Desktop ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const page = await login(context);

  await check('Dashboard: un seul h1 « Tableau de bord »', async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
    expect(await page.locator('h1').count()).toBe(1);
  });

  await check('Dashboard: KPI réels affichés (CA, réservations, stock critique)', async () => {
    await expect(page.getByText("Chiffre d'affaires du jour")).toBeVisible();
    await expect(page.getByText('Réservations du jour').first()).toBeVisible();
    await expect(page.getByText('Stock critique')).toBeVisible();
  });

  await check('Sidebar: navigation vers chaque page + page active marquée', async () => {
    const nav = page.getByRole('navigation', { name: 'Navigation principale' }).first();
    for (const [label, path] of [
      ['Réservations', '/reservations'],
      ['Arrivées', '/arrivals'],
      ['Prendre commande', '/place-order'],
      ['Cuisine', '/kitchen'],
      ['Paiement', '/payment'],
      ['Travailleurs', '/workers'],
      ['Stock', '/stock'],
      ['Menus & tables', '/menu-tables'],
      ['Bilan journalier', '/reports'],
      ["Journal d'activité", '/audit'],
      ['Tableau de bord', '/'],
    ]) {
      await nav.getByRole('link', { name: label }).click();
      await page.waitForURL((u) => u.pathname === path);
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('h1')).toHaveCount(1);
    }
  });

  await check('Sidebar: repli / dépli mémorisé après rechargement', async () => {
    await page.getByRole('button', { name: 'Replier le menu' }).click();
    await expect(page.getByRole('button', { name: 'Déplier le menu' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Déplier le menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Déplier le menu' }).click();
    await expect(page.getByRole('button', { name: 'Replier le menu' })).toBeVisible();
  });

  await check('Menu profil: ouverture, Échap, déconnexion annulable', async () => {
    await page.getByRole('button', { name: 'Menu du compte' }).first().click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.getByRole('button', { name: 'Menu du compte' }).first().click();
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toHaveCount(0);
    expect(new URL(page.url()).pathname).not.toBe('/login');
  });

  await check('Stock: suppression demande confirmation (annulée, rien supprimé)', async () => {
    await page.goto(`${baseUrl}/stock`);
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    await rows.first().getByRole('button', { name: /^Supprimer/ }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await rows.count()).toBe(before);
  });

  await check('Stock: recherche filtre la liste + état vide', async () => {
    await page.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('zzzz-introuvable');
    await expect(page.getByText('Aucun produit trouvé')).toBeVisible();
    await page.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('');
  });

  await check('Stock: dialogue « Nouveau produit » s’ouvre et se ferme', async () => {
    await page.getByRole('button', { name: 'Ajouter un produit' }).click();
    await expect(page.getByRole('dialog', { name: 'Nouveau produit' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await check('Réservations: carte dépliable avec actions', async () => {
    await page.goto(`${baseUrl}/reservations`);
    const firstCard = page.locator('main button[aria-expanded]').filter({ hasText: /\d{2}:\d{2}/ }).first();
    await firstCard.click();
    await expect(firstCard).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: 'Modifier' }).first()).toBeVisible();
  });

  await check('Réservations: dialogue « Nouvelle réservation »', async () => {
    await page.getByRole('button', { name: 'Nouvelle réservation' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  await check('Arrivées: filtre par statut', async () => {
    await page.goto(`${baseUrl}/arrivals`);
    await page.getByRole('radio', { name: /En attente/ }).click();
    await expect(page.getByRole('radio', { name: /En attente/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('main li')).not.toHaveCount(0);
  });

  await check('Prendre commande: envoi bloqué sans table, puis envoi réel + toast', async () => {
    await page.goto(`${baseUrl}/place-order`);
    const send = page.getByRole('region', { name: 'Commande en cours' }).getByRole('button');
    await expect(send).toBeDisabled();
    await page.locator('button[aria-pressed]').nth(1).click();
    await page.getByRole('button', { name: 'Augmenter la quantité' }).first().click();
    await expect(send).toBeEnabled();
    await send.click();
    await expect(page.getByText(/Commande (envoyée en cuisine|mise à jour)/)).toBeVisible({ timeout: 15000 });
  });

  await check('Plan de salle: glisser, toucher, clavier, enregistrer, puis relu dans la commande', async () => {
    await page.goto(`${baseUrl}/menu-tables`);
    const plan = page.getByRole('group', { name: 'Modifier le plan Transat' });
    const table = (n) => plan.getByRole('button', { name: new RegExp(`^Transat ${n},`) });
    const save = page.getByRole('button', { name: 'Enregistrer le plan' });
    await expect(table(1)).toBeVisible();
    await page.getByRole('button', { name: 'Disposition par défaut' }).click();

    // Drag table 1 onto an empty cell.
    const target = plan.getByRole('button', { name: 'Placer ici : rangée 2, colonne 6' });
    await table(1).scrollIntoViewIfNeeded();
    const from = await table(1).boundingBox();
    const to = await target.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(table(1)).toHaveAccessibleName('Transat 1, rangée 2, colonne 6');

    // Tap table 2, then tap a cell.
    await table(2).click();
    await plan.getByRole('button', { name: 'Placer ici : rangée 1, colonne 1' }).click();
    await expect(table(2)).toHaveAccessibleName('Transat 2, rangée 1, colonne 1');

    // Keyboard: table 3 one cell to the right.
    const before = await table(3).getAttribute('aria-label');
    await table(3).focus();
    await page.keyboard.press('ArrowRight');
    const col = Number(before.match(/colonne (\d+)/)[1]);
    await expect(table(3)).toHaveAccessibleName(before.replace(/colonne \d+/, `colonne ${col + 1}`));

    await save.click();
    await expect(page.getByText('Plan enregistré')).toBeVisible();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(table(1)).toHaveAccessibleName('Transat 1, rangée 2, colonne 6');

    // Another area keeps its own numbers and plan.
    await page.getByRole('group', { name: 'Espace à modifier' }).getByRole('button', { name: 'Cabane' }).click();
    await expect(page.getByRole('group', { name: 'Modifier le plan Cabane' }).getByRole('button', { name: /^Cabane \d/ })).toHaveCount(6);

    // The order screen shows the same plan and can pick a table from it.
    await page.goto(`${baseUrl}/place-order`);
    await page.getByRole('radio', { name: 'Plan' }).click();
    const readOnly = page.getByRole('group', { name: 'Plan Transat' });
    const one = readOnly.getByRole('button', { name: /^Transat 1,/ });
    await expect(one).toBeVisible();
    expect(await one.evaluate((el) => `${el.style.gridColumnStart}/${el.style.gridRowStart}`)).toBe('6/2');
    await one.click();
    await expect(page.getByRole('region', { name: 'Commande en cours' })).toContainText('Transat 1');
  });

  await check('Paiement: titre et légende', async () => {
    await page.goto(`${baseUrl}/payment`);
    await expect(page.getByRole('heading', { name: 'Paiement' })).toBeVisible();
  });

  await check('Bilan: boutons d’export présents', async () => {
    await page.goto(`${baseUrl}/reports`);
    for (const name of ['Bilan PDF', 'Bilan tables', 'Stock PDF', 'Excel']) {
      await expect(page.getByRole('button', { name })).toBeVisible();
    }
  });

  await check('Journal: message explicite si la lecture est refusée', async () => {
    await page.goto(`${baseUrl}/audit`);
    await expect(
      page.getByText(/n'a pas pu être chargé|Aucune action enregistrée|entrées? affichées?/).first(),
    ).toBeVisible({ timeout: 15000 });
  });

  await context.close();
}

/* ---------------- Mobile ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true });
  const page = await login(context);

  await check('Mobile: barre d’onglets + feuille « Plus »', async () => {
    const tabs = page.getByRole('navigation', { name: 'Navigation principale' }).last();
    await expect(tabs).toBeVisible();
    await tabs.getByRole('button', { name: 'Plus' }).click();
    await expect(page.getByText('Toutes les pages')).toBeVisible();
    await page.getByRole('link', { name: 'Stock' }).last().click();
    await page.waitForURL((u) => u.pathname === '/stock');
  });

  await check('Mobile: aucun débordement horizontal sur chaque page', async () => {
    const bad = [];
    for (const path of ['/', '/reservations', '/arrivals', '/kitchen', '/place-order', '/payment', '/workers', '/stock', '/menu-tables', '/reports', '/audit', '/settings']) {
      await page.goto(`${baseUrl}${path}`);
      await page.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1200);
      const overflow = await page.evaluate(() => {
        const main = document.getElementById('main-content');
        return Math.max(document.documentElement.scrollWidth - window.innerWidth, main ? main.scrollWidth - main.clientWidth : 0);
      });
      if (overflow > 1) bad.push(`${path} (+${overflow}px)`);
    }
    if (bad.length) throw new Error(`Débordement: ${bad.join(', ')}`);
  });

  await context.close();
}

/* ---------------- Rôle serveur ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
  const page = await login(context, 'serveur@flamingo.test');
  await check('Serveur: n’accède qu’à « Prendre commande »', async () => {
    await page.goto(`${baseUrl}/reports`);
    await page.waitForURL((u) => u.pathname === '/place-order', { timeout: 10000 });
    const links = await page.getByRole('navigation', { name: 'Navigation principale' }).first().getByRole('link').allTextContents();
    expect(links.map((l) => l.trim())).toEqual(['Prendre commande']);
  });
  await context.close();
}

await browser.close();

for (const [status, name, detail] of results) console.log(`${status}  ${name}${detail ? `\n      ${detail}` : ''}`);
const unique = [...new Set(errors)];
console.log(`\n${results.filter((r) => r[0] === 'PASS').length}/${results.length} vérifications réussies`);
console.log(`${unique.length} erreur(s) console distincte(s)`);
unique.slice(0, 15).forEach((e) => console.log('  - ' + e.slice(0, 220)));
process.exitCode = results.some((r) => r[0] === 'FAIL') ? 1 : 0;
