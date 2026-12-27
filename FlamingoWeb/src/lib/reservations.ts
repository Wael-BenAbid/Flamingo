import { Check, Clock, UserX, X, type LucideIcon } from 'lucide-react';
import { normalizeKey } from './menu';
import { plural } from './utils';

export type ReservationStatus = 'pending' | 'confirmed' | 'absent' | 'cancelled';

export interface Reservation {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  adults: number;
  children: number;
  /** "yyyy-MM-dd" */
  date: string;
  /** "HH:mm" */
  time: string;
  positionType: string;
  positionNumber?: string | null;
  /** Older records may also hold "checked-in". */
  status: ReservationStatus | 'checked-in';
  notes?: string;
  totalPrice?: number;
}

/** A kind of place (Transat, Cabane…) and how many there are. Collection `positions`. */
export interface Area {
  id: string;
  type: string;
  count: number;
  price?: number;
  childPrice?: number;
  display_order?: number;
}

export interface ReservationState {
  value: ReservationStatus;
  label: string;
  /** The same for several clients. */
  many: string;
  icon: LucideIcon;
  chip: string;
  dot: string;
}

/** Every app writes "confirmed" once the client has come. */
export const RESERVATION_STATES: ReservationState[] = [
  { value: 'pending', label: 'En attente', many: 'En attente', icon: Clock, chip: 'bg-warning-soft text-warning-ink', dot: 'bg-warning' },
  { value: 'confirmed', label: 'Arrivé', many: 'Arrivés', icon: Check, chip: 'bg-success-soft text-success-ink', dot: 'bg-success' },
  { value: 'absent', label: 'Absent', many: 'Absents', icon: UserX, chip: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground/60' },
  { value: 'cancelled', label: 'Annulé', many: 'Annulés', icon: X, chip: 'bg-error-soft text-error-ink', dot: 'bg-error' },
];

export const stateOf = (reservation: Pick<Reservation, 'status'>): ReservationState => {
  const status = reservation.status === 'checked-in' ? 'confirmed' : reservation.status;
  return RESERVATION_STATES.find((state) => state.value === status) ?? RESERVATION_STATES[0];
};

const hasCome = (reservation?: Reservation) => !!reservation && stateOf(reservation).value === 'confirmed';
/** Still expected, or already here. */
export const isExpected = (reservation: Reservation) => ['pending', 'confirmed'].includes(stateOf(reservation).value);

export const clientName = (r: Pick<Reservation, 'firstName' | 'lastName'>) =>
  `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || 'Client sans nom';

/** "2 adultes, 1 enfant" */
export const partyText = (r: Pick<Reservation, 'adults' | 'children'>) =>
  [plural(r.adults || 0, 'adulte'), r.children > 0 && plural(r.children, 'enfant')].filter(Boolean).join(', ');

const sameArea = (a?: string, b?: string) => normalizeKey(a ?? '') === normalizeKey(b ?? '');

export const areaOf = (areas: Area[], type?: string) => areas.find((area) => sameArea(area.type, type));

export const sortAreas = (areas: Area[]) =>
  areas
    .filter((area) => area.type?.trim())
    .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99) || a.type.localeCompare(b.type, 'fr'));

export const peopleIn = (reservations: Pick<Reservation, 'adults' | 'children'>[]) =>
  reservations.reduce((sum, r) => sum + (r.adults || 0) + (r.children || 0), 0);

/** Price of the entry: the one written on the reservation, else the one of the area. Null without a price. */
export function entryPrice(
  r: Pick<Reservation, 'adults' | 'children' | 'positionType' | 'totalPrice'>,
  areas: Area[],
): number | null {
  if (typeof r.totalPrice === 'number' && r.totalPrice > 0) return r.totalPrice;
  const area = areaOf(areas, r.positionType);
  const adult = area?.price ?? 0;
  return (r.adults || 0) * adult + (r.children || 0) * (area?.childPrice ?? Math.round(adult * 0.5)) || null;
}

export const placeNumbers = (area?: Area) => Array.from({ length: area?.count ?? 0 }, (_, i) => String(i + 1));

/** Who holds each place of an area on a day. Someone who has come goes before someone expected. */
export function placeHolders(reservations: Reservation[], { date, type, except }: { date: string; type: string; except?: string }) {
  const holders = new Map<string, Reservation>();
  for (const reservation of reservations) {
    const number = reservation.positionNumber?.trim();
    if (!number || reservation.id === except || reservation.date !== date) continue;
    if (!sameArea(reservation.positionType, type) || !isExpected(reservation)) continue;
    if (!holders.has(number) || hasCome(reservation)) holders.set(number, reservation);
  }
  return holders;
}

/** A client who arrives may take a place booked by someone who has not come yet, not one in use. */
export const inUse = (holders: Map<string, Reservation>, number: string) => hasCome(holders.get(number));

/** Place offered at the arrival: the one the client booked, else one that nobody booked, else one not in use. */
export function suggestPlace(area: Area | undefined, holders: Map<string, Reservation>, booked?: string | null): string {
  const numbers = placeNumbers(area);
  const wanted = booked?.trim() ?? '';
  if (numbers.includes(wanted) && !inUse(holders, wanted)) return wanted;
  return numbers.find((number) => !holders.has(number)) ?? numbers.find((number) => !inUse(holders, number)) ?? '';
}

export const cleanPhone = (value: string) => value.replace(/[\s\-().]/g, '');

/** Tunisia, France, Italy, Algeria, Libya. */
const PHONE =
  /^((\+|00)216[2459]\d{7}|[2459]\d{7}|(\+|00)33[1-9]\d{8}|0[1-9]\d{8}|(\+|00)39\d{8,11}|(\+|00)213[5-7]\d{8}|0[5-7]\d{8}|(\+|00)218[29]\d{8}|0[29]\d{8})$/;

export const isPhone = (value: string) => PHONE.test(cleanPhone(value));

/** By name without accents, or by at least three digits of the phone number. */
export function matchesClient(r: Reservation, search: string) {
  const digits = search.replace(/\D/g, '');
  return normalizeKey(clientName(r)).includes(normalizeKey(search) || '\0')
    || (digits.length >= 3 && (r.phone ?? '').replace(/\D/g, '').includes(digits));
}
