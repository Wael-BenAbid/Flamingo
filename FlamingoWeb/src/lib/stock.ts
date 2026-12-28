import { increment } from 'firebase/firestore';
import { stockLevel, type StockItem } from './alerts';
import { dtToMillimes, millimesToDt, multiplyMillimes } from './money';

/** Collection `inventory`. Quantities are whole numbers, as on the phones. */
export interface Product extends StockItem {
  category?: string;
  buyPrice?: number;
  sellPrice?: number;
  /** Linked to the menu: pieces ordered and not yet out of `stored`. `stockQuantity` is then what is left. */
  ordered?: number;
  stored?: Pick<StockItem, 'stockQuantity' | 'quantity'>;
}

/** The product as it is on the shelf, orders deducted. */
export const withOrders = <T extends Product>(product: T, ordered: number): T => ({
  ...product,
  ordered,
  stored: { stockQuantity: product.stockQuantity, quantity: product.quantity },
  stockQuantity: Math.max(0, stockLevel(product).left - ordered),
});

/** The same list as on the phones. */
export const PRODUCT_CATEGORIES = ['Boissons', 'Nourriture', 'Glaces', 'Produits nettoyage', 'Autres'];

export const productName = (product: Pick<Product, 'name'>) => product.name?.trim() || 'Article sans nom';
export const categoryOf = (product: Pick<Product, 'category'>) => product.category?.trim() || 'Autres';

/** What is left, against the threshold under which it has to be bought again. */
export function stockState(product: StockItem): 'ok' | 'low' | 'critical' {
  const { left, minimum } = stockLevel(product);
  return left <= 0 ? 'critical' : left <= minimum ? 'low' : 'ok';
}

/**
 * Fields to write when some comes in or goes out. Two people may do it at the same time, so the
 * difference is written, not the result. A phone reads the older field `quantity` when the
 * stock is at 0: where it exists it follows, or the phone would show a product that is gone.
 */
export function moveStock(product: Product, by: number) {
  const stored = product.stored ?? product;
  const before = stockLevel({ id: product.id, ...stored }).left;
  // More was ordered than recorded: the new quantity must be the one the person sees.
  const next = Math.max(0, stockLevel(product).left + by) + (product.ordered ?? 0);
  return {
    stockQuantity: stored.stockQuantity === undefined ? next : increment(product.ordered === undefined ? by : next - before),
    ...(stored.quantity === undefined ? {} : { quantity: next }),
  };
}

export const timesPrice = (price: number | undefined, quantity: number) =>
  millimesToDt(multiplyMillimes(dtToMillimes(price ?? 0), quantity));

/** What the stock cost to buy. */
export const stockValue = (products: Product[]) =>
  products.reduce((sum, product) => sum + timesPrice(product.buyPrice, stockLevel(product).left), 0);
