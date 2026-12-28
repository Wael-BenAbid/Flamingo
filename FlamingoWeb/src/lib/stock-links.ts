import type { Timestamp } from 'firebase/firestore';
import type { Product } from './stock';
import { normalizeKey } from './menu';

/**
 * Which product of the stock each menu item takes, in one document: `stock_links/menu`.
 * Orders are never copied into the stock one by one (waiters may not change it, and an order can
 * still be corrected): what was ordered since `through` is taken off when the stock is shown, and
 * once a day is over a manager's screen takes it off for good (see useStock).
 * Keep in sync with Android (util/StockLinks.kt).
 */
export interface StockLink {
  productId: string;
  /** Sales out of one piece in stock: 1 for a can, 20 for a tub of ice cream. */
  portions: number;
}

export interface StockLinks {
  links: Record<string, StockLink>;
  /** Orders before this are already out of the stock. */
  through: Timestamp;
  /** What was started at that time, as a part of one piece. */
  rest: Record<string, number>;
}

export interface OrderedItems {
  status?: string;
  items?: { item_id?: string; quantity?: number }[];
}

/** Pieces taken by orders, product by product. A piece counts once it is finished. */
export function taken({ links, rest }: Pick<StockLinks, 'links' | 'rest'>, orders: OrderedItems[]) {
  const used = new Map<string, number>(Object.entries(rest ?? {}));
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    for (const { item_id, quantity } of order.items ?? []) {
      const link = item_id ? links[item_id] : undefined;
      if (link && link.portions > 0) used.set(link.productId, (used.get(link.productId) ?? 0) + (Number(quantity) || 0) / link.portions);
    }
  }
  // 20 × 1/20 must make 1.
  return new Map([...used].map(([id, amount]) => {
    const pieces = Math.floor(amount + 1e-6);
    return [id, { pieces, rest: Math.max(0, Math.round((amount - pieces) * 1e6) / 1e6) }];
  }));
}

const words = (name: string) => normalizeKey(name).split(' ').filter(Boolean);
/** Sold by the glass or the scoop: how many must be asked. */
const SHARED = ['bac', 'pot', 'kg', 'bidon', 'carton', 'fut', 'pack'];
export const isShared = (product: Pick<Product, 'name'>) => words(product.name ?? '').some((word) => SHARED.includes(word));

/** Words that say how a product is packed, not what it is. */
const isPacking = (word: string) => /\d/.test(word) || [...SHARED, 'l', 'cl', 'bouteille', 'canette', 'boite', 'verre', 'piece'].includes(word);

/** The product a menu item looks like: "Citronnade" and "Citronnade (bouteille)". Null when unsure. */
export function suggestProduct(itemName: string, products: Product[]): Product | null {
  const wanted = words(itemName);
  if (wanted.length === 0) return null;
  const close = products.filter((product) => {
    const own = words(product.name ?? '');
    return wanted.every((word) => own.includes(word)) && own.every((word) => wanted.includes(word) || isPacking(word));
  });
  return close.length === 1 ? close[0] : null;
}
