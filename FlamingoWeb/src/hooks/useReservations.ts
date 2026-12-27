import { useEffect, useMemo, useState } from 'react';
import { subDays } from 'date-fns';
import { where } from 'firebase/firestore';
import { localDay } from '@/lib/local-day';
import { sortAreas, type Area, type Reservation } from '@/lib/reservations';
import { useFirestore } from './useFirestore';
import { useToday } from './useToday';

/** Areas and their places, in the order chosen in Paramètres. */
export function useAreas() {
  const { subscribe } = useFirestore();
  const [areas, setAreas] = useState<Area[]>([]);
  useEffect(() => subscribe<Area>('positions', setAreas), [subscribe]);
  return useMemo(() => sortAreas(areas), [areas]);
}

/**
 * Reservations of the last 90 days and all those to come, live. `null` until they are read.
 * Those still waiting once their day is over are cancelled.
 */
export function useReservations() {
  const { subscribe, update } = useFirestore();
  const today = useToday();
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => subscribe<Reservation>(
    'reservations',
    setReservations,
    [where('date', '>=', localDay(subDays(new Date(), 90)))],
    () => setUnreadable(true),
  ), [subscribe]);

  useEffect(() => {
    for (const { id, status, date } of reservations ?? []) {
      // Refused or offline: the next person who opens the page tries again.
      if (status === 'pending' && date < today) void update('reservations', id, { status: 'cancelled' }).catch(() => undefined);
    }
  }, [reservations, today, update]);

  return { reservations, unreadable };
}
