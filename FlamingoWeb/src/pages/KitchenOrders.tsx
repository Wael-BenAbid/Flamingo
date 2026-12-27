import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import { useFirestore } from '../hooks/useFirestore';
import { useServiceDay } from '@/hooks/useToday';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { localDay, startOf } from '@/lib/local-day';
import { chime } from '@/lib/sound';
import { cn } from '@/lib/utils';
import { ArrowLeft, CakeSlice, ChefHat, Clock, Timer } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/feedback';
import { EmptyState, PageHeader, Panel, Segmented } from '@/components/ui/page';
import { PriceText } from '@/components/ui/price-text';
import { Skeleton } from '@/components/ui/skeleton';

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

/** Colour of the ticket and what the kitchen can do with it. */
const STATUS_META: Record<KitchenTab, { edge: string; action: StatusAction; backAction?: StatusAction }> = {
  pending: { edge: 'bg-warning', action: { label: 'Commencer', status: 'preparing' } },
  preparing: { edge: 'bg-info', action: { label: 'Prêt', status: 'ready' }, backAction: { label: 'Remettre en attente', status: 'pending' } },
  ready: { edge: 'bg-success', action: { label: 'Payée', status: 'paid' }, backAction: { label: 'Remettre en préparation', status: 'preparing' } },
};

/** Minutes after which a ticket turns orange, then red. */
const SLOW = 10;
const LATE = 20;

