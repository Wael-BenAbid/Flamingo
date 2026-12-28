/**
 * Seeds the local Firebase emulators with a small, realistic test dataset so
 * every page of Flamingo Web can be exercised without touching production.
 *
 * Usage (from FlamingoWeb/):
 *   npm run emulators            # terminal 1
 *   npm run seed:emulators       # terminal 2, once the emulators are up
 *                                # (needs `npm ci` in functions/ for firebase-admin)
 *   npm run dev:emulators        # terminal 3
 *
 * Test accounts (password: flamingo123):
 *   proprietaire@flamingo.test, admin@flamingo.test, responsable@flamingo.test,
 *   serveur@flamingo.test, cuisine@flamingo.test
 *
 * Refuses to run unless both emulator hosts are set, so it can never write to
 * a real project.
 */
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8181';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';

const PROJECT_ID = 'demo-flamingo';
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Emulator hosts are not set; refusing to seed.');
}

// firebase-admin comes from the Cloud Functions package (cd functions && npm ci),
// so the web app does not need it as a dependency.
const { createRequire } = await import('node:module');
const requireFromFunctions = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = requireFromFunctions('firebase-admin/app');
const { getFirestore, Timestamp } = requireFromFunctions('firebase-admin/firestore');
const { getAuth } = requireFromFunctions('firebase-admin/auth');

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore();
const auth = getAuth();

// The day on this PC, as the site and the phones write it. toISOString() is still yesterday after midnight.
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date();
const dayOffset = (n) => {
  const d = new Date(today);
  d.setDate(d.getDate() + n);
  return d;
};
const TODAY = iso(today);

async function wipe() {
  const collections = await db.listCollections();
  for (const col of collections) await db.recursiveDelete(col);
  const { users } = await auth.listUsers();
  if (users.length) await auth.deleteUsers(users.map((u) => u.uid));
}

async function createUser(email, displayName) {
  const user = await auth.createUser({ email, password: 'flamingo123', displayName });
  return user.uid;
}

