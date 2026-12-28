/**
 * Checks firestore.rules on the local emulators: who may do what.
 *
 *   npm run test:rules        (from FlamingoWeb/, starts and stops the emulators itself)
 *
 * Uses the demo project only, through the emulators' REST API; never touches production.
 */
const PROJECT = 'demo-flamingo';
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8181';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;
const URL_ROOT = `http://${FIRESTORE}/v1/${ROOT}`;
/** Token the emulator accepts as an administrator of the project (skips the rules). */
const BYPASS = 'owner';
const NOW = Symbol('server time');

const encode = (x) => {
  if (x === null) return { nullValue: null };
  if (x instanceof Date) return { timestampValue: x.toISOString() };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(encode) } };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'object') return { mapValue: { fields: fields(x) } };
  return { stringValue: x };
};
const fields = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== NOW).map(([k, x]) => [k, encode(x)]));

async function call(token, url, body, method = 'POST') {
  const response = await fetch(url, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, text: await response.text() };
}

const set = (path, data) => ({ path, data });
const update = (path, data) => ({ path, data, partial: true });
const remove = (path) => ({ path, remove: true });

function commit(token, ...writes) {
  return call(token, `${URL_ROOT}:commit`, {
    writes: writes.map(({ path, data, partial, remove: gone }) => {
      const name = `${ROOT}/${path}`;
      if (gone) return { delete: name };
      const times = Object.keys(data).filter((k) => data[k] === NOW);
      return {
        update: { name, fields: fields(data) },
        ...(partial ? { updateMask: { fieldPaths: Object.keys(data).filter((k) => data[k] !== NOW) }, currentDocument: { exists: true } } : {}),
        ...(times.length ? { updateTransforms: times.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) } : {}),
      };
    }),
  });
}
const get = (token, path) => call(token, `${URL_ROOT}/${path}`, undefined, 'GET');

let failures = 0;
let checks = 0;
async function expect(allowed, label, result) {
  const { status, text } = await result;
  checks++;
  // Reading one's own missing document is allowed: 404, not 403.
  const got = status === 200 || status === 404;
  const limit = /maximum|too many|exceeded|evaluat/i.test(text) && status === 403 && allowed;
  if (got === allowed && (got || status === 403)) return;
  failures++;
  console.error(`ÉCART : ${label} — attendu ${allowed ? 'autorisé' : 'refusé'}, reçu ${status}${limit ? ' (limite)' : ''} ${text.slice(0, 300)}`);
}
const yes = (label, result) => expect(true, label, result);
const no = (label, result) => expect(false, label, result);

