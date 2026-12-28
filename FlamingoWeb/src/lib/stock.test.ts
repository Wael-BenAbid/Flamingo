import { increment } from 'firebase/firestore';
import { describe, expect, it, vi } from 'vitest';
import { moveStock, stockState, stockValue, timesPrice, withOrders } from './stock';

vi.unmock('firebase/firestore');

describe('stock', () => {
  it('tells what has to be bought again', () => {
    expect(stockState({ id: 'a', stockQuantity: 25, minStock: 24 })).toBe('ok');
    expect(stockState({ id: 'a', stockQuantity: 24, minStock: 24 })).toBe('low');
    expect(stockState({ id: 'a', stockQuantity: 0, minStock: 0 })).toBe('critical');
    expect(stockState({ id: 'a', quantity: 3, minimumStock: 5 })).toBe('low');
  });

  it('writes the difference, so two sales at the same time both count', () => {
    const change = moveStock({ id: 'a', stockQuantity: 10 }, -2);
    expect(Object.keys(change)).toEqual(['stockQuantity']);
    expect(increment(-2).isEqual(change.stockQuantity as ReturnType<typeof increment>)).toBe(true);
  });

  it('keeps the older field of the phones in step', () => {
    expect(moveStock({ id: 'a', stockQuantity: 2, quantity: 20 }, -2)).toMatchObject({ quantity: 0 });
    expect(moveStock({ id: 'a', quantity: 5 }, 1)).toEqual({ stockQuantity: 6, quantity: 6 });
  });

  it('deducts the orders, and still writes the quantity the person sees', () => {
    const by = (n: number, change: ReturnType<typeof moveStock>) => increment(n).isEqual(change.stockQuantity as ReturnType<typeof increment>);
    const coke = withOrders({ id: 'a', stockQuantity: 10, quantity: 10 }, 3);
    expect(coke.stockQuantity).toBe(7);
    expect(by(24, moveStock(coke, 24))).toBe(true);
    expect(moveStock(coke, 24).quantity).toBe(34);
    // 5 ordered while only 2 were recorded: 24 arrive, 24 must be shown.
    const short = withOrders({ id: 'a', stockQuantity: 2 }, 5);
    expect(short.stockQuantity).toBe(0);
    expect(by(27, moveStock(short, 24))).toBe(true);
  });

  it('adds up money without rounding noise', () => {
    expect(timesPrice(0.1, 3)).toBe(0.3);
    expect(timesPrice(undefined, 3)).toBe(0);
    expect(stockValue([{ id: 'a', stockQuantity: 48, buyPrice: 0.8 }, { id: 'b', stockQuantity: 2, buyPrice: 38 }])).toBeCloseTo(114.4, 6);
  });
});
