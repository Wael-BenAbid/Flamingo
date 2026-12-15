import * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import { formatCurrency, formatDate } from '../../shared/constants';
import { useFirestore } from '../hooks/useFirestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { cn } from '@/lib/utils';
import { ChefHat, Clock } from 'lucide-react';
import { EmptyState } from '@/components/ui/page';
import { PriceText, TimerText, StatusBadge, Button, type KitchenStatus } from '@/components/ui';

interface MenuCategoryRole {
  id: string;
  target_role?: string | null;
}

interface Reservation {
  id: string;
  positionType: string;
  positionNumber?: string | null;
  adults: number;
  children: number;
  status: string;
  date: string;
}

interface DessertConfig {
  dishes: number;
  persons: number;
}

interface MenuItemRole {
  id: string;
  category_id?: string;
}

interface OrderItem {
  item_id?: string;
  id?: string;
  name: string;
  quantity: number;
  notes?: string;
  unit_price?: number;
}

interface TableOrder {
  id: string;
  table_number?: string;
  tableNumber?: string | number;
  server_id?: string;
  server_name?: string;
  status?: string;
  items?: OrderItem[];
  created_at?: unknown;
  updated_at?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  total_price?: number;
  scheduled_time?: string | null;
}

const normalizeStatus = (status?: string) => (status || 'pending').toLowerCase();

/** Joue un "ding ding" (deux tons) via Web Audio API — aucun fichier audio requis. */
function playKitchenSound() {
  try {
    const ctx  = new AudioContext();
    const play = (freq: number, start: number) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.5, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + 0.35);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + 0.35);
    };
    play(880, 0);       // premier ding
    play(660, 0.38);    // deuxième ding
    setTimeout(() => ctx.close(), 1000);
  } catch { /* navigateur sans AudioContext — silencieux */ }
}

const getTimestampMillis = (value?: unknown) => {
  if (!value) {
    return 0;
  }

  if (typeof value === 'object' && value !== null) {
    const timestamp = value as { toDate?: () => Date; seconds?: number };

    if (typeof timestamp.toDate === 'function') {
      return timestamp.toDate().getTime();
    }

    if (typeof timestamp.seconds === 'number') {
      return timestamp.seconds * 1000;
    }
  }

  const millis = new Date(String(value)).getTime();
  return Number.isFinite(millis) ? millis : 0;
};

const formatOrderDate = (value?: unknown) => {
  const millis = getTimestampMillis(value);
  return millis > 0 ? formatDate(new Date(millis)) : '';
};

const getTableLabel = (order: TableOrder) => {
  if (typeof order.table_number === 'string' && order.table_number.trim()) {
    return order.table_number;
  }

  if (order.tableNumber !== undefined && order.tableNumber !== null) {
    return String(order.tableNumber);
  }

  return '—';
};

type StatusAction = { label: string; status: string };
type StatusMeta = {
  label: string;
  statusType: KitchenStatus;
  action?: StatusAction;
  backAction?: StatusAction;
};
const STATUS_META: Record<string, StatusMeta> = {
  pending: {
    label: 'En attente',
    statusType: 'pending',
    action: { label: 'Commencer préparation', status: 'preparing' },
  },
  preparing: {
    label: 'En préparation',
    statusType: 'preparing',
    action: { label: 'Prêt', status: 'ready' },
    backAction: { label: '← En attente', status: 'pending' },
  },
  ready: {
    label: 'Prêt à servir',
    statusType: 'ready',
    action: { label: 'Payée', status: 'paid' },
    backAction: { label: '← En prép.', status: 'preparing' },
  },
  paid: { label: 'Payée', statusType: 'served' },
  completed: { label: 'Payée', statusType: 'served' },
  cancelled: { label: 'Annulée', statusType: 'cancelled' },
};

type KitchenTab = 'pending' | 'preparing' | 'ready';
const TAB_LABELS: Record<KitchenTab, string> = {
  pending:   'En attente',
  preparing: 'En préparation',
  ready:     'Prêtes',
};

const getStartOfToday = (): Timestamp => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(d);
};

