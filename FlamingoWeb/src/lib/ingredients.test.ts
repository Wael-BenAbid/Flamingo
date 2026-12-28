import type { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import { difference, estimate, expectedTotal, guestsByDay, paidTotal, shoppingBySection, type Ingredient, type Purchase } from './ingredients';
import type { Reservation } from './reservations';

const at = (iso: string) => ({ toMillis: () => new Date(iso).getTime() }) as Timestamp;
const fruit: Ingredient = {
  id: 'f', name: 'Fruits', section: 'khodhar', unit: 'kg', price: 3.5, portion: 0.5, portionGuests: 4, minimum: 2,
  counted: 4, countedDay: '2026-07-01', countedAt: at('2026-07-01T07:00:00'),
};
const bought = (id: string, quantity: number, createdAt: string): Purchase => ({
  id, date: '2026-07-01', lines: [{ ingredientId: 'f', name: 'Fruits', section: 'khodhar', unit: 'kg', quantity, price: 3.5 }],
  expected: 0, paid: 0, paidBy: {}, createdAt: at(createdAt),
});
const party = (date: string, adults: number, children: number, status: Reservation['status']) =>
  ({ date, adults, children, status }) as Reservation;

describe('ingredients', () => {
  it('counts fractions of a kilo to the millime', () => {
    expect(expectedTotal([{ price: 3.5, quantity: 2.5 }, { price: 2, quantity: 10 }])).toBe(28.75);
    expect(paidTotal([{ paid: 0.1 }, { paid: 0.2 }])).toBe(0.3);
    expect(difference({ paid: 55, expected: 60.5 })).toBe(-5.5);
  });

  it('adds up the shopping of a day by shop', () => {
    const morning = { ...bought('a', 2.5, '2026-07-01T07:00:00'), paid: 30, paidBy: { khodhar: 10, hout: 20 } };
    morning.lines.push({ ingredientId: 'h', name: 'Dorade', section: 'hout', unit: 'kg', quantity: 1, price: 20 });
    const noon = { ...bought('b', 1, '2026-07-01T12:00:00'), paid: 4, paidBy: { khodhar: 4 } };
    expect(shoppingBySection([morning, noon]).map(({ id, paid, items }) => [id, paid, items[0].quantity])).toEqual([['khodhar', 14, 3.5], ['hout', 20, 1]]);
  });

  it('counts the clients who really came', () => {
    const days = guestsByDay(
      [party('2026-07-01', 2, 2, 'confirmed'), party('2026-07-01', 5, 0, 'pending'), party('2026-07-01', 9, 0, 'cancelled'), party('2026-07-02', 1, 0, 'checked-in')],
      [{ source: 'walkin_entry', date: '2026-07-01', adults: 3, children: 1 }, { source: 'walkin_payment', date: '2026-07-01', adults: 7 }],
    );
    expect([...days]).toEqual([['2026-07-01', 8], ['2026-07-02', 1]]);
  });

  it('works out what is left from the last count', () => {
    const purchases = [bought('before', 50, '2026-07-01T06:00:00'), bought('after', 6, '2026-07-01T09:00:00')];
    const guests = new Map([['2026-06-30', 100], ['2026-07-01', 40], ['2026-07-02', 8], ['2026-07-03', 100]]);
    // 4 + 6 − 48 clients × 0,125
    expect(estimate(fruit, purchases, guests, '2026-07-02')).toEqual({ left: 4, bought: 6, eaten: 6, people: 48, low: false });
    expect(estimate(fruit, [], guests, '2026-07-02')).toMatchObject({ left: 0, low: true });
    expect(estimate({ ...fruit, portion: 0 }, purchases, guests, '2026-07-02').left).toBe(10);
  });
});
