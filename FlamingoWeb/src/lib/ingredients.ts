import type { Timestamp } from 'firebase/firestore';
import { addMillimes, dtToMillimes, millimesToDt } from './money';
import { peopleIn, stateOf, type Reservation } from './reservations';

/**
 * Collection `ingredients`: what the kitchen buys by weight. Kept apart from `inventory`, whose
 * quantities are whole numbers on the phones.
 * What is left is never written: it is worked out from the last count, so nobody has to correct it
 * when a reservation or a purchase changes.
 */
export const SECTIONS = [
  { id: 'khodhar', name: 'Khodhar', about: 'légumes et fruits' },
  { id: 'hanout', name: 'Hanout', about: 'épicerie' },
  { id: 'hout', name: 'Hout', about: 'poisson' },
  { id: 'autres', name: 'Autres', about: 'viande, pain, charbon…' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

/** The shop it comes from; anything unknown goes with « Autres ». */
export const sectionOf = ({ section }: { section?: string }): SectionId => SECTIONS.find(({ id }) => id === section)?.id ?? 'autres';

/** A list cut by shop, empty ones left out. */
export const bySection = <T extends { section?: string }>(items: T[]) =>
  SECTIONS.map((section) => ({ ...section, items: items.filter((item) => sectionOf(item) === section.id) })).filter(({ items: found }) => found.length > 0);

export interface Ingredient {
  id: string;
  name: string;
  section: SectionId;
  unit: string;
  /** Usual price of one unit, in dinars. */
  price: number;
  /** "0,5 kg for 4 clients". 0: not worked out from the clients. */
  portion: number;
  portionGuests: number;
  minimum: number;
  /** What was really there on the morning of `countedDay`. */
  counted: number;
  countedDay: string;
  countedAt: Timestamp | null;
}

export interface PurchaseLine {
  ingredientId: string;
  name: string;
  section: SectionId;
  unit: string;
  quantity: number;
  price: number;
}

/** Collection `purchases`: one round of shopping. */
export interface Purchase {
  id: string;
  /** "yyyy-MM-dd" */
  date: string;
  lines: PurchaseLine[];
  /** At the usual prices. */
  expected: number;
  /** What was really paid: in all, and to each shop. */
  paid: number;
  paidBy: Partial<Record<SectionId, number>>;
  note?: string;
  addedBy?: string;
  addedByUid?: string;
  createdAt: Timestamp | null;
}

export const UNITS = ['kg', 'L', 'pièce', 'botte', 'paquet', 'caisse'];

/** 0.1 + 0.2 must read 0,3. */
const tidy = (quantity: number) => Math.round(quantity * 1000) / 1000;

/** "2,5 kg", "6 bottes" */
export const quantityText = (quantity: number, unit: string) =>
  `${quantity.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${unit}${unit.length > 2 && quantity >= 2 ? 's' : ''}`;

export const lineTotal = ({ price, quantity }: Pick<PurchaseLine, 'price' | 'quantity'>) =>
  millimesToDt(Math.round(dtToMillimes(price) * quantity));

export const expectedTotal = (lines: Pick<PurchaseLine, 'price' | 'quantity'>[]) =>
  millimesToDt(addMillimes(...lines.map((line) => dtToMillimes(lineTotal(line)))));

export const paidTotal = (purchases: Pick<Purchase, 'paid'>[]) =>
  millimesToDt(addMillimes(...purchases.map(({ paid }) => dtToMillimes(paid))));

/** The day's shopping, shop by shop: what was bought and paid. */
export const shoppingBySection = (purchases: Purchase[]) =>
  bySection(purchases.flatMap(({ lines }) => lines)).map(({ items, ...section }) => {
    const quantities = new Map<string, { name: string; unit: string; quantity: number }>();
    for (const { ingredientId, name, unit, quantity } of items) {
      quantities.set(ingredientId, { name, unit, quantity: tidy((quantities.get(ingredientId)?.quantity ?? 0) + quantity) });
    }
    return { ...section, items: [...quantities.values()], paid: paidTotal(purchases.map((p) => ({ paid: p.paidBy?.[section.id] ?? 0 }))) };
  });

export const difference = ({ paid, expected }: Pick<Purchase, 'paid' | 'expected'>) =>
  millimesToDt(dtToMillimes(paid) - dtToMillimes(expected));

export const perGuest = ({ portion, portionGuests }: Pick<Ingredient, 'portion' | 'portionGuests'>) =>
  portion > 0 && portionGuests > 0 ? portion / portionGuests : 0;

interface WalkIn { source?: string; date?: string; adults?: number; children?: number }

/** Clients who really came, by day: reservations that arrived, and those who came without one. */
export function guestsByDay(reservations: Reservation[], walkIns: WalkIn[]) {
  const days = new Map<string, number>();
  const add = (day: string | undefined, people: number) => { if (day && people) days.set(day, (days.get(day) ?? 0) + people); };
  for (const r of reservations) if (stateOf(r).value === 'confirmed') add(r.date, peopleIn([r]));
  for (const w of walkIns) if (w.source === 'walkin_entry') add(w.date, (w.adults || 0) + (w.children || 0));
  return days;
}

/** Counted in the morning, plus what was bought since, minus what the clients ate since that day. */
export function estimate(ingredient: Ingredient, purchases: Purchase[], guests: Map<string, number>, today: string) {
  const since = ingredient.countedAt?.toMillis() ?? Infinity;
  const bought = purchases
    .filter(({ createdAt }) => (createdAt?.toMillis() ?? Date.now()) > since)
    .flatMap(({ lines }) => lines)
    .reduce((sum, line) => sum + (line.ingredientId === ingredient.id ? line.quantity : 0), 0);
  let people = 0;
  for (const [day, count] of guests) if (day >= ingredient.countedDay && day <= today) people += count;
  const eaten = tidy(people * perGuest(ingredient));
  const left = Math.max(0, tidy(ingredient.counted + bought - eaten));
  return { left, bought: tidy(bought), eaten, people, low: left <= ingredient.minimum };
}
