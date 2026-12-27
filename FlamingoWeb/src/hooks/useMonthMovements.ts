import { useEffect, useMemo, useState } from 'react';
import { where } from 'firebase/firestore';
import { useFirestore } from './useFirestore';
import { salaryMonthOf, sumMovements, type SalaryMovement } from '../lib/salaryCalculations';

const COLLECTIONS = ['advances', 'penalties', 'payments'] as const;
type MovementCollection = (typeof COLLECTIONS)[number];
type StoredMovement = SalaryMovement & { id: string };

interface MonthState {
  month: string;
  parts: Record<string, StoredMovement[]>;
  failed: boolean;
}

/**
 * Advances, penalties and payments that count for one month, live.
 * Two queries per collection: records dated in the month, and records dated
 * later but entered for that month. Returns undefined until everything is read,
 * and null when it cannot be: reading failed, or the role may not (admin only).
 */
export function useMonthMovements(month: string, enabled: boolean) {
  const { subscribe } = useFirestore();
  const [state, setState] = useState<MonthState>({ month: '', parts: {}, failed: false });

  useEffect(() => {
    if (!enabled) return;
    setState({ month, parts: {}, failed: false });
    const store = (part: string) => (data: StoredMovement[]) =>
      setState((current) =>
        current.month === month ? { ...current, parts: { ...current.parts, [part]: data } } : current
      );
    // `subscribe` also sends an empty list on error: without this flag it would read as "nothing given".
    const fail = () => setState((current) => (current.month === month ? { ...current, failed: true } : current));
    const unsubscribes = COLLECTIONS.flatMap((name) => [
      subscribe<StoredMovement>(name, store(`${name}:date`), [
        where('date', '>=', `${month}-01`),
        where('date', '<=', `${month}-31`),
      ], fail),
      subscribe<StoredMovement>(name, store(`${name}:month`), [where('month', '==', month)], fail),
    ]);
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe?.());
  }, [subscribe, month, enabled]);

  return useMemo(() => {
    if (!enabled || (state.failed && state.month === month)) return null;
    const complete = COLLECTIONS.every((name) => state.parts[`${name}:date`] && state.parts[`${name}:month`]);
    if (state.month !== month || !complete) return undefined;

    const ofMonth = (name: MovementCollection) => {
      const byId = new Map(
        [...state.parts[`${name}:date`], ...state.parts[`${name}:month`]].map((record) => [record.id, record])
      );
      return [...byId.values()].filter((record) => salaryMonthOf(record) === month);
    };
    const movements = { advances: ofMonth('advances'), penalties: ofMonth('penalties'), payments: ofMonth('payments') };

    return (workerId: string) => {
      const total = (name: MovementCollection) =>
        sumMovements(movements[name].filter((record) => record.workerId === workerId));
      return { advances: total('advances'), penalties: total('penalties'), paid: total('payments') };
    };
  }, [state, month, enabled]);
}
