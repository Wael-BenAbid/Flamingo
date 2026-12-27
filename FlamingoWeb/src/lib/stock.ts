import { increment } from 'firebase/firestore';
import { stockLevel, type StockItem } from './alerts';
import { dtToMillimes, millimesToDt, multiplyMillimes } from './money';

/** Collection `inventory`. Quantities are whole numbers, as on the phones. */
export interface Product extends StockItem {
  category?: string;
  buyPrice?: number;
  sellPrice?: number;
}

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
export function moveStock(product: StockItem, by: number) {
  const next = Math.max(0, stockLevel(product).left + by);
  return {
    stockQuantity: product.stockQuantity === undefined ? next : increment(by),
    ...(product.quantity === undefined ? {} : { quantity: next }),
  };
}

export const timesPrice = (price: number | undefined, quantity: number) =>
  millimesToDt(multiplyMillimes(dtToMillimes(price ?? 0), quantity));

/** What the stock cost to buy. */
export const stockValue = (products: Product[]) =>
  products.reduce((sum, product) => sum + timesPrice(product.buyPrice, stockLevel(product).left), 0);
