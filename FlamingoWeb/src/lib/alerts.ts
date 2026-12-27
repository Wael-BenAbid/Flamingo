import type { AppPath } from '@/components/layout/navigation';
import { presenceToday } from './presence';

/** What deserves attention now. The dashboard and the bell show the same list. */
export interface StaffAlert {
  id: string;
  kind: 'stock' | 'arrivals' | 'staff' | 'access';
  tone: 'danger' | 'warning';
  title: string;
  detail: string;
  to: AppPath;
}

export interface StockItem {
  id: string;
  name?: string;
  stockQuantity?: number;
  minStock?: number;
  /** Names used by older records. */
  quantity?: number;
  minimumStock?: number;
}

export interface AlertSources {
  inventory?: StockItem[];
  /** Any reservations: only those of `today` count. */
  reservations?: { date: string; status: string }[];
  workers?: { name?: string; fullName?: string; id: string; currentPresence?: string; lastPresenceDate?: string }[];
  accessRequests?: number;
}

export const stockLevel = (item: StockItem) => ({
  left: item.stockQuantity ?? item.quantity ?? 0,
  minimum: item.minStock ?? item.minimumStock ?? 0,
});

export const isCritical = (item: StockItem) => {
  const { left, minimum } = stockLevel(item);
  return left <= minimum;
};

const s = (count: number) => (count > 1 ? 's' : '');

export function buildAlerts(
  { inventory = [], reservations = [], workers = [], accessRequests = 0 }: AlertSources,
  today: string,
): StaffAlert[] {
  const alerts: StaffAlert[] = [];

  if (accessRequests > 0) {
    alerts.push({
      id: 'access', kind: 'access', tone: 'warning', to: '/tracking',
      title: `${accessRequests} demande${s(accessRequests)} d'accès`,
      detail: 'Choisissez un rôle, ou refusez.',
    });
  }

  for (const item of inventory.filter(isCritical)) {
    const { left, minimum } = stockLevel(item);
    alerts.push({
      id: `stock-${item.id}`, kind: 'stock', tone: 'danger', to: '/stock',
      title: `${item.name || 'Article sans nom'} : ${left} restant${s(left)}`,
      detail: `Seuil minimum ${minimum}. À réapprovisionner.`,
    });
  }

  const pending = reservations.filter((r) => r.date === today && r.status === 'pending').length;
  if (pending > 0) {
    alerts.push({
      id: 'arrivals', kind: 'arrivals', tone: 'warning', to: '/arrivals',
      title: `${pending} réservation${s(pending)} en attente d'arrivée`,
      detail: 'À pointer dans les arrivées du jour.',
    });
  }

  const absent = workers.filter((w) => presenceToday(w, today)?.value === 'absent').map((w) => w.fullName || w.name || 'Sans nom');
  if (absent.length > 0) {
    alerts.push({
      id: 'staff', kind: 'staff', tone: 'warning', to: '/workers',
      title: `${absent.length} absent${s(absent.length)} aujourd'hui`,
      detail: absent.slice(0, 3).join(', ') + (absent.length > 3 ? '…' : ''),
    });
  }
  return alerts;
}