function Waiting({ minutes }: { minutes: number }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-sm font-bold',
        minutes >= LATE ? 'bg-error-soft text-error-ink' : minutes >= SLOW ? 'bg-warning-soft text-warning-ink' : 'bg-muted text-foreground',
      )}
    >
      <Timer className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">Attend depuis </span>
      {minutes < 1 ? "à l'instant" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`}
    </span>
  );
}

type KitchenTab = 'pending' | 'preparing' | 'ready';
const TAB_LABELS: Record<KitchenTab, string> = {
  pending:   'En attente',
  preparing: 'En préparation',
  ready:     'Prêtes',
};

export default function KitchenOrders() {
  const { subscribe } = useFirestore();
  const { role } = useAuth();
  const [orders, setOrders] = useState<TableOrder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRole[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRole[]>([]);
  const [todayReservations, setTodayReservations] = useState<Reservation[]>([]);
  const [dessertConfig, setDessertConfig] = useState<DessertConfig | null>(null);
  const [currentMinuteOfDay, setCurrentMinuteOfDay] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  const knownOrders = useRef<Set<string> | null>(null);
  const [activeTab, setActiveTab] = useState<KitchenTab>('pending');
  const day = useServiceDay();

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
      (data) => {
        setOrders((data || []).filter(Boolean));
        setLoaded(true);
      },
      [where('created_at', '>=', Timestamp.fromDate(startOf(day)))],
    );
    const unsubCategories = subscribe<MenuCategoryRole>('menu_categories', (data) => setMenuCategories((data || []).filter(Boolean)));
    const unsubItems = subscribe<MenuItemRole>('menu_items', (data) => setMenuItems((data || []).filter(Boolean)));
    // Subscribe to today's confirmed reservations for dessert calculation
    const unsubReservations = subscribe<Reservation>(
      'reservations',
      (data) => setTodayReservations((data || []).filter((r) => r?.status === 'confirmed')),
      [where('date', '==', day)],
    );
    return () => { unsubOrders(); unsubCategories(); unsubItems(); unsubReservations(); };
  }, [subscribe, day]);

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
        // Ordered before midnight and still not done: its hour has passed.
        if (getTimestampMillis(order.created_at ?? order.createdAt) < startOf(localDay()).getTime()) return true;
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

  // A sound for each new ticket, the first of the day included. Those already
  // there when the page opens stay silent.
  useEffect(() => {
    if (!loaded) return;
    if (knownOrders.current && filteredOrders.some((order) => !knownOrders.current?.has(order.id))) chime([880, 660]);
    knownOrders.current = new Set(filteredOrders.map((order) => order.id));
  }, [filteredOrders, loaded]);

  const pageTitle = role === 'cuisinier' ? 'Cuisine' : role === 'barman' ? 'Bar' : 'Cuisine et bar';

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
    try {
      await updateDoc(doc(db, 'table_orders', orderId), {
        status,
        updated_at: Timestamp.now(),
      });
    } catch (error) {
      console.error('Failed to update order status', error);
      toast.error("Le ticket n'a pas changé", 'Vérifiez la connexion, puis réessayez.');
    }
  };

  const hasDesserts = !!dessertConfig && dessertPerTable.length > 0;
  const hasSummary = itemTotals.length > 0 || hasDesserts;

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={ChefHat}
        title={pageTitle}
        description="Les tickets arrivent ici en direct, le plus ancien en premier."
        actions={(
          <Segmented
            label="Statut des commandes"
            value={activeTab}
            onChange={setActiveTab}
            options={(Object.keys(TAB_LABELS) as KitchenTab[]).map((tab) => ({ value: tab, label: TAB_LABELS[tab], count: tabOrders[tab].length }))}
            className="w-full sm:w-auto"
          />
        )}
      />

      <div className={cn('grid items-start gap-5', hasSummary && 'xl:grid-cols-[minmax(0,1fr)_20rem]')}>
        {!loaded ? (
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-60" />)}</div>
        ) : visibleOrders.length === 0 ? (
          <Panel><EmptyState icon={ChefHat} title={`Aucune commande « ${TAB_LABELS[activeTab]} »`} description="Un nouveau ticket s'affiche ici tout seul, avec un son." /></Panel>
        ) : (
          <ul className={cn('grid gap-4 md:grid-cols-2', !hasSummary && 'xl:grid-cols-3')}>
            <AnimatePresence mode="popLayout" initial={false}>
              {visibleOrders.map((order) => {
                const { edge, action, backAction } = STATUS_META[activeTab];
                const items = (order.items || []).filter((item) => item?.name?.trim());
                const created = getTimestampMillis(order.created_at ?? order.createdAt);
                return (
                  <motion.li
                    key={order.id}
                    layout="position"
                    initial={{ opacity: 0, y: 24, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 48, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="panel flex flex-col overflow-hidden"
                  >
                    <span className={cn('h-1.5', edge)} aria-hidden="true" />
                    <div className="flex items-start justify-between gap-3 px-5 pt-4">
                      <div className="min-w-0">
                        <h2 className="text-2xl font-bold leading-tight">{getTableLabel(order)}</h2>
                        <p className="truncate text-sm text-muted-foreground">{order.server_name || 'Serveur inconnu'}</p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {order.scheduled_time && (
                          <span className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl bg-info-soft px-2.5 text-sm font-bold text-info-ink">
                            <Clock className="h-4 w-4" aria-hidden="true" />Pour {order.scheduled_time}
                          </span>
                        )}
                        {created > 0 && <Waiting minutes={Math.max(0, Math.floor((Date.now() - created) / 60_000))} />}
                      </div>
                    </div>

                    <ul className="flex-1 space-y-3 px-5 py-4">
                      {items.map((item, index) => (
                        <li key={`${item.item_id || item.id || ''}-${index}`} className="flex items-start gap-3">
                          <span className="grid h-10 min-w-10 shrink-0 place-items-center rounded-xl bg-primary-soft px-2 font-heading text-xl font-bold text-primary-ink">
                            {Number(item.quantity || 0)}
                          </span>
                          <div className="min-w-0 flex-1 self-center">
                            <p className="text-lg font-semibold leading-snug">{item.name}</p>
                            {item.notes && <p className="mt-1 rounded-lg bg-warning-soft px-2.5 py-1.5 text-sm font-semibold text-warning-ink">{item.notes}</p>}
                          </div>
                          <PriceText amount={Number(item.unit_price || 0)} size="small" color="muted" className="self-center" />
                        </li>
                      ))}
                      {items.length === 0 && <li className="text-sm text-muted-foreground">Aucun détail de commande.</li>}
                    </ul>

                    <div className="flex items-center gap-2 border-t border-dashed border-border px-5 py-4">
                      {backAction && (
                        <Button variant="outline" size="icon-lg" aria-label={backAction.label} title={backAction.label} onClick={() => setStatus(order.id, backAction.status)}>
                          <ArrowLeft aria-hidden="true" />
                        </Button>
                      )}
                      <Button size="lg" className="flex-1" onClick={() => setStatus(order.id, action.status)}>{action.label}</Button>
                      <div className="ml-1 text-right">
                        <p className="text-xs text-muted-foreground">Total</p>
                        <PriceText amount={Number(order.total_price || 0)} size="medium" />
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}

        {hasSummary && (
          <aside className="grid gap-5 md:grid-cols-2 xl:sticky xl:top-2 xl:grid-cols-1" aria-label="Résumé">
            {itemTotals.length > 0 && (
              <Panel title="Total en cours" description={`${filteredOrders.length} ticket${filteredOrders.length > 1 ? 's' : ''}`} bodyClassName="p-2 sm:p-2">
                <ul>
                  {itemTotals.map(({ name, quantity }) => (
                    <li key={name} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 odd:bg-muted/60">
                      <span className="min-w-0 font-medium">{name}</span>
                      <span className="font-heading text-xl font-bold text-primary-ink">{quantity}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {hasDesserts && (
              <Panel
                title="Desserts par table"
                description={`${dessertConfig.dishes} plat${dessertConfig.dishes > 1 ? 's' : ''} pour ${dessertConfig.persons} personne${dessertConfig.persons > 1 ? 's' : ''}`}
                actions={<span className="flex items-center gap-2 font-heading text-2xl font-bold text-primary-ink"><CakeSlice className="h-6 w-6" aria-hidden="true" />{totalDesserts}</span>}
                bodyClassName="p-2 sm:p-2"
              >
                <ul>
                  {dessertPerTable.map(({ table, persons, count }) => (
                    <li key={table} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 odd:bg-muted/60">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{table}</span>
                        <span className="block text-xs text-muted-foreground">{persons} personne{persons > 1 ? 's' : ''}</span>
                      </span>
                      <span className="whitespace-nowrap text-sm font-semibold"><span className="font-heading text-xl font-bold text-primary-ink">{count}</span> plat{count > 1 ? 's' : ''}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
