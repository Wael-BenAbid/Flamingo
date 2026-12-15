import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Timestamp, where } from 'firebase/firestore';
import { useFirestore } from '../hooks/useFirestore';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  ArrowUpRight,
  Baby,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Package,
  Receipt,
  UserCheck,
  UserRound,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, KpiCard, PageHeader, Panel } from '@/components/ui/page';
import { BarChart, type BarDatum } from '@/components/ui/bar-chart';

interface Reservation {
  id: string;
  date: string;
  adults: number;
  children: number;
  status: 'confirmed' | 'pending' | 'cancelled' | 'absent';
  totalPrice?: number;
  positionType: string;
}

interface Worker {
  id: string;
  name?: string;
  fullName?: string;
  currentPresence: 'present' | 'absent' | 'half' | 'off';
}

interface InventoryItem {
  id: string;
  name?: string;
  stockQuantity: number;
  minStock: number;
  quantity?: number;
  minimumStock?: number;
}

interface Position {
  id: string;
  type: string;
  price: number;
  childPrice?: number;
}

interface DayTableOrder {
  id: string;
  status?: string;
  total_price?: number;
  grandTotal?: number;
}

const STATUS_CONFIG = {
  present: { label: 'Présent', dot: 'bg-success', badge: 'bg-success-soft text-success-ink' },
  absent: { label: 'Absent', dot: 'bg-error', badge: 'bg-error-soft text-error-ink' },
  half: { label: 'Mi-journée', dot: 'bg-warning', badge: 'bg-warning-soft text-warning-ink' },
  off: { label: 'Repos', dot: 'bg-muted-foreground/50', badge: 'bg-muted text-muted-foreground' },
} as const;

const RESERVATION_STATUS = [
  { key: 'confirmed', label: 'Arrivés', bar: 'bg-success', icon: CheckCircle2, ink: 'text-success-ink' },
  { key: 'pending', label: 'En attente', bar: 'bg-warning', icon: Clock, ink: 'text-warning-ink' },
  { key: 'absent', label: 'Absents', bar: 'bg-error', icon: UserRound, ink: 'text-error-ink' },
  { key: 'cancelled', label: 'Annulés', bar: 'bg-muted-foreground/40', icon: AlertTriangle, ink: 'text-muted-foreground' },
] as const;

const formatDT = (value: number) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const isoDay = (d: Date) => d.toISOString().split('T')[0];

