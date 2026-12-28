import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where, type DocumentData } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useStock } from '@/hooks/useStock';
import { useToday } from '@/hooks/useToday';
import { watchRequests, type AccessRequest } from '@/lib/access';
import { buildAlerts, isCritical, type AlertSources, type StaffAlert } from '@/lib/alerts';
import { db } from '@/lib/firebase';
import { notify } from '@/lib/notifications';

const people = (r: DocumentData) => (Number(r.adults) || 0) + (Number(r.children) || 0);

/**
 * Follows stock, arrivals, staff and access requests while the site is open, and
 * notifies what is new. `enabled`: the role may open the pages these alerts lead to.
 */
export function useAlerts(enabled: boolean): StaffAlert[] {
  const { isOwner } = useAuth();
  const { subscribe } = useFirestore();
  const [sources, setSources] = useState<AlertSources>({});
  const today = useToday();
  const { stock } = useStock(enabled);

  useEffect(() => { if (stock) setSources((all) => ({ ...all, inventory: stock })); }, [stock]);

  useEffect(() => {
    if (!enabled) return;
    const keep = <K extends keyof AlertSources>(key: K) => (value: AlertSources[K]) => setSources((all) => ({ ...all, [key]: value }));
    const stops = [
      subscribe<NonNullable<AlertSources['workers']>[number]>('workers', keep('workers')),
      subscribe<NonNullable<AlertSources['reservations']>[number]>('reservations', keep('reservations'), [where('date', '==', today)]),
    ];
    return () => stops.forEach((stop) => stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, today]);

  // New reservations, except those made in this browser and those that already existed.
  useEffect(() => {
    if (!enabled) return;
    let ready = false;
    return onSnapshot(
      query(collection(db, 'reservations'), where('date', '>=', today)),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (ready) {
          for (const change of snapshot.docChanges()) {
            if (change.type !== 'added' || change.doc.metadata.hasPendingWrites) continue;
            const r = change.doc.data();
            const day = new Date(`${r.date}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
            notify('reservations', `Nouvelle réservation : ${[r.firstName, r.lastName].filter(Boolean).join(' ') || 'sans nom'}`,
              `${r.date === today ? "aujourd'hui" : day} à ${r.time}, ${people(r)} personne${people(r) > 1 ? 's' : ''}`);
          }
        }
        // Only the server knows everything that already existed.
        if (!snapshot.metadata.fromCache) ready = true;
      },
      () => undefined,
    );
  }, [enabled, today]);

  // Products that have just gone under their minimum.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!sources.inventory) return;
    const critical = sources.inventory.filter(isCritical);
    if (known.current) {
      const fresh = critical.filter((item) => !known.current?.has(item.id));
      for (const alert of buildAlerts({ inventory: fresh }, today)) notify('stock', `Stock bas : ${alert.title}`, alert.detail);
    }
    known.current = new Set(critical.map((item) => item.id));
  }, [sources.inventory, today]);

  // People asking to enter: the owner alone may read them.
  useEffect(() => {
    if (!isOwner) return;
    let seen: Set<string> | null = null;
    return watchRequests((requests: AccessRequest[]) => {
      for (const request of requests) {
        if (seen && !seen.has(request.uid)) notify('access', `${request.name || request.email || 'Une personne'} demande l'accès`, 'Choisissez son rôle dans Tracking & métriques.');
      }
      seen = new Set(requests.map((request) => request.uid));
      setSources((all) => ({ ...all, accessRequests: requests.length }));
    }, () => undefined);
  }, [isOwner]);

  return useMemo(() => buildAlerts(sources, today), [sources, today]);
}
