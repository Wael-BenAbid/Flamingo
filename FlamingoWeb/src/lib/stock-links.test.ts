import { describe, expect, it } from 'vitest';
import { suggestProduct, taken } from './stock-links';

const links = { coca: { productId: 'p-coca', portions: 1 }, boule: { productId: 'p-bac', portions: 20 }, coupe: { productId: 'p-bac', portions: 5 } };

describe('stock taken by orders', () => {
  it('counts linked items, not the dishes nor the cancelled orders', () => {
    const out = taken({ links, rest: {} }, [
      { status: 'pending', items: [{ item_id: 'coca', quantity: 2 }, { item_id: 'loup', quantity: 4 }] },
      { status: 'paid', items: [{ item_id: 'coca', quantity: 1 }] },
      { status: 'cancelled', items: [{ item_id: 'coca', quantity: 9 }] },
    ]);
    expect([...out]).toEqual([['p-coca', { pieces: 3, rest: 0 }]]);
  });

  it('counts a tub once it is finished, and keeps the one started', () => {
    expect(taken({ links, rest: {} }, [{ items: [{ item_id: 'boule', quantity: 19 }] }]).get('p-bac')).toEqual({ pieces: 0, rest: 0.95 });
    // 0,95 from the days before + 1 scoop, then 2 cups of 1/5
    expect(taken({ links, rest: { 'p-bac': 0.95 } }, [{ items: [{ item_id: 'boule', quantity: 1 }, { item_id: 'coupe', quantity: 2 }] }]).get('p-bac')).toEqual({ pieces: 1, rest: 0.4 });
  });

  it('proposes a product only when there is no doubt', () => {
    const products = ['Citronnade (bouteille)', 'Coca 33cl', 'Coca Zero 33cl', 'Eau minérale 1L', 'Eau minérale 0,5L'].map((name, i) => ({ id: String(i), name }));
    expect(suggestProduct('Citronnade', products)?.id).toBe('0');
    expect(suggestProduct('coca', products)?.id).toBe('1');
    expect(suggestProduct('Coca zéro', products)?.id).toBe('2');
    expect(suggestProduct('Eau minerale 1l', products)?.id).toBe('3');
    expect(suggestProduct('Eau', products)).toBeNull();
    expect(suggestProduct('Eau minérale', products)).toBeNull();
    expect(suggestProduct('Loup grillé', products)).toBeNull();
  });
});