async function seed() {
  await wipe();

  // ── Accounts ────────────────────────────────────────────────────────────
  const adminUid = await createUser('admin@flamingo.test', 'Sami Trabelsi');
  const respUid = await createUser('responsable@flamingo.test', 'Nadia Ben Salah');
  const serveurUid = await createUser('serveur@flamingo.test', 'Karim Jaziri');
  const cuisineUid = await createUser('cuisine@flamingo.test', 'Hedi Mansour');
  const ownerUid = await createUser('proprietaire@flamingo.test', 'Leila Haddad');
  await db.doc(`owners/${ownerUid}`).set({ createdAt: Timestamp.now() });
  await db.doc(`admin/${adminUid}`).set({ email: 'admin@flamingo.test', createdAt: Timestamp.now() });

  // ── Staff ───────────────────────────────────────────────────────────────
  const workers = [
    { id: respUid, fullName: 'Nadia Ben Salah', category: 'Responsable', role: 'responsable', email: 'responsable@flamingo.test', dailyWage: 70, currentPresence: 'present' },
    { id: serveurUid, fullName: 'Karim Jaziri', category: 'Serveur', role: 'serveur', email: 'serveur@flamingo.test', dailyWage: 45, currentPresence: 'present' },
    { id: cuisineUid, fullName: 'Hedi Mansour', category: 'Cuisinier', role: 'cuisinier', email: 'cuisine@flamingo.test', dailyWage: 60, currentPresence: 'present' },
    { id: 'w-amira', fullName: 'Amira Gharbi', category: 'Serveur', role: 'serveur', dailyWage: 45, currentPresence: 'half' },
    { id: 'w-youssef', fullName: 'Youssef Khelifi', category: 'Barman', role: 'barman', dailyWage: 55, currentPresence: 'absent' },
    { id: 'w-meriem', fullName: 'Meriem Chaabane', category: 'Cuisinier', role: 'cuisinier', dailyWage: 60, currentPresence: 'off' },
  ];
  const month = TODAY.slice(0, 7);
  const lastDay = Number(TODAY.slice(8));
  for (const [index, w] of workers.entries()) {
    // One day off a week, an absence and a half day now and then; today as in the record.
    const days = Object.fromEntries(Array.from({ length: lastDay }, (_, i) => {
      const day = i + 1;
      const status = day === lastDay ? w.currentPresence
        : (day + index) % 7 === 0 ? 'off' : (day * 3 + index) % 17 === 0 ? 'absent' : (day + index * 2) % 11 === 0 ? 'half' : 'present';
      return [String(day).padStart(2, '0'), status];
    }));
    const worked = Object.values(days).reduce((sum, status) => sum + (status === 'present' ? 1 : status === 'half' ? 0.5 : 0), 0);
    await db.doc(`workers/${w.id}/attendance_months/${month}`).set({ workerId: w.id, month, days, updatedAt: Timestamp.now() });
    await db.doc(`workers/${w.id}`).set({
      ...w,
      uid: w.id.startsWith('w-') ? null : w.id,
      totalAdvances: w.id === serveurUid ? 30 : 0,
      totalPenalties: w.id === 'w-youssef' ? 10 : 0,
      totalPaid: w.id === respUid ? 200 : 0,
      totalEarned: w.dailyWage * worked,
      attendanceCount: worked,
      lastPresenceDate: TODAY,
      startDate: iso(dayOffset(-40)),
      createdAt: Timestamp.fromDate(dayOffset(-40)),
    });
  }
  await db.collection('advances').add({ workerId: serveurUid, amount: 30, date: TODAY, reason: 'Transport' });
  await db.collection('penalties').add({ workerId: 'w-youssef', amount: 10, date: TODAY, reason: 'Retard' });
  await db.collection('payments').add({ workerId: respUid, amount: 200, date: iso(dayOffset(-1)), method: 'cash' });

  // ── Positions (zones) & config ──────────────────────────────────────────
  const positions = [
    { id: 'p-transat', type: 'Transat', count: 12, price: 25, childPrice: 12, display_order: 1, available: true },
    { id: 'p-cabane', type: 'Cabane', count: 6, price: 60, childPrice: 30, display_order: 2, available: true },
    { id: 'p-table', type: 'Table', count: 10, price: 15, childPrice: 8, display_order: 3, available: true },
  ];
  for (const { id, ...p } of positions) await db.doc(`positions/${id}`).set(p);
  await db.doc('settings/app_config').set({ total_tables_count: 10, dessert_ratio_dishes: 1, dessert_ratio_persons: 2 });

  // ── Menu ────────────────────────────────────────────────────────────────
  const categories = [
    { id: 'c-entrees', name: 'Entrées', display_order: 1, target_role: 'cuisinier' },
    { id: 'c-plats', name: 'Plats', display_order: 2, target_role: 'cuisinier' },
    { id: 'c-desserts', name: 'Desserts', display_order: 3, target_role: 'cuisinier' },
    { id: 'c-boissons', name: 'Boissons', display_order: 4, target_role: 'barman' },
  ];
  for (const { id, ...c } of categories) await db.doc(`menu_categories/${id}`).set({ ...c, available: true });
  const menu = [
    ['m-salade', 'Salade méchouia', 'c-entrees', 12],
    ['m-brik', 'Brik à l’œuf', 'c-entrees', 6],
    ['m-ojja', 'Ojja aux merguez', 'c-plats', 22],
    ['m-loup', 'Loup grillé', 'c-plats', 48],
    ['m-dorade', 'Dorade grillée', 'c-plats', 42],
    ['m-couscous', 'Couscous poisson', 'c-plats', 38],
    ['m-fruits', 'Assiette de fruits', 'c-desserts', 14],
    ['m-bambalouni', 'Bambalouni', 'c-desserts', 5],
    ['m-citronnade', 'Citronnade', 'c-boissons', 7],
    ['m-the', 'Thé aux pignons', 'c-boissons', 6],
    ['m-eau', 'Eau minérale 1L', 'c-boissons', 3],
    ['m-glace', 'Glace vanille', 'c-desserts', 6],
  ];
  for (const [id, name, category_id, price] of menu) {
    await db.doc(`menu_items/${id}`).set({ name, category_id, price, is_available: id !== 'm-dorade' });
  }

  // ── Reservations (today + past 13 days) ─────────────────────────────────
  const people = [
    ['Leila', 'Haddad', '+216 22 345 678'], ['Mehdi', 'Bouazizi', '+216 98 112 233'],
    ['Sonia', 'Ferchichi', '+216 55 667 788'], ['Anis', 'Mejri', '+216 24 909 101'],
    ['Ines', 'Saidi', '+216 50 404 202'], ['Walid', 'Hamdi', '+216 29 303 404'],
    ['Rania', 'Toumi', '+216 93 818 919'], ['Omar', 'Zouari', '+216 27 717 616'],
  ];
  const statuses = ['confirmed', 'confirmed', 'confirmed', 'pending', 'confirmed', 'cancelled', 'confirmed', 'absent'];
  let n = 0;
  for (let offset = -13; offset <= 1; offset++) {
    const date = iso(dayOffset(offset));
    const count = offset === 0 ? 8 : 3 + ((offset * 7 + 13) % 4);
    for (let i = 0; i < count; i++, n++) {
      const [firstName, lastName, phone] = people[(i + n) % people.length];
      const pos = positions[i % positions.length];
      const adults = 1 + ((i + n) % 4);
      const children = (i + n) % 3 === 0 ? 1 : 0;
      const status = offset === 0 ? statuses[i] : offset > 0 ? 'pending' : statuses[(i + 2) % statuses.length];
      await db.collection('reservations').add({
        firstName, lastName, phone, adults, children, date,
        time: `${10 + (i % 5)}:${i % 2 ? '30' : '00'}`,
        positionType: pos.type,
        positionNumber: String(1 + (i % pos.count)),
        status,
        arrived: offset < 0 && status === 'confirmed',
        totalPrice: adults * pos.price + children * pos.childPrice,
        createdAt: Timestamp.fromDate(dayOffset(offset - 2)),
      });
    }
  }

  // ── Inventory ───────────────────────────────────────────────────────────
  const inventory = [
    ['Eau minérale 1L', 'Boissons', 48, 24, 0.8, 3],
    ['Citronnade (bouteille)', 'Boissons', 6, 12, 1.5, 7],
    ['Café en grains (kg)', 'Nourriture', 2, 3, 38, 0],
    ['Poisson loup (kg)', 'Nourriture', 9, 5, 28, 48],
    ['Poisson dorade (kg)', 'Nourriture', 3, 4, 24, 42],
    ['Glace vanille (bac)', 'Glaces', 1, 2, 18, 0],
    ['Produit vaisselle', 'Produits nettoyage', 4, 2, 6, 0],
  ];
  for (const [name, category, stockQuantity, minStock, buyPrice, sellPrice] of inventory) {
    await db.collection('inventory').add({ name, category, stockQuantity, minStock, buyPrice, sellPrice });
  }

  // ── Ingredients and shopping ────────────────────────────────────────────
  const ingredients = [
    ['felfel', 'Felfel', 'kg', 3, 0.4, 4, 2, 3], ['batata', 'Batata', 'kg', 2, 1, 4, 5, 6],
    ['3neb', '3neb', 'kg', 6, 0.5, 4, 2, 1], ['dela3', 'Dela3', 'kg', 1, 1.5, 4, 5, 8], ['maadnous', 'Maadnous', 'botte', 0.5, 0, 4, 2, 6],
    ['zit', 'Zit', 'L', 5, 0.1, 4, 3, 10, 'hanout'], ['dorade', 'Dorade', 'kg', 24, 0.6, 4, 2, 12, 'hout'],
  ];
  const morning = new Date(today); morning.setHours(0, 5, 0, 0);
  const daysAgo = (n) => { const d = new Date(morning); d.setDate(d.getDate() - n); return d; };
  for (const [id, name, unit, price, portion, portionGuests, minimum, counted, section = 'khodhar'] of ingredients) {
    await db.collection('ingredients').doc(id).set({
      name, section, unit, price, portion, portionGuests, minimum, counted, countedDay: TODAY, countedAt: Timestamp.fromDate(daysAgo(0)),
    });
  }
  const line = (id, quantity) => { const i = ingredients.find(([key]) => key === id); const [, name, unit, price] = i; return { ingredientId: id, name, section: i[8] ?? 'khodhar', unit, quantity, price }; };
  for (const [ago, lines, paidBy, note] of [
    [3, [line('felfel', 4), line('batata', 10), line('dela3', 15)], { khodhar: 47 }, ''],
    [2, [line('batata', 8), line('3neb', 3)], { khodhar: 37.5 }, 'Raisin plus cher'],
    [1, [line('felfel', 5), line('dela3', 20), line('maadnous', 6), line('zit', 5)], { khodhar: 36, hanout: 26 }, ''],
    [0, [line('batata', 10), line('zit', 2), line('dorade', 5)], { khodhar: 20, hanout: 10, hout: 125 }, 'Poisson plus cher'],
  ]) {
    await db.collection('purchases').add({
      date: iso(daysAgo(ago)), lines, paidBy, paid: Object.values(paidBy).reduce((a, b) => a + b), note, expected: lines.reduce((sum, l) => sum + l.quantity * l.price, 0),
      addedBy: 'Nadia Ben Salah', addedByUid: 'seed', createdAt: Timestamp.fromDate(daysAgo(ago)), updatedAt: Timestamp.fromDate(daysAgo(ago)),
    });
  }

  // ── Table orders (today) ────────────────────────────────────────────────
  const at = (h, m) => {
    const d = new Date(today);
    d.setHours(h, m, 0, 0);
    return Timestamp.fromDate(d);
  };
  const orders = [
    ['Transat 1', 'paid', [['m-ojja', 'Ojja aux merguez', 2, 22], ['m-citronnade', 'Citronnade', 2, 7]], at(12, 10)],
    ['Cabane 2', 'paid', [['m-loup', 'Loup grillé', 1, 48], ['m-salade', 'Salade méchouia', 1, 12], ['m-eau', 'Eau minérale 1L', 2, 3]], at(12, 40)],
    ['Table 3', 'ready', [['m-couscous', 'Couscous poisson', 2, 38], ['m-the', 'Thé aux pignons', 2, 6]], at(13, 5)],
    ['Transat 4', 'preparing', [['m-brik', 'Brik à l’œuf', 3, 6], ['m-ojja', 'Ojja aux merguez', 1, 22]], at(13, 20)],
    ['Table 1', 'pending', [['m-salade', 'Salade méchouia', 2, 12], ['m-loup', 'Loup grillé', 2, 48]], at(13, 35)],
  ];
  for (const [table_number, status, lines, created_at] of orders) {
    const items = lines.map(([item_id, name, quantity, unit_price]) => ({ item_id, name, quantity, unit_price, notes: '' }));
    const total_price = items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
    await db.collection('table_orders').add({
      table_number, status, items, total_price, created_at, updated_at: created_at,
      server_id: serveurUid, server_name: 'Karim Jaziri',
      ...(status === 'paid' ? { paidAt: created_at, grandTotal: total_price } : {}),
    });
  }

  // ── Sales (revenue history for the last 14 days) ────────────────────────
  for (let offset = -13; offset <= 0; offset++) {
    const date = iso(dayOffset(offset));
    const lines = 2 + ((offset + 20) % 3);
    for (let i = 0; i < lines; i++) {
      const [, name, , price] = menu[(i * 3 + offset + 20) % menu.length];
      const quantity = 1 + ((i + offset + 20) % 4);
      await db.collection('sales').add({
        productId: '', productName: name, quantity,
        unitBuyPrice: 0, unitSellPrice: price, totalCost: 0, totalPrice: quantity * price,
        date, timestamp: dayOffset(offset).getTime(), source: 'table_payment',
      });
    }
  }

  await db.collection('daily_charges').add({ date: TODAY, objet: 'Glace pilée', montant: 25 });

  // ── Audit trail ─────────────────────────────────────────────────────────
  const audit = [
    ['create-reservation', 'reservations', 'Nadia Ben Salah', 'responsable', 55, { name: 'Walid Hamdi', date: TODAY, adults: 2, children: 1 }],
    ['advance', 'advances', 'Sami Trabelsi', null, 40, { workerId: serveurUid, month: TODAY.slice(0, 7), amount: 30, reason: 'Transport' }],
    ['sale-stock', 'inventory', 'Nadia Ben Salah', 'responsable', 25, { product: 'Eau minérale 1L', quantity: 6, total: 18 }],
    ['confirm-arrival', 'reservations', 'Karim Jaziri', 'serveur', 12, { client: 'Anis Mejri', position: 'Table 3' }],
    ['delete-product', 'inventory', 'Sami Trabelsi', 'admin', 60 * 26, { name: 'Jus de fraise' }],
  ];
  for (const [action, collection, userName, userRole, minutesAgo, details] of audit) {
    await db.collection('audit_logs').add({
      action, collection, userName, userId: adminUid, documentId: null, details,
      // The phones do not record the role.
      ...(userRole ? { userRole, platform: 'web' } : { platform: 'android' }),
      timestamp: Timestamp.fromMillis(Date.now() - minutesAgo * 60_000),
    });
  }

  console.log(`Seeded ${PROJECT_ID}: ${n} reservations, ${workers.length} workers, ${orders.length} orders.`);
}

await seed();
process.exit(0);
