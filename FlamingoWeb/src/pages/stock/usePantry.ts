import { useEffect, useMemo, useState } from 'react';
import { doc, limit, onSnapshot, orderBy, Timestamp, where } from 'firebase/firestore';
import { useFirestore } from '@/hooks/useFirestore';
import { useToday } from '@/hooks/useToday';
import { db } from '@/lib/firebase';
import { estimate, guestsByDay, perGuest, type Ingredient, type Purchase } from '@/lib/ingredients';
import { localDay, startOf } from '@/lib/local-day';
import type { Reservation } from '@/lib/reservations';

export interface PurchasePayment {
  id: string;
  amount: number;
  purchases: number;
  from: string;
  to: string;
  paidBy?: string;
  createdAt: Timestamp | null;
}

const RECENT_DAYS = 31;

/** Ingredients with what is left, the shopping, and what still has to be paid. */
export function usePantry() {
  const { subscribe } = useFirestore();
  const today = useToday();
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  /** undefined: not read yet. null: nothing was ever paid. */
  const [paidThrough, setPaidThrough] = useState<Timestamp | null | undefined>(undefined);
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);
  const [payments, setPayments] = useState<PurchasePayment[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [walkIns, setWalkIns] = useState<Parameters<typeof guestsByDay>[1]>([]);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    const failed = () => setUnreadable(true);
    const stops = [
      subscribe<Ingredient>('ingredients', (list) => setIngredients(list.sort((a, b) => a.name.localeCompare(b.name, 'fr'))), [], failed),
      subscribe<PurchasePayment>('purchase_payments', setPayments, [orderBy('createdAt', 'desc'), limit(12)], failed),
      onSnapshot(doc(db, 'settings', 'purchases'), (snapshot) => setPaidThrough((snapshot.data()?.paidThrough as Timestamp | undefined) ?? null), failed),
    ];
    return () => stops.forEach((stop) => stop());
  }, [subscribe]);

  // Far enough back for the oldest count and for everything that is not paid.
  const from = useMemo(() => {
    if (!ingredients || paidThrough === undefined) return null;
    if (paidThrough === null) return 0;
    const recent = startOf(today).getTime() - RECENT_DAYS * 86_400_000;
    return Math.min(recent, paidThrough.toMillis(), ...ingredients.map((i) => i.countedAt?.toMillis() ?? Infinity));
  }, [ingredients, paidThrough, today]);

  useEffect(() => {
    if (from === null) return;
    return subscribe<Purchase>('purchases', setPurchases, [where('createdAt', '>=', Timestamp.fromMillis(from)), orderBy('createdAt', 'desc')], () => setUnreadable(true));
  }, [subscribe, from]);

  const oldestCount = useMemo(
    () => (ingredients ?? []).filter((i) => perGuest(i) > 0).map((i) => i.countedDay).sort()[0] ?? null,
    [ingredients],
  );
  useEffect(() => {
    if (!oldestCount) return;
    const days = [where('date', '>=', oldestCount), where('date', '<=', today)];
    const stops = [subscribe<Reservation>('reservations', setReservations, days), subscribe<(typeof walkIns)[number]>('sales', setWalkIns, days)];
    return () => stops.forEach((stop) => stop());
  }, [subscribe, oldestCount, today]);

  const guests = useMemo(() => guestsByDay(reservations, walkIns), [reservations, walkIns]);
  const levels = useMemo(
    () => new Map((ingredients ?? []).map((i) => [i.id, estimate(i, purchases ?? [], guests, today)])),
    [ingredients, purchases, guests, today],
  );
  const isPaid = (purchase: Purchase) => !!paidThrough && !!purchase.createdAt && purchase.createdAt.toMillis() <= paidThrough.toMillis();
  const weekAgo = localDay(new Date(startOf(today).getTime() - 6 * 86_400_000));

  return {
    today,
    ingredients,
    levels,
    purchases,
    payments,
    unreadable,
    loading: !ingredients || !purchases,
    isPaid,
    unpaid: (purchases ?? []).filter((p) => !isPaid(p)),
    week: (purchases ?? []).filter((p) => p.date >= weekAgo && p.date <= today),
  };
}

export type Pantry = ReturnType<typeof usePantry>;
