import { describe, expect, it } from 'vitest';
import { entryPrice, isPhone, matchesClient, placeHolders, stateOf, suggestPlace, type Area, type Reservation } from './reservations';

const transat: Area = { id: 't', type: 'Transat', count: 3, price: 25, childPrice: 12 };
const booking = (id: string, change: Partial<Reservation> = {}): Reservation => ({
  id, firstName: 'Léïla', lastName: 'Haddad', phone: '+216 22 345 678', adults: 2, children: 1, date: '2026-07-14',
  time: '10:30', positionType: 'Transat', positionNumber: id, status: 'pending', ...change,
});
const on = (list: Reservation[], except?: string) => placeHolders(list, { date: '2026-07-14', type: 'transat', except });

describe('places', () => {
  it('ignores cancelled, absent, other days, other areas and the reservation being changed', () => {
    const holders = on([
      booking('1'), booking('2', { status: 'cancelled' }), booking('3', { status: 'absent' }),
      booking('4', { date: '2026-07-15' }), booking('5', { positionType: 'Cabane' }), booking('6'),
    ], '6');
    expect([...holders.keys()]).toEqual(['1']);
  });

  it('keeps the client who has come when two share a number', () => {
    const list = [booking('a', { positionNumber: '1', status: 'confirmed' }), booking('b', { positionNumber: '1' })];
    expect(on(list).get('1')?.id).toBe('a');
    expect(on([...list].reverse()).get('1')?.id).toBe('a');
  });

  it('offers the booked place, then a free one, then one whose client has not come', () => {
    expect(suggestPlace(transat, on([booking('1')]), '3')).toBe('3');
    expect(suggestPlace(transat, on([booking('1'), booking('3', { status: 'confirmed' })]), '3')).toBe('2');
    expect(suggestPlace(transat, on([booking('1', { status: 'checked-in' }), booking('2'), booking('3', { status: 'confirmed' })]), '3')).toBe('2');
    expect(suggestPlace(transat, on(['1', '2', '3'].map((id) => booking(id, { status: 'confirmed' }))))).toBe('');
    expect(suggestPlace(undefined, new Map())).toBe('');
  });
});

it('prices an entry', () => {
  expect(entryPrice(booking('1'), [transat])).toBe(62);
  expect(entryPrice(booking('1', { totalPrice: 40 }), [transat])).toBe(40);
  expect(entryPrice(booking('1', { children: 1 }), [{ ...transat, childPrice: undefined }])).toBe(63);
  expect(entryPrice(booking('1', { positionType: 'Inconnu' }), [transat])).toBeNull();
});

it('reads an old or unknown state', () => {
  expect(stateOf({ status: 'checked-in' }).label).toBe('Arrivé');
  expect(stateOf({ status: 'autre' as 'pending' }).value).toBe('pending');
});

it('finds a client by name without accents or by phone', () => {
  const client = booking('1');
  expect(matchesClient(client, 'leila h')).toBe(true);
  expect(matchesClient(client, '22 345')).toBe(true);
  expect(matchesClient(client, '99 999')).toBe(false);
  expect(matchesClient(client, '…')).toBe(false);
});

it('accepts the phone numbers of the neighbours', () => {
  expect(['+216 22 345 678', '22345678', '0033612345678', '+39 347 1234567'].every(isPhone)).toBe(true);
  expect(['', '123', '+216 12 345 678'].some(isPhone)).toBe(false);
});