export default function KitchenOrders() {
  const { subscribe } = useFirestore();
  const { role } = useAuth();
  const [orders, setOrders] = useState<TableOrder[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRole[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRole[]>([]);
  const [todayReservations, setTodayReservations] = useState<Reservation[]>([]);
  const [dessertConfig, setDessertConfig] = useState<DessertConfig | null>(null);
  const [currentMinuteOfDay, setCurrentMinuteOfDay] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  const prevOrderIdsRef = useRef<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<KitchenTab>('pending');
  const [statusError, setStatusError] = useState<string | null>(null);
  const todayStart = useRef(getStartOfToday()).current;
  const todayStr = useRef((() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })()).current;

  // 1-minute timer to update currentMinuteOfDay (for scheduled_time filtering)
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setCurrentMinuteOfDay(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // Load dessert config once on mount
  useEffect(() => {
    getDoc(doc(db, 'settings', 'app_config')).then((snap) => {
      const data = snap.data() as { dessert_ratio_dishes?: number; dessert_ratio_persons?: number } | undefined;
      const dishes = data?.dessert_ratio_dishes ?? 0;
      const persons = data?.dessert_ratio_persons ?? 0;
      if (dishes > 0 && persons > 0) setDessertConfig({ dishes, persons });
    }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsubOrders = subscribe<TableOrder>(
      'table_orders',
      (data) => setOrders((data || []).filter(Boolean)),
      [where('created_at', '>=', todayStart)],
    );
    const unsubCategories = subscribe<MenuCategoryRole>('menu_categories', (data) => setMenuCategories((data || []).filter(Boolean)));
    const unsubItems = subscribe<MenuItemRole>('menu_items', (data) => setMenuItems((data || []).filter(Boolean)));
    // Subscribe to today's confirmed reservations for dessert calculation
    const unsubReservations = subscribe<Reservation>(
      'reservations',
      (data) => setTodayReservations((data || []).filter((r) => r?.status === 'confirmed')),
      [where('date', '==', todayStr)],
    );
    return () => { unsubOrders(); unsubCategories(); unsubItems(); unsubReservations(); };
  // subscribe is a stable module-level reference — intentionally omitted from deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build lookup: item_id → target_role (from its category)
  const itemRoleLookup = useMemo(() => {
    const categoryRoles = new Map(menuCategories.map((c) => [c.id, c.target_role ?? null]));
    return new Map(menuItems.map((item) => [item.id, categoryRoles.get(item.category_id ?? '') ?? null]));
  }, [menuCategories, menuItems]);

  const activeOrders = useMemo(() => {
    return [...orders]
      .filter((order) => !['paid', 'completed', 'cancelled'].includes(normalizeStatus(order.status)))
      .filter((order) => {
        // Hide orders whose scheduled service time hasn't arrived yet
        const t = order.scheduled_time;
        if (!t) return true;
        const parts = t.split(':');
        if (parts.length !== 2) return true;
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return true;
        return h * 60 + m <= currentMinuteOfDay;
      })
      .sort((left, right) => {
        const leftTime = getTimestampMillis(left.created_at ?? left.createdAt);
        const rightTime = getTimestampMillis(right.created_at ?? right.createdAt);
        return leftTime - rightTime;
      });
  }, [orders, currentMinuteOfDay]);

  // Filter items per order based on current user's role
  const filteredOrders = useMemo(() => {
    const isRoleFiltered = role === 'cuisinier' || role === 'barman';
    if (!isRoleFiltered) return activeOrders;

    return activeOrders
      .map((order) => ({
        ...order,
        items: (order.items || []).filter((item) => {
          const itemId = item.item_id || item.id || '';
          const itemRole = itemRoleLookup.get(itemId);
          return !itemRole || itemRole === role;
        }),
      }))
      .filter((order) => (order.items || []).length > 0);
  }, [activeOrders, role, itemRoleLookup]);

  // 🔔 Notification sonore — nouvelles commandes (cuisinier / barman)
  // Must be declared AFTER filteredOrders to avoid Vite TDZ in minified build
  useEffect(() => {
    if (filteredOrders.length === 0) { prevOrderIdsRef.current = new Set(); return; }
    const currentIds = new Set(filteredOrders.map((o) => o.id));
    if (prevOrderIdsRef.current.size > 0 && filteredOrders.some((o) => !prevOrderIdsRef.current.has(o.id))) {
      playKitchenSound();
    }
    prevOrderIdsRef.current = currentIds;
  }, [filteredOrders]);

  const pageTitle = role === 'cuisinier' ? 'Commandes Cuisine' : role === 'barman' ? 'Commandes Bar' : 'Commandes Cuisine & Bar';

  const tabOrders = useMemo(() => ({
    pending:   filteredOrders.filter((o) => normalizeStatus(o.status) === 'pending'),
    preparing: filteredOrders.filter((o) => normalizeStatus(o.status) === 'preparing'),
    ready:     filteredOrders.filter((o) => normalizeStatus(o.status) === 'ready'),
  }), [filteredOrders]);

  const visibleOrders = tabOrders[activeTab];

  // Aggregate total quantity per item across all filtered active orders
  const itemTotals = useMemo(() => {
    const totals = new Map<string, { name: string; quantity: number }>();
    for (const order of filteredOrders) {
      for (const item of order.items || []) {
        if (!item?.name?.trim()) continue;
        const key = item.item_id || item.id || item.name;
        const prev = totals.get(key);
        totals.set(key, { name: item.name, quantity: (prev?.quantity ?? 0) + Number(item.quantity || 0) });
      }
    }
    return [...totals.values()].sort((a, b) => b.quantity - a.quantity);
  }, [filteredOrders]);

  // Dessert counts per table (based on confirmed reservations + dessert ratio config)
  const dessertPerTable = useMemo(() => {
    if (!dessertConfig || dessertConfig.persons <= 0) return [];
    const result: Array<{ table: string; persons: number; count: number }> = [];
    for (const order of activeOrders) {
      const tableLabel = getTableLabel(order);
      const reservation = todayReservations.find((res) => {
        const resLabel = `${(res.positionType || '').trim()} ${(res.positionNumber || '').trim()}`.trim();
        return resLabel === tableLabel;
      });
      if (!reservation) continue;
      const persons = (reservation.adults || 0) + (reservation.children || 0);
      if (persons <= 0) continue;
      const count = Math.ceil(persons / dessertConfig.persons) * dessertConfig.dishes;
      result.push({ table: tableLabel, persons, count });
    }
    return result.sort((a, b) => a.table.localeCompare(b.table, 'fr'));
  }, [activeOrders, todayReservations, dessertConfig]);

  const totalDesserts = useMemo(
    () => dessertPerTable.reduce((sum, t) => sum + t.count, 0),
    [dessertPerTable]
  );

  const setStatus = async (orderId: string, status: string) => {
    setStatusError(null);
    try {
      await updateDoc(doc(db, 'table_orders', orderId), {
        status,
        updated_at: Timestamp.now(),
      });
    } catch (error) {
      console.error('Failed to update order status', error);
      setStatusError('Erreur réseau — statut non mis à jour. Réessayez.');
      setTimeout(() => setStatusError(null), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {statusError && (
        <div className="rounded-lg border border-error/20 bg-error/5 px-4 py-3 text-sm font-medium text-error">
          {statusError}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[28px] sm:leading-9">{pageTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          Suivi temps réel des tickets de préparation
        </p>
      </div>

      {itemTotals.length > 0 && (
        <div className="rounded-lg border border-border bg-background p-4">
          <div className="mb-3 text-xs font-bold text-muted-foreground">
            Total en cours — {filteredOrders.length} ticket{filteredOrders.length > 1 ? 's' : ''}
          </div>
          <div className="flex flex-wrap gap-2">
            {itemTotals.map(({ name, quantity }) => (
              <div
                key={name}
                className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-1.5"
              >
                <span className="text-sm font-medium text-foreground">{name}</span>
                <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">
                  {quantity}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Section Desserts ───────────────────────────────────────────── */}
      {dessertConfig && dessertPerTable.length > 0 && (
        <div className="rounded-lg border border-border bg-background p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-muted-foreground">
                Desserts par table
              </div>
              <div className="text-xs text-muted-foreground/70 mt-0.5">
                {dessertConfig.dishes} plat{dessertConfig.dishes > 1 ? 's' : ''} pour{' '}
                {dessertConfig.persons} personne{dessertConfig.persons > 1 ? 's' : ''}
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-primary">{totalDesserts}</div>
              <div className="text-xs text-muted-foreground">
                plat{totalDesserts > 1 ? 's' : ''} total
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {dessertPerTable.map(({ table, persons, count }) => (
              <div
                key={table}
                className="flex flex-col items-center rounded-lg border border-border bg-muted/50 px-4 py-2 min-w-[5rem]"
              >
                <div className="text-sm font-bold text-foreground truncate max-w-[6rem] text-center">
                  {table}
                </div>
                <div className="text-xs text-muted-foreground/70 mt-0.5">
                  {persons} pers.
                </div>
                <div className="mt-1.5 flex h-7 min-w-[2rem] items-center justify-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">
                  {count} plt
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Onglets statuts ────────────────────────────────────────────── */}
      <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Statut des commandes">
        {(Object.keys(TAB_LABELS) as KitchenTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors',
              activeTab === tab
                ? 'bg-card text-foreground shadow-level-1'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>{TAB_LABELS[tab]}</span>
            {tabOrders[tab].length > 0 && (
              <span className={cn(
                'flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-2 text-xs font-bold',
                activeTab === tab ? 'bg-navy text-white' : 'bg-card/70 text-muted-foreground'
              )}>
                {tabOrders[tab].length}
              </span>
            )}
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 && (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState icon={ChefHat} title={`Aucune commande « ${TAB_LABELS[activeTab]} »`} description="Les nouveaux tickets apparaissent ici en temps réel." />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {visibleOrders.map((order) => {
          const status = normalizeStatus(order.status);
          const statusMeta = STATUS_META[status] || STATUS_META.pending;
          const nextAction = statusMeta.action;
          const backAction = statusMeta.backAction;
          const items = (order.items || []).filter((item) => item?.name?.trim());
          const totalPrice = Number(order.total_price || 0);
          const createdMillis = getTimestampMillis(order.created_at ?? order.createdAt);
          const elapsedSeconds = createdMillis > 0 ? Math.floor((Date.now() - createdMillis) / 1000) : 0;

          return (
            <div key={order.id} className="flex flex-col rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">Table</div>
                  <div className="text-xl font-bold text-foreground">{getTableLabel(order)}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{order.server_name || 'Serveur inconnu'}</div>
                </div>

                <div className="text-right space-y-1">
                  <StatusBadge
                    status={statusMeta.statusType}
                    size="sm"
                    showIcon={true}
                  />
                  {order.scheduled_time && (
                    <div className="flex justify-end">
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-ink">
                        <Clock className="h-3 w-3" aria-hidden /> {order.scheduled_time}
                      </span>
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground/70">
                    {formatOrderDate(order.created_at ?? order.createdAt)}
                  </div>
                  <PriceText amount={totalPrice} size="medium" color="primary" />
                </div>
              </div>

              <div className="mb-3 space-y-2">
                {items.length > 0 ? (
                  items.map((item, index) => (
                    <div key={`${order.id}-${item.item_id || item.id || index}`} className="rounded-lg bg-secondary/60 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 font-medium text-foreground">
                            <span className="text-base font-bold tabular-nums">{Number(item.quantity || 0)}×</span>
                            <span>{item.name}</span>
                          </div>
                          {item.notes && <div className="text-xs text-muted-foreground">{item.notes}</div>}
                        </div>
                        <PriceText amount={Number(item.unit_price || 0)} size="small" color="primary" />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">Aucun détail de commande.</div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {backAction && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setStatus(order.id, backAction.status)}
                    >
                      {backAction.label}
                    </Button>
                  )}
                  {nextAction && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setStatus(order.id, nextAction.status)}
                    >
                      {nextAction.label}
                    </Button>
                  )}
                </div>
                <div className="text-xs tabular-nums text-muted-foreground" title={`Commande ${order.id}`}>
                  {elapsedSeconds >= 60 ? `il y a ${Math.floor(elapsedSeconds / 60)} min` : elapsedSeconds > 0 ? "à l'instant" : ''}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
