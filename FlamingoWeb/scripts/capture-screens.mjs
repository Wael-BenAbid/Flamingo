/**
 * Captures every staff page against the local emulators, for visual review.
 *
 *   node scripts/capture-screens.mjs <outDir> [baseUrl]
 *
 * Needs `npm run emulators`, `npm run seed:emulators` and `npm run dev:emulators`.
 * Also reports console errors and horizontal overflow for each page and size.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] ?? 'screens';
const baseUrl = process.argv[3] ?? 'http://localhost:5180';
mkdirSync(outDir, { recursive: true });

const ROUTES = [
  ['dashboard', '/'],
  ['reservations', '/reservations'],
  ['arrivees', '/arrivals'],
  ['cuisine', '/kitchen'],
  ['prendre-commande', '/place-order'],
  ['paiement', '/payment'],
  ['travailleurs', '/workers'],
  ['stock', '/stock'],
  ['menus-tables', '/menu-tables'],
  ['bilan', '/reports'],
  ['journal', '/audit'],
  ['parametres', '/settings'],
];
const SIZES = [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 834, height: 1112 }],
  ['mobile', { width: 390, height: 844 }],
];
const only = process.env.ONLY?.split(',');

const browser = await chromium.launch();
const report = [];

for (const [sizeName, viewport] of SIZES) {
  if (process.env.SIZES && !process.env.SIZES.split(',').includes(sizeName)) continue;
  const context = await browser.newContext({ viewport, locale: 'fr-FR', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${baseUrl}/login`);
  if (sizeName === 'desktop') await page.screenshot({ path: join(outDir, `login-${sizeName}.png`) });
  await page.fill('input[type="email"]', 'admin@flamingo.test');
  await page.fill('input[type="password"]', 'flamingo123');
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });

  for (const [name, path] of ROUTES) {
    if (only && !only.includes(name)) continue;
    errors.length = 0;
    await page.goto(`${baseUrl}${path}`);
    // Firestore keeps a long-poll open, so the network never goes idle.
    await page.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1800);
    await page.waitForTimeout(1200);
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('#main-content') ?? document.scrollingElement;
      return el ? el.scrollWidth - el.clientWidth : 0;
    });
    if (process.env.FULL) {
      // The app scrolls inside <main>; unclip it so the whole page is captured.
      await page.evaluate(() => {
        const main = document.getElementById('main-content');
        let el = main;
        while (el) { el.style.height = 'auto'; el.style.overflow = 'visible'; el = el.parentElement; }
      });
    }
    await page.screenshot({ path: join(outDir, `${name}-${sizeName}.png`), fullPage: !!process.env.FULL });
    report.push({ page: name, size: sizeName, overflowPx: overflow, consoleErrors: [...new Set(errors)].slice(0, 5) });
  }
  await context.close();
}

await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
for (const r of report) {
  const flags = [r.overflowPx > 1 ? `overflow ${r.overflowPx}px` : '', r.consoleErrors.length ? `${r.consoleErrors.length} console error(s)` : '']
    .filter(Boolean).join(', ');
  console.log(`${r.size.padEnd(8)} ${r.page.padEnd(18)} ${flags || 'ok'}`);
}
