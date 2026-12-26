/**
 * Revenue of one day. Keep in sync with Android (util/DailyRevenue.kt).
 *
 * A payment stores its full total (entry + orders - discount) as `grandTotal`
 * on the table order. Walk-in payments also write a `walkin_entry` sale for
 * the entry fee, which is therefore already included: it only counts on its
 * own when the table has no paid order that day. Cancelling a payment keeps
 * that sale, so the tables of `voidedTables` never count on their own.
 */
export interface PaidOrder {
  table: string;
  total: number;
}

export interface EntrySale {
  table: string;
  amount: number;
}

const key = (table: string) => table.trim().toLowerCase();
const amount = (value: number) => Math.max(0, Number(value) || 0);

export function dailyRevenue(paidOrders: PaidOrder[], entrySales: EntrySale[], voidedTables: string[] = []) {
  const settled = new Set([...paidOrders.map((order) => order.table), ...voidedTables].map(key));
  const tables = paidOrders.reduce((sum, order) => sum + amount(order.total), 0);
  const separateEntries = entrySales
    .filter((sale) => !settled.has(key(sale.table)))
    .reduce((sum, sale) => sum + amount(sale.amount), 0);
  return { tables, separateEntries, total: tables + separateEntries };
}