async function account(name) {
  const { text } = await call(null, `http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    email: `${name}@flamingo.test`, password: 'flamingo123', returnSecureToken: true,
  });
  const { idToken: token, localId: uid } = JSON.parse(text);
  if (!token) throw new Error(`Compte ${name} non créé : ${text}`);
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  return { name, token, uid, email: claims.email, session: `${uid}_${claims.auth_time}` };
}

async function wipe() {
  await call(BYPASS, `http://${FIRESTORE}/emulator/v1/${ROOT}`, undefined, 'DELETE');
  await call(BYPASS, `http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, undefined, 'DELETE');
}

await wipe();
const now = new Date();
const [owner, admin, manager, waiter, cook, barman, stranger, legacy, blocked] = await Promise.all(
  ['proprietaire', 'admin', 'responsable', 'serveur', 'cuisine', 'barman', 'inconnu', 'ancien', 'bloque'].map(account));

const staff = (category, extra = {}) => ({ fullName: category, category, dailyWage: 45, ...extra });
const order = (extra = {}) => ({
  server_id: 's1', server_name: 'Karim', table_number: 'Table 1', status: 'pending',
  items: [{ name: 'Brik', quantity: 1 }], total_price: 80, created_at: now, updated_at: now, ...extra,
});
const paid = (extra = {}) => ({ status: 'paid', paidAt: now, grandTotal: 80, ...extra });
const reservation = (extra = {}) => ({
  firstName: 'Leila', lastName: 'Haddad', phone: '21600000', adults: 2, children: 0, positionType: 'Table',
  positionNumber: '1', status: 'confirmed', createdAt: now, updatedAt: now, ...extra,
});
const sale = (extra = {}) => ({ productName: 'Brik', quantity: 1, totalPrice: 10, date: '2026-01-01', ...extra });
const request = (who, extra = {}) => ({
  uid: who.uid, name: 'Nom', email: who.email, emailVerified: false, platform: 'android', requestedAt: NOW, ...extra,
});
const audit = (who) => ({ userId: who.uid, action: 'order.pay', collection: 'table_orders', timestamp: now, platform: 'web' });

const setup = await commit(BYPASS,
  set(`owners/${owner.uid}`, { createdAt: now }),
  set(`admin/${admin.uid}`, { createdAt: now }),
  set(`workers/${manager.uid}`, staff('Responsable', { role: 'responsable' })),
  set(`workers/${waiter.uid}`, staff('Serveur', { role: 'serveur' })),
  set(`workers/${cook.uid}`, staff('Cuisinier', { role: 'cuisinier' })),
  set(`workers/${barman.uid}`, staff('Barman', { role: 'barman' })),
  set(`workers/${legacy.uid}`, staff('Serveur')),
  set(`workers/${blocked.uid}`, staff('Serveur', { role: 'serveur' })),
  set(`blocked_users/${blocked.uid}`, { blockedAt: now }),
  ...['a', 'b', 'c', 'd', 'e'].map((id) => set(`table_orders/${id}`, order())),
  set('table_orders/paid', order(paid())),
  ...['r1', 'r2', 'r3'].map((id) => set(`reservations/${id}`, reservation())),
  set('reservations/paid', reservation({ paidAt: now, grandTotal: 80 })),
  set('settings/app_config', { total_tables_count: 10 }),
  set('positions/p1', { type: 'Table', count: 1, price: 15, childPrice: 8 }));
if (setup.status !== 200) throw new Error(setup.text);

// ── Someone who created an account alone, or an old staff record without role ──
for (const who of [stranger, legacy]) {
  const { token, name } = who;
  for (const path of ['table_orders', 'table_orders/a', 'reservations', 'reservations/r1', 'workers', 'settings/app_config',
    'positions', 'menu_items', 'sales', 'owners', 'access_requests', 'devices', 'audit_logs']) {
    await no(`${name} lit ${path}`, get(token, path));
  }
  await no(`${name} crée une commande`, commit(token, set('table_orders/x', order())));
  await no(`${name} encaisse`, commit(token, update('table_orders/a', paid({ grandTotal: 0 }))));
  await no(`${name} crée une vente`, commit(token, set('sales/x', sale())));
  await no(`${name} se nomme propriétaire`, commit(token, set(`owners/${who.uid}`, { a: 1 })));
  await no(`${name} se nomme administrateur`, commit(token, set(`admin/${who.uid}`, { a: 1 })));
  await no(`${name} se donne un rôle`, commit(token, set(`workers/${who.uid}`, staff('Serveur', { role: 'admin' }))));
  await yes(`${name} cherche son rôle`, get(token, `owners/${who.uid}`));
  await yes(`${name} cherche son rôle (admin)`, get(token, `admin/${who.uid}`));
  await yes(`${name} cherche sa fiche`, get(token, `workers/${who.uid}`));
  await no(`${name} demande avec une autre adresse`, commit(token, set(`access_requests/${who.uid}`, request(who, { email: 'autre@flamingo.test' }))));
  await no(`${name} demande avec un rôle`, commit(token, set(`access_requests/${who.uid}`, request(who, { role: 'admin' }))));
  await no(`${name} demande pour un autre`, commit(token, set(`access_requests/${waiter.uid}`, request(who))));
  await yes(`${name} demande l'accès`, commit(token, set(`access_requests/${who.uid}`, request(who))));
  await yes(`${name} redemande l'accès`, commit(token, set(`access_requests/${who.uid}`, request(who))));
}
await no('sans connexion : commandes', get(null, 'table_orders'));

// ── The owner accepts; an administrator cannot ──
const accept = (role, category) => [
  remove(`admin/${stranger.uid}`),
  set(`workers/${stranger.uid}`, staff(category, { role, uid: stranger.uid, dailyWage: 0, createdAt: NOW, updatedAt: NOW })),
  remove(`access_requests/${stranger.uid}`),
];
await no('admin voit les demandes', get(admin.token, 'access_requests'));
await no('admin accepte une demande', commit(admin.token, ...accept('serveur', 'Serveur')));
await no('admin nomme un administrateur', commit(admin.token, set(`admin/${stranger.uid}`, { a: 1 })));
await no('admin crée une fiche avec rôle', commit(admin.token, set('workers/n1', staff('Serveur', { role: 'serveur' }))));
await yes('admin crée une fiche sans rôle', commit(admin.token, set('workers/n1', staff('Serveur'))));
await no('admin ajoute un rôle à une fiche', commit(admin.token, update('workers/n1', { role: 'serveur' })));
await no('admin change un rôle', commit(admin.token, update(`workers/${waiter.uid}`, { role: 'responsable' })));
await yes('admin change un salaire', commit(admin.token, update(`workers/${waiter.uid}`, { dailyWage: 50 })));
await yes('propriétaire voit les demandes', get(owner.token, 'access_requests'));
await yes('propriétaire accepte et donne un rôle', commit(owner.token, ...accept('serveur', 'Serveur')));
await yes('la personne acceptée lit les commandes', get(stranger.token, 'table_orders'));
await yes('propriétaire donne un rôle à une ancienne fiche', commit(owner.token, update(`workers/${legacy.uid}`, { role: 'serveur' })));
await yes('propriétaire nomme un administrateur', commit(owner.token, set(`admin/${stranger.uid}`, { grantedAt: NOW })));
await yes('le nouvel administrateur lit le personnel', get(stranger.token, 'workers'));
await yes("propriétaire retire l'administrateur", commit(owner.token, remove(`admin/${stranger.uid}`)));
await no('propriétaire ajouté depuis une application', commit(owner.token, set(`owners/${stranger.uid}`, { a: 1 })));
await yes('propriétaire refuse et bloque', commit(owner.token, set(`blocked_users/${stranger.uid}`, { blockedAt: NOW })));
await no('la personne bloquée lit les commandes', get(stranger.token, 'table_orders'));
await no('la personne bloquée redemande', commit(stranger.token, set(`access_requests/${stranger.uid}`, request(stranger))));
await no('un compte désactivé lit les commandes', get(blocked.token, 'table_orders'));

// ── Orders, payments and sales ──
for (const who of [owner, admin, manager, waiter, cook, barman]) {
  await yes(`${who.name} lit les commandes`, get(who.token, 'table_orders'));
  await yes(`${who.name} lit les réglages`, get(who.token, 'settings/app_config'));
  await yes(`${who.name} change l'état d'une commande`, commit(who.token, update('table_orders/a', { status: 'preparing', updated_at: now })));
  await yes(`${who.name} écrit le journal`, commit(who.token, set(`audit_logs/${who.name}`, audit(who))));
  await no(`${who.name} signe pour un autre`, commit(who.token, set(`audit_logs/x${who.name}`, audit(stranger))));
  await no(`${who.name} efface le journal`, commit(who.token, remove(`audit_logs/${who.name}`)));
}
for (const who of [waiter, cook, barman]) {
  await no(`${who.name} change une commande payée`, commit(who.token, update('table_orders/paid', { status: 'paid', grandTotal: 1 })));
  await no(`${who.name} annule un paiement`, commit(who.token, update('table_orders/paid', { status: 'ready', paidAt: null, voidedAt: now })));
  await no(`${who.name} change une réservation payée`, commit(who.token, update('reservations/paid', { paidAt: null, grandTotal: null })));
  await no(`${who.name} crée une vente négative`, commit(who.token, set('sales/neg', sale({ totalPrice: -9999 }))));
  await no(`${who.name} lit le personnel`, get(who.token, 'workers'));
  await no(`${who.name} lit le journal`, get(who.token, 'audit_logs'));
  await no(`${who.name} supprime une commande`, commit(who.token, remove('table_orders/a')));
  await yes(`${who.name} note une arrivée`, commit(who.token, update('reservations/r3', { status: 'confirmed', checkIn: now, updatedAt: now })));
}
await no('cuisine encaisse', commit(cook.token, update('table_orders/b', paid())));
await no('serveur encaisse sans montant', commit(waiter.token, update('table_orders/b', { status: 'paid' })));
await no('serveur encaisse un montant négatif', commit(waiter.token, update('table_orders/b', paid({ grandTotal: -1 }))));
await yes('serveur crée une commande', commit(waiter.token, set('table_orders/n', order())));
await yes('responsable annule un paiement', commit(manager.token,
  update('table_orders/paid', { status: 'ready', paidAt: null, voidedAt: now, updated_at: now }),
  update('reservations/paid', { paidAt: null, grandTotal: null })));

// ── A whole payment in one batch, the heaviest request, with the version switch on ──
const payment = (id, reservationId) => [
  update(`table_orders/${id}`, paid({ discountPercent: 10, discountAmount: 8, remarque: '', updated_at: now })),
  update(`reservations/${reservationId}`, { paidAt: now, grandTotal: 80 }),
  ...Array.from({ length: 11 }, (_, i) => set(`sales/${id}${i}`, sale({ source: 'table_payment' }))),
  set(`sales/${id}-ajustement`, sale({ productId: 'table-adjustment', source: 'table_adjustment', totalPrice: -8 })),
];
const walkIn = (id) => [
  set(`table_orders/${id}`, order(paid({ source: 'walkin', server_id: '' }))),
  ...Array.from({ length: 12 }, (_, i) => set(`sales/${id}${i}`, sale({ source: 'walkin_payment' }))),
  set(`sales/${id}-ajustement`, sale({ productId: 'table-adjustment', source: 'table_adjustment', totalPrice: -8 })),
];
const session = (who, platform, build) => commit(who.token, set(`app_sessions/${who.session}`, { uid: who.uid, platform, build, at: NOW }));
await yes('propriétaire refuse les anciennes versions', commit(owner.token,
  set('app_access/mobile', { enabled: true, android: 4, ios: 3, updatedAt: NOW })));
await yes('version minimum lue sans être connecté', get(null, 'app_access/mobile'));
await no('version minimum changée sans être connecté', commit(null, set('app_access/mobile', { enabled: false, android: 1, ios: 1, updatedAt: NOW })));
await no('version minimum changée par un admin', commit(admin.token, set('app_access/mobile', { enabled: false, android: 1, ios: 1, updatedAt: NOW })));
await no('propriétaire sans version enregistrée', get(owner.token, 'table_orders'));
await no('admin sans version enregistrée', get(admin.token, 'table_orders'));
await yes('propriétaire avec une ancienne version', session(owner, 'android', 3));
await no('propriétaire avec une ancienne version lit les commandes', get(owner.token, 'table_orders'));
await yes('propriétaire bloqué change quand même le réglage', commit(owner.token,
  set('app_access/mobile', { enabled: true, android: 4, ios: 3, updatedAt: NOW })));
await yes('propriétaire sur le site', session(owner, 'web', 0));
await yes('propriétaire sur le site lit les commandes', get(owner.token, 'table_orders'));
await yes('admin avec une ancienne version', session(admin, 'android', 3));
await no('admin avec une ancienne version lit les commandes', get(admin.token, 'table_orders'));
await no('ancienne application sans version', get(waiter.token, 'table_orders'));
await yes('ancienne version enregistrée', session(waiter, 'android', 3));
await no('ancienne version lit les commandes', get(waiter.token, 'table_orders'));
await yes('nouvelle version enregistrée', session(waiter, 'ios', 3));
await yes('responsable sur Android', session(manager, 'android', 4));
await yes('admin sur le site', session(admin, 'web', 0));
await yes('serveur : paiement de 14 écritures', commit(waiter.token, ...payment('b', 'r1')));
await yes('serveur : client sans réservation', commit(waiter.token, ...walkIn('w1')));
await yes('responsable : paiement de 14 écritures', commit(manager.token, ...payment('c', 'r2')));
await yes('responsable : client sans réservation', commit(manager.token, ...walkIn('w2')));
await yes('admin : paiement de 14 écritures', commit(admin.token, ...payment('d', 'r3')));
await yes('propriétaire : client sans réservation', commit(owner.token, ...walkIn('w3')));

// ── Staff attendance and money: administrators ──
const money = { workerId: waiter.uid, amount: 20, date: '2026-01-01', timestamp: 1, createdAt: now, updatedAt: now };
const presence = [
  set(`attendance/${waiter.uid}_2026-01-01`, { workerId: waiter.uid, date: '2026-01-01', status: 'present' }),
  set(`workers/${waiter.uid}/attendance_months/2026-01`, { workerId: waiter.uid, month: '2026-01', days: { '01': 'present' }, updatedAt: now }),
  update(`workers/${waiter.uid}`, { currentPresence: 'present', lastPresenceDate: '2026-01-01', updatedAt: now }),
];
await yes('admin note une présence', commit(admin.token, ...presence));
await no('serveur note une présence', commit(waiter.token, ...presence));
await yes('admin verse une avance', commit(admin.token, set('advances/a1', money), update(`workers/${waiter.uid}`, { totalAdvances: 20 })));
await no('responsable verse une avance', commit(manager.token, set('advances/a2', money)));
await no('admin voit les appareils', get(admin.token, 'devices'));
await yes('propriétaire voit les appareils', get(owner.token, 'devices'));

// ── Ingredients and shopping: managers note, administrators pay ──
const day = '2026-07-01';
const ingredient = { name: 'Felfel', section: 'khodhar', unit: 'kg', price: 3, portion: 0.5, portionGuests: 4, minimum: 1, counted: 0, countedDay: day, countedAt: now };
const shopping = (who, more = {}) => ({
  date: day, lines: [{ ingredientId: 'i1', name: 'Felfel', section: 'khodhar', unit: 'kg', quantity: 5, price: 3 }],
  expected: 15, paid: 16, paidBy: { khodhar: 16 }, note: '', addedBy: 'x', addedByUid: who.uid, createdAt: NOW, ...more,
});
const later = new Date(Date.now() + 60_000);
const settle = (who, id) => [
  set(`purchase_payments/${id}`, { amount: 16, purchases: 1, from: day, to: day, through: later, paidBy: 'x', paidByUid: who.uid, createdAt: NOW }),
  set('settings/purchases', { paidThrough: later }),
];
await yes('responsable ajoute un ingrédient', commit(manager.token, set('ingredients/i1', ingredient)));
await no('ingrédient avec un prix négatif', commit(manager.token, set('ingredients/i2', { ...ingredient, price: -1 })));
await no('ingrédient sans catégorie connue', commit(manager.token, set('ingredients/i2', { ...ingredient, section: 'x' })));
await no('serveur ajoute un ingrédient', commit(waiter.token, set('ingredients/i3', ingredient)));
await no('serveur lit les achats', get(waiter.token, 'purchases'));
await no('responsable supprime un ingrédient', commit(manager.token, remove('ingredients/i1')));
await yes('responsable note un achat', commit(manager.token, set('purchases/p1', shopping(manager))));
await no("achat au nom d'une autre personne", commit(manager.token, set('purchases/p2', shopping(admin))));
await no('achat antidaté', commit(manager.token, set('purchases/p3', shopping(manager, { createdAt: now }))));
await no('achat sans montant', commit(manager.token, set('purchases/p4', shopping(manager, { paid: 0 }))));
await no('serveur note un achat', commit(waiter.token, set('purchases/p5', shopping(waiter))));
await yes('responsable corrige un achat pas encore payé', commit(manager.token, update('purchases/p1', { paid: 17 })));
await no("responsable change la date d'enregistrement", commit(manager.token, update('purchases/p1', { createdAt: later })));
await no('responsable supprime un achat', commit(manager.token, remove('purchases/p1')));
await no('responsable paie les achats', commit(manager.token, ...settle(manager, 'pp1')));
await yes('admin paie les achats', commit(admin.token, ...settle(admin, 'pp2')));
await no('responsable change un achat payé', commit(manager.token, update('purchases/p1', { paid: 5 })));
await no('admin supprime un achat payé', commit(admin.token, remove('purchases/p1')));
await no('admin efface un paiement', commit(admin.token, remove('purchase_payments/pp2')));

// ── Menu linked to the stock ──
const linked = { links: { 'm-1': { productId: 'x1', portions: 1 } }, rest: {}, through: now };
await yes('responsable relie le menu au stock', commit(manager.token, set('stock_links/menu', linked)));
await yes('serveur lit les liens', get(waiter.token, 'stock_links/menu'));
await no('serveur change les liens', commit(waiter.token, set('stock_links/menu', linked)));
await no('liens sans date', commit(manager.token, set('stock_links/menu', { links: {}, rest: {} })));
await no('autre document de liens', commit(manager.token, set('stock_links/x', linked)));

// ── Menu: most items have no description ──
await yes('admin crée un article', commit(admin.token, set('menu_items/m1', { name: 'Loup', category_id: 'c1', price: 48, is_available: true })));
await yes('responsable change le prix', commit(manager.token, update('menu_items/m1', { price: 50, updatedAt: now })));
await yes('responsable crée un article', commit(manager.token, set('menu_items/m2', { name: 'Thé', category_id: 'c1', price: 6, available: true, createdAt: now })));
await no('prix négatif', commit(manager.token, update('menu_items/m1', { price: -1 })));
await no('description qui n est pas un texte', commit(manager.token, update('menu_items/m1', { description: 5 })));
await no('serveur change le prix', commit(waiter.token, update('menu_items/m1', { price: 1 })));
await yes('responsable crée une catégorie', commit(manager.token, set('menu_categories/c1', { name: 'Plats', display_order: 1 })));
await no('catégorie sans nom', commit(manager.token, set('menu_categories/c2', { name: '' })));

// ── Photos ──
const photo = { data: 'data:image/jpeg;base64,AAAA', updatedAt: NOW };
await yes('responsable met une photo', commit(manager.token, set('photos/menu_m1', photo)));
await yes('grande photo', commit(manager.token, set('photos/menu_m2', { ...photo, data: `data:image/jpeg;base64,${'A'.repeat(90_000)}` })));
await yes('serveur voit les photos', get(waiter.token, 'photos/menu_m1'));
await no('serveur met une photo', commit(waiter.token, set('photos/menu_m1', photo)));
await no('photo trop lourde', commit(manager.token, set('photos/menu_m1', { ...photo, data: `data:image/jpeg;base64,${'A'.repeat(120_000)}` })));
await no('autre chose qu une photo', commit(manager.token, set('photos/menu_m1', { ...photo, data: 'data:text/html,x' })));
await yes('responsable retire une photo', commit(manager.token, remove('photos/menu_m1')));

// ── Page for clients ──
const showcase = { published: false, title: 'Flamingo', packages: [], photos: [] };
await yes('admin lit la page avant sa création', get(admin.token, 'public_site/page'));
await yes('admin prépare la page', commit(admin.token, set('public_site/page', showcase)));
await no('un client lit la page cachée', get(null, 'public_site/page'));
await yes('admin relit la page cachée', get(admin.token, 'public_site/page'));
await no('responsable change la page', commit(manager.token, set('public_site/page', { ...showcase, published: true })));
await no('un client change la page', commit(null, set('public_site/page', { ...showcase, published: true })));
await yes('admin publie la page', commit(admin.token, set('public_site/page', { ...showcase, published: true })));
await yes('un client lit la page publiée', get(null, 'public_site/page'));
await yes('admin ajoute une photo du club', commit(admin.token, set('public_photos/a', photo)));
await yes('un client voit la photo', get(null, 'public_photos/a'));
await no('un client ajoute une photo', commit(null, set('public_photos/b', photo)));
await no('un client lit le menu interne', get(null, 'menu_items'));
await no('un client lit les réservations', get(null, 'reservations'));

await wipe();
console.log(`${checks - failures}/${checks} vérifications des règles conformes.`);
process.exit(failures ? 1 : 0);
