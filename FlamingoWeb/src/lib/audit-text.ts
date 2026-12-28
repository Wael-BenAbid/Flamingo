import { dtText } from './money';
import { presenceOf } from './presence';
import { normalizeRole, ROLE_LABEL } from './roles';
import { capitalize, plural } from './utils';

export type AuditKind = 'create' | 'update' | 'delete' | 'other';

export interface AuditRecord {
  action?: string;
  collection?: string;
  details?: Record<string, unknown> | null;
}

/** Codes written by the site and the Android app. */
const ACTIONS: Record<string, [AuditKind, string]> = {
  'create-reservation': ['create', 'Réservation créée'],
  'update-reservation': ['update', 'Réservation modifiée'],
  'delete-reservation': ['delete', 'Réservation supprimée'],
  'confirm-arrival': ['update', 'Arrivée confirmée'],
  'cancel-arrival': ['update', 'Réservation annulée'],
  absent: ['update', 'Client absent'],
  'status-confirmed': ['update', 'Arrivée confirmée'],
  'status-checked-in': ['update', 'Arrivée confirmée'],
  'status-pending': ['update', 'Réservation remise en attente'],
  'status-cancelled': ['update', 'Réservation annulée'],
  'status-absent': ['update', 'Client absent'],
  'create-product': ['create', 'Produit ajouté'],
  'update-product': ['update', 'Produit modifié'],
  'delete-product': ['delete', 'Produit supprimé'],
  'sale-stock': ['other', 'Vente enregistrée'],
  'link-stock': ['update', 'Stock relié au menu'],
  'create-ingredient': ['create', 'Ingrédient ajouté'],
  'update-ingredient': ['update', 'Ingrédient modifié'],
  'delete-ingredient': ['delete', 'Ingrédient supprimé'],
  'count-ingredient': ['update', 'Ingrédient compté'],
  'create-purchase': ['create', 'Achat enregistré'],
  'update-purchase': ['update', 'Achat modifié'],
  'pay-purchases': ['other', 'Achats payés'],
  'update-showcase': ['update', 'Page vitrine modifiée'],
  'create-worker': ['create', 'Travailleur ajouté'],
  'update-worker': ['update', 'Travailleur modifié'],
  'delete-worker': ['delete', 'Travailleur supprimé'],
  presence: ['other', 'Présence notée'],
  advance: ['other', 'Avance donnée'],
  penalty: ['other', 'Pénalité notée'],
  payment: ['other', 'Salaire payé'],
  'update-role': ['update', 'Rôle changé'],
  'update-access-off': ['update', 'Accès coupé'],
  'update-access-on': ['update', 'Accès rendu'],
  'accept-access': ['create', 'Accès accepté'],
  'refuse-access': ['delete', 'Accès refusé'],
};

const SECTIONS: Record<string, string> = {
  reservations: 'Réservations',
  inventory: 'Stock',
  ingredients: 'Stock',
  purchases: 'Achats',
  workers: 'Travailleurs',
  attendance: 'Présences',
  advances: 'Salaires',
  penalties: 'Salaires',
  payments: 'Salaires',
  daily_charges: 'Charges',
  public_site: 'Page vitrine',
  access_requests: 'Accès',
  blocked_users: 'Accès',
};

const METHOD: Record<string, string> = { cash: 'espèces', transfer: 'virement', check: 'chèque', card: 'carte' };

const money = (value: unknown) => dtText(Number(value) || 0);
const count = (value: unknown, word: string) => (Number(value) > 0 ? plural(Number(value), word) : '');

const day = (value: unknown, options: Intl.DateTimeFormatOptions) => {
  const date = new Date(`${String(value)}${String(value).length === 7 ? '-01' : ''}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('fr-FR', options);
};

/** How each recorded detail reads. Empty: nothing worth showing. */
const DETAILS: Record<string, (value: unknown, record: AuditRecord, nameOf: (id: string) => string | undefined) => string> = {
  workerId: (value, _, nameOf) => nameOf(String(value)) ?? '',
  date: (value) => day(value, { day: 'numeric', month: 'long' }),
  month: (value) => day(value, { month: 'long', year: 'numeric' }),
  adults: (value) => count(value, 'adulte'),
  children: (value) => count(value, 'enfant'),
  quantity: (value) => count(value, 'unité'),
  total: money,
  amount: money,
  montant: money,
  method: (value) => METHOD[String(value)] ?? String(value),
  role: (value) => ROLE_LABEL[normalizeRole(value) ?? 'none'],
  // The action already says it for a reservation.
  status: (value, record) => (record.collection === 'attendance' ? presenceOf(value)?.label.toLowerCase() ?? String(value) : ''),
};

function describeAction(action: string, collection: string): [AuditKind, string] {
  const known = ACTIONS[action];
  if (known) return known;
  if (action === 'create' && collection === 'daily_charges') return ['create', 'Charge ajoutée'];
  if (/^(create|add)/.test(action)) return ['create', 'Ajout'];
  if (/^(update|edit)/.test(action)) return ['update', 'Modification'];
  if (/^(delete|remove)/.test(action)) return ['delete', 'Suppression'];
  const words = action.replace(/[-_.]+/g, ' ').trim();
  return ['other', capitalize(words) || 'Action'];
}

/** A recorded action in words. `nameOf` gives the name of a worker from the id. */
export function describeAudit(record: AuditRecord, nameOf: (id: string) => string | undefined = () => undefined) {
  const collection = record.collection ?? '';
  const [kind, label] = describeAction((record.action ?? '').toLowerCase(), collection);
  const details = Object.entries(record.details ?? {})
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && typeof value !== 'object')
    .map(([key, value]) => (DETAILS[key] ? DETAILS[key](value, record, nameOf) : String(value)))
    .filter(Boolean)
    .join(' · ');
  return { kind, label, section: SECTIONS[collection] ?? collection, details };
}
