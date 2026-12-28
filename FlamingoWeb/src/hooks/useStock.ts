import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useServiceDay } from '@/hooks/useToday';
import { db } from '@/lib/firebase';
import { withOrders, type Product } from '@/lib/stock';
import { taken, type OrderedItems, type StockLink, type StockLinks } from '@/lib/stock-links';
import { USER_ROLES } from '../../shared/constants';

const linksDoc = () => doc(db, 'stock_links', 'menu');
const ordersBetween = (from: Timestamp, to?: Timestamp) =>
  query(collection(db, 'table_orders'), where('created_at', '>=', from), ...(to ? [where('created_at', '<', to)] : []));

/** 5 a.m.: orders of the evening before no longer change. */
const opening = (day: string) => Timestamp.fromDate(new Date(`${day}T05:00:00`));

/**
 * Takes the orders before `until` off the stock for good, then writes `next` as the new links.
 * Two screens may do it together: the second finds another `through` and stops.
 */
async function settle(known: StockLinks | null, until: Timestamp, next: StockLinks['links']) {
  const orders = known && Object.keys(known.links).length > 0
    ? (await getDocs(ordersBetween(known.through, until))).docs.map((d) => d.data() as OrderedItems)
    : [];
  await runTransaction(db, async (transaction) => {
    const now = (await transaction.get(linksDoc())).data() as StockLinks | undefined;
    if ((now?.through?.toMillis() ?? null) !== (known?.through?.toMillis() ?? null)) throw new Error('stock-changed');
    const used = known ? [...taken(known, orders)] : [];
    const products = await Promise.all(used.map(([id]) => transaction.get(doc(db, 'inventory', id))));
    const rest: Record<string, number> = {};
    used.forEach(([id, { pieces, rest: started }], i) => {
      const product = products[i].data();
      if (!product) return; // deleted since
      if (started > 0) rest[id] = started;
      if (pieces === 0) return;
      const left = Math.max(0, (product.stockQuantity ?? product.quantity ?? 0) - pieces);
      transaction.update(doc(db, 'inventory', id), {
        stockQuantity: left, ...(product.quantity === undefined ? {} : { quantity: left }), updatedAt: serverTimestamp(),
      });
    });
    transaction.set(linksDoc(), { links: next, through: until, rest, updatedAt: serverTimestamp() });
  });
}

/** The stock, less what was ordered. null while it is being read. */
export function useStock<T extends Product = Product>(enabled = true) {
  const { subscribe } = useFirestore();
  const { role } = useAuth();
  const day = useServiceDay();
  const [products, setProducts] = useState<T[] | null>(null);
  /** undefined: not read yet. null: nothing was ever linked. */
  const [links, setLinks] = useState<StockLinks | null | undefined>(undefined);
  const [orders, setOrders] = useState<{ since: number; list: OrderedItems[] } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const manages = role === USER_ROLES.ADMIN || role === USER_ROLES.RESPONSABLE;

  useEffect(() => {
    if (!enabled) return;
    const failed = () => setUnreadable(true);
    const stops = [
      subscribe<T>('inventory', setProducts, [], failed),
      onSnapshot(linksDoc(), (snapshot) => setLinks((snapshot.data() as StockLinks | undefined) ?? null), failed),
    ];
    return () => stops.forEach((stop) => stop());
  }, [subscribe, enabled]);

  const through = links?.through.toMillis() ?? null;
  const linked = Object.keys(links?.links ?? {}).length > 0;
  useEffect(() => {
    if (!enabled || !linked || through === null) return;
    return subscribe<OrderedItems>('table_orders', (list) => setOrders({ since: through, list }), [where('created_at', '>=', Timestamp.fromMillis(through))]);
  }, [subscribe, enabled, linked, through]);

  // The days that are over.
  useEffect(() => {
    if (!enabled || !manages || !links || !linked) return;
    const until = opening(day);
    if (links.through.toMillis() >= until.toMillis()) return;
    settle(links, until, links.links).catch((error) => console.warn('Stock des jours passés non rangé', error));
  }, [enabled, manages, links, linked, day]);

  const stock = useMemo(() => {
    if (!products || links === undefined) return null;
    if (!links || !linked) return products;
    // Orders read for another period would count twice.
    if (orders?.since !== through) return null;
    const used = taken(links, orders.list);
    const followed = new Set(Object.values(links.links).map(({ productId }) => productId));
    return products.map((product) => (followed.has(product.id) ? withOrders(product, used.get(product.id)?.pieces ?? 0) : product));
  }, [products, links, linked, orders, through]);

  return {
    stock,
    links: links?.links ?? {},
    unreadable,
    /** The orders already sent keep the links they had. */
    saveLinks: (next: Record<string, StockLink>) => settle(links ?? null, Timestamp.now(), next),
  };
}
