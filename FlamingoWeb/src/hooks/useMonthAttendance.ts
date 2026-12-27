import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { localDay } from '@/lib/local-day';
import type { Presence } from '@/lib/presence';
import { countDaysWorked } from '@/lib/salaryCalculations';

type Days = Record<string, string>;

const monthDoc = (workerId: string, month: string) => doc(db, 'workers', workerId, 'attendance_months', month);

/** Days noted for each worker in one month, live: a presence noted on a phone shows here too. */
export function useMonthAttendance(month: string, workers: { id: string }[]) {
  const [state, setState] = useState<{ month: string; days: Record<string, Days>; failed: boolean }>({ month: '', days: {}, failed: false });
  const ids = workers.map((worker) => worker.id).sort().join(' ');

  useEffect(() => {
    setState({ month, days: {}, failed: false });
    if (!ids) return;
    const stops = ids.split(' ').map((id) => onSnapshot(
      monthDoc(id, month),
      (snapshot) => setState((current) => (current.month === month
        ? { ...current, days: { ...current.days, [id]: (snapshot.data()?.days as Days | undefined) ?? {} } }
        : current)),
      () => setState((current) => (current.month === month ? { ...current, failed: true } : current)),
    ));
    return () => stops.forEach((stop) => stop());
  }, [ids, month]);

  return useMemo(() => {
    const complete = state.month === month && ids.split(' ').every((id) => !id || state.days[id]);
    return { failed: state.failed, daysOf: complete ? (workerId: string) => state.days[workerId] ?? {} : null };
  }, [state, month, ids]);
}

/**
 * Notes one day and leaves the others as they are. The month and the record of the worker
 * are written together, so that leaving the page at once cannot keep only one of them.
 */
export function savePresence(worker: { id: string; dailyWage?: number }, day: string, presence: Presence, noted: Days) {
  const month = day.slice(0, 7);
  const change = { [day.slice(8)]: presence };
  const today = localDay();
  const batch = writeBatch(db);
  batch.set(monthDoc(worker.id, month), { workerId: worker.id, month, days: change, updatedAt: serverTimestamp() }, { merge: true });
  // The record describes the current month and today: correcting an older day must not change them.
  if (month === today.slice(0, 7)) {
    const worked = countDaysWorked({ ...noted, ...change });
    batch.update(doc(db, 'workers', worker.id), {
      attendanceCount: worked,
      totalEarned: worked * (worker.dailyWage || 0),
      ...(day === today ? { currentPresence: presence, lastPresenceDate: day } : {}),
      updatedAt: serverTimestamp(),
    });
  }
  return batch.commit();
}