export default function Dashboard() {
  const { subscribe } = useFirestore();
  const [loaded, setLoaded] = useState({ reservations: false, workers: false, inventory: false, orders: false });
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [dayTableOrders, setDayTableOrders] = useState<DayTableOrder[]>([]);

  useEffect(() => {
    const unsubReservations = subscribe<Reservation>('reservations', (data) => { setReservations(data); setLoaded((l) => ({ ...l, reservations: true })); });
    const unsubWorkers = subscribe<Worker>('workers', (data) => { setWorkers(data); setLoaded((l) => ({ ...l, workers: true })); });
    const unsubInventory = subscribe<InventoryItem>('inventory', (data) => { setInventory(data); setLoaded((l) => ({ ...l, inventory: true })); });
    const unsubPositions = subscribe<Position>('positions', (data) => setPositions(data));
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const unsubOrders = subscribe<DayTableOrder>(
      'table_orders',
      (data) => { setDayTableOrders(data || []); setLoaded((l) => ({ ...l, orders: true })); },
      [where('created_at', '>=', Timestamp.fromDate(todayStart))],
    );
    return () => {
      unsubReservations();
      unsubWorkers();
      unsubInventory();
      unsubPositions();
      unsubOrders();
    };
  // subscribe is a stable module-level reference — intentionally omitted from deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normalizeKey = (value: string) => value.trim().toLowerCase();

  const derivedStats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const positionMap = new Map(positions.map((p) => [normalizeKey(p.type), p]));
    const todayReservations = reservations.filter((r) => r.date === today);
    const confirmedReservations = todayReservations.filter((r) => r.status === 'confirmed');

    const todayRevenue = confirmedReservations.reduce((sum, r) => {
      if (typeof r.totalPrice === 'number' && r.totalPrice > 0) return sum + r.totalPrice;
      const pos = positionMap.get(normalizeKey(r.positionType || ''));
      const adultPrice = pos?.price ?? 0;
      const childPrice = pos?.childPrice ?? Math.round(adultPrice * 0.5);
      return sum + r.adults * adultPrice + r.children * childPrice;
    }, 0);

    const activeWorkers = workers.filter((w) => w.currentPresence === 'present').length;
    const totalWorkers = workers.length;
    const inventoryAlerts = inventory.filter((item) => {
      const qty = item.stockQuantity ?? item.quantity ?? 0;
      const min = item.minStock ?? item.minimumStock ?? 0;
      return qty <= min;
    }).length;

    const totalAdults   = confirmedReservations.reduce((sum, r) => sum + (r.adults || 0), 0);
    const totalChildren = confirmedReservations.reduce((sum, r) => sum + (r.children || 0), 0);
    const paidOrders    = dayTableOrders.filter((o) => o.status === 'paid');
    const tablesServed  = paidOrders.length;
    const ordersRevenue = paidOrders.reduce((sum, o) => sum + (o.grandTotal ?? o.total_price ?? 0), 0);

    return {
      todayRevenue,
      totalReservations: todayReservations.length,
      activeWorkers,
      totalWorkers,
      absentWorkers: Math.max(0, totalWorkers - activeWorkers),
      inventoryAlerts,
      totalAdults,
      totalChildren,
      tablesServed,
      ordersRevenue,
    };
  }, [inventory, positions, reservations, workers, dayTableOrders]);

  const todayWorkerStatus = useMemo(() => {
    const order: Record<Worker['currentPresence'], number> = { present: 0, half: 1, absent: 2, off: 3 };
    return workers
      .slice()
      .sort((a, b) => order[a.currentPresence] - order[b.currentPresence])
      .map((w) => ({ id: w.id, name: w.fullName || w.name || w.id, status: w.currentPresence, config: STATUS_CONFIG[w.currentPresence] }));
  }, [workers]);

  const criticalItems = useMemo(() =>
    inventory
      .filter((item) => {
        const qty = item.stockQuantity ?? item.quantity ?? 0;
        const min = item.minStock ?? item.minimumStock ?? 0;
        return qty <= min;
      })
      .slice(0, 5),
  [inventory]);



  const stats = derivedStats;
  const kpiLoading = !loaded.reservations;

  // Reservations per day over the last 14 days (cancelled ones excluded).
  const last14Days = useMemo<BarDatum[]>(() => {
    const counts = new Map<string, number>();
    for (const r of reservations) {
      if (r.status === 'cancelled') continue;
      counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
    }
    const now = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (13 - i));
      const key = isoDay(d);
      return {
        key,
        label: d.toLocaleDateString('fr-FR', { day: 'numeric' }),
        fullLabel: d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
        value: counts.get(key) ?? 0,
        highlight: i === 13,
      };
    });
  }, [reservations]);

  const weekTotals = useMemo(() => {
    const thisWeek = last14Days.slice(7).reduce((s, d) => s + d.value, 0);
    const lastWeek = last14Days.slice(0, 7).reduce((s, d) => s + d.value, 0);
    return { thisWeek, lastWeek };
  }, [last14Days]);

  // Today's reservations by status and by area.
  const todayBreakdown = useMemo(() => {
    const today = isoDay(new Date());
    const todays = reservations.filter((r) => r.date === today);
    const byStatus = Object.fromEntries(
      RESERVATION_STATUS.map((s) => [s.key, todays.filter((r) => r.status === s.key).length]),
    ) as Record<(typeof RESERVATION_STATUS)[number]['key'], number>;
    const byArea = new Map<string, number>();
    for (const r of todays) {
      if (r.status === 'cancelled') continue;
      const area = r.positionType?.trim() || 'Non précisé';
      byArea.set(area, (byArea.get(area) ?? 0) + (r.adults || 0) + (r.children || 0));
    }
    return {
      total: todays.length,
      byStatus,
      byArea: [...byArea.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [reservations]);

  const presencePercent = stats.totalWorkers > 0 ? Math.round((stats.activeWorkers / stats.totalWorkers) * 100) : 0;
  const totalRevenue = stats.todayRevenue + stats.ordersRevenue;
  const clientsPresent = stats.totalAdults + stats.totalChildren;
  const pendingToday = todayBreakdown.byStatus.pending;
  const absentStaff = todayWorkerStatus.filter((w) => w.status === 'absent');

  const alerts = [
    ...criticalItems.map((item) => {
      const qty = item.stockQuantity ?? item.quantity ?? 0;
      const min = item.minStock ?? item.minimumStock ?? 0;
      return {
        id: `stock-${item.id}`,
        tone: 'danger' as const,
        title: `${item.name || item.id} : ${qty} restant${qty !== 1 ? 's' : ''}`,
        detail: `Seuil minimum ${min}. Prévoir un réapprovisionnement.`,
        to: '/stock',
      };
    }),
    ...(pendingToday > 0
      ? [{
          id: 'pending',
          tone: 'warning' as const,
          title: `${pendingToday} réservation${pendingToday > 1 ? 's' : ''} en attente d'arrivée`,
          detail: 'À pointer dans les arrivées du jour.',
          to: '/arrivals',
        }]
      : []),
    ...(absentStaff.length > 0
      ? [{
          id: 'absent-staff',
          tone: 'warning' as const,
          title: `${absentStaff.length} employé${absentStaff.length > 1 ? 's' : ''} absent${absentStaff.length > 1 ? 's' : ''}`,
          detail: absentStaff.slice(0, 3).map((w) => w.name).join(', ') + (absentStaff.length > 3 ? '…' : ''),
          to: '/workers',
        }]
      : []),
  ];

  const trend = weekTotals.lastWeek > 0
    ? Math.round(((weekTotals.thisWeek - weekTotals.lastWeek) / weekTotals.lastWeek) * 100)
    : null;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Tableau de bord"
        description="L'activité du jour en un coup d'œil : recettes, clients, équipe et stock."
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link to="/reservations" />}>
              <CalendarCheck className="h-4 w-4" aria-hidden />
              Réservations
            </Button>
            <Button nativeButton={false} render={<Link to="/arrivals" />}>
              <UserCheck className="h-4 w-4" aria-hidden />
              Arrivées du jour
            </Button>
          </>
        }
      />

      {/* Revenue: the one bold element of the page */}
      <section
        aria-labelledby="revenue-title"
        className="grid gap-6 overflow-hidden rounded-2xl bg-navy p-5 text-white sm:p-7 lg:grid-cols-[1.2fr_1fr] lg:items-center"
      >
        <div className="min-w-0">
          <p id="revenue-title" className="text-sm font-medium text-white/70">Chiffre d'affaires du jour</p>
          {kpiLoading ? (
            <div className="mt-3 h-12 w-56 animate-pulse rounded-lg bg-white/10" />
          ) : (
            <p className="mt-1 flex items-baseline gap-2 text-[40px] font-bold leading-[1.1] tracking-tight tabular-nums sm:text-5xl">
              {formatDT(totalRevenue)}
              <span className="text-lg font-semibold text-white/60">DT</span>
            </p>
          )}
          <p className="mt-2 text-sm text-white/65">
            Entrées des clients arrivés et consommations payées aujourd'hui.
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/[0.07] p-4">
            <dt className="flex items-center gap-2 text-sm text-white/70">
              <span className="h-2 w-2 rounded-full bg-coral" aria-hidden />
              Entrées
            </dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{formatDT(stats.todayRevenue)} <span className="text-sm font-medium text-white/60">DT</span></dd>
          </div>
          <div className="rounded-xl bg-white/[0.07] p-4">
            <dt className="flex items-center gap-2 text-sm text-white/70">
              <span className="h-2 w-2 rounded-full bg-success" aria-hidden />
              Consommations
            </dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{formatDT(stats.ordersRevenue)} <span className="text-sm font-medium text-white/60">DT</span></dd>
          </div>
        </dl>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Réservations du jour"
          value={stats.totalReservations}
          icon={CalendarCheck}
          loading={kpiLoading}
          hint={`${todayBreakdown.byStatus.confirmed} arrivée${todayBreakdown.byStatus.confirmed !== 1 ? 's' : ''} · ${pendingToday} en attente`}
        />
        <KpiCard
          label="Clients présents"
          value={clientsPresent}
          icon={Users}
          tone="success"
          loading={kpiLoading}
          hint="Personnes des réservations arrivées"
        />
        <KpiCard
          label="Adultes"
          value={stats.totalAdults}
          icon={UserRound}
          loading={kpiLoading}
          hint="Clients arrivés aujourd'hui"
        />
        <KpiCard
          label="Enfants"
          value={stats.totalChildren}
          icon={Baby}
          tone="brand"
          loading={kpiLoading}
          hint="Clients arrivés aujourd'hui"
        />
        <KpiCard
          label="Présence du personnel"
          value={`${stats.activeWorkers} / ${stats.totalWorkers}`}
          icon={UserCheck}
          tone={stats.absentWorkers > 0 && stats.totalWorkers > 0 ? 'warning' : 'success'}
          loading={!loaded.workers}
          hint={
            <div className="space-y-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                <div className="h-full rounded-full bg-success transition-[width] duration-700" style={{ width: `${presencePercent}%` }} />
              </div>
              <span>{presencePercent} % présents</span>
            </div>
          }
        />
        <KpiCard
          label="Tables servies"
          value={stats.tablesServed}
          icon={UtensilsCrossed}
          loading={!loaded.orders}
          hint="Commandes payées aujourd'hui"
        />
        <KpiCard
          label="CA consommations"
          value={formatDT(stats.ordersRevenue)}
          unit="DT"
          icon={Receipt}
          loading={!loaded.orders}
          hint="Commandes payées aujourd'hui"
        />
        <KpiCard
          label="Stock critique"
          value={stats.inventoryAlerts}
          unit={stats.inventoryAlerts === 1 ? 'article' : 'articles'}
          icon={Package}
          tone={stats.inventoryAlerts > 0 ? 'danger' : 'success'}
          loading={!loaded.inventory}
          hint={stats.inventoryAlerts > 0 ? 'Sous le seuil minimum' : 'Tout est au-dessus du seuil'}
        />
      </div>

      {/* Trend + today's breakdown */}
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Réservations sur 14 jours"
          description="Hors annulations. Aujourd'hui en foncé."
          actions={
            trend !== null ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
                  trend >= 0 ? 'bg-success-soft text-success-ink' : 'bg-error-soft text-error-ink',
                )}
              >
                <ArrowUpRight className={cn('h-3.5 w-3.5', trend < 0 && 'rotate-90')} aria-hidden />
                {trend > 0 ? '+' : ''}{trend} % vs semaine précédente
              </span>
            ) : null
          }
        >
          {kpiLoading ? (
            <div className="h-[200px] animate-pulse rounded-lg bg-muted/60" />
          ) : (
            <>
              <BarChart data={last14Days} valueLabel="Réservations" />
              <p className="mt-4 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground tabular-nums">{weekTotals.thisWeek}</span> réservations ces 7 derniers jours,{' '}
                <span className="font-semibold text-foreground tabular-nums">{weekTotals.lastWeek}</span> les 7 jours d'avant.
              </p>
            </>
          )}
        </Panel>

        <Panel title="Réservations du jour" description={`${todayBreakdown.total} au total`}>
          {todayBreakdown.total === 0 ? (
            <EmptyState compact icon={CalendarCheck} title="Aucune réservation aujourd'hui" />
          ) : (
            <div className="space-y-5">
              <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-muted" role="presentation">
                {RESERVATION_STATUS.map((s) =>
                  todayBreakdown.byStatus[s.key] > 0 ? (
                    <div
                      key={s.key}
                      className={cn('h-full', s.bar)}
                      style={{ width: `${(todayBreakdown.byStatus[s.key] / todayBreakdown.total) * 100}%` }}
                    />
                  ) : null,
                )}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-3">
                {RESERVATION_STATUS.map((s) => (
                  <li key={s.key} className="flex items-center gap-2 text-sm">
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', s.bar)} aria-hidden />
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="ml-auto font-semibold tabular-nums">{todayBreakdown.byStatus[s.key]}</span>
                  </li>
                ))}
              </ul>
              {todayBreakdown.byArea.length > 0 && (
                <div className="border-t border-border/70 pt-4">
                  <p className="mb-3 text-sm font-medium text-foreground">Personnes attendues par espace</p>
                  <ul className="space-y-2.5">
                    {todayBreakdown.byArea.map(([area, people]) => {
                      const maxPeople = todayBreakdown.byArea[0][1] || 1;
                      return (
                        <li key={area} className="text-sm">
                          <div className="mb-1 flex justify-between gap-2">
                            <span className="truncate text-muted-foreground">{area}</span>
                            <span className="font-semibold tabular-nums">{people}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted" role="presentation">
                            <div className="h-full rounded-full bg-navy/70" style={{ width: `${(people / maxPeople) * 100}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      {/* Staff + alerts */}
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Équipe du jour"
          description={`${stats.activeWorkers} présent${stats.activeWorkers !== 1 ? 's' : ''} sur ${stats.totalWorkers}`}
          actions={
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/workers" />}>
              Gérer l'équipe
            </Button>
          }
          bodyClassName="p-0"
        >
          {todayWorkerStatus.length === 0 ? (
            <EmptyState compact icon={Users} title="Aucun employé enregistré" description="Ajoutez votre équipe depuis la page Travailleurs." />
          ) : (
            <ul className="grid divide-y divide-border/70 sm:grid-cols-2 sm:divide-y-0">
              {todayWorkerStatus.map((worker) => (
                <li
                  key={worker.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 sm:border-b sm:border-border/70 sm:odd:border-r"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', worker.config.dot)} aria-hidden />
                    <span className="truncate text-sm font-medium">{worker.name}</span>
                  </span>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', worker.config.badge)}>
                    {worker.config.label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Alertes" description={alerts.length > 0 ? `${alerts.length} point${alerts.length > 1 ? 's' : ''} à traiter` : undefined} bodyClassName="p-0">
          {alerts.length === 0 ? (
            <EmptyState compact icon={CheckCircle2} title="Rien à signaler" description="Stock, arrivées et équipe sont en ordre." />
          ) : (
            <ul className="divide-y divide-border/70">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link
                    to={a.to}
                    className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:outline-none"
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full',
                        a.tone === 'danger' ? 'bg-error-soft text-error-ink' : 'bg-warning-soft text-warning-ink',
                      )}
                      aria-hidden
                    >
                      {a.tone === 'danger' ? <Package className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{a.title}</span>
                      <span className="block text-xs text-muted-foreground">{a.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
