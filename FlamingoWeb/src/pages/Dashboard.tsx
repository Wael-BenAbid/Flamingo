import { useEffect, useMemo, useState } from 'react';
import { Timestamp, where } from 'firebase/firestore';
import { AlertList } from '@/components/layout/HeaderMenus';
import { useAuth } from '../context/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useToday } from '@/hooks/useToday';
import { Link } from 'react-router-dom';
import { buildAlerts, isCritical, type StockItem } from '@/lib/alerts';
import { localDay, startOf } from '@/lib/local-day';
import { PRESENCES, presenceToday } from '@/lib/presence';
import { entryPrice, peopleIn, RESERVATION_STATES, stateOf, type Area, type Reservation, type ReservationStatus } from '@/lib/reservations';
import { cn, plural } from '@/lib/utils';
import {
  ArrowUpRight,
  Baby,
  CalendarCheck,
  Package,
  Receipt,
  UserCheck,
  UserRound,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountUp } from '@/components/ui/count-up';
import { EmptyState, KpiCard, Panel } from '@/components/ui/page';
import { Seascape } from '@/components/ui/seascape';
import { Skeleton } from '@/components/ui/skeleton';
import { BarChart, type BarDatum } from '@/components/ui/bar-chart';
import { USER_ROLES } from '../../shared/constants';

interface Worker {
  id: string;
  name?: string;
  fullName?: string;
  currentPresence?: string;
  lastPresenceDate?: string;
}

interface DayTableOrder {
  id: string;
  status?: string;
  total_price?: number;
  grandTotal?: number;
}

const TO_NOTE = { label: 'À noter', dot: 'border-2 border-border', chosen: 'bg-muted text-muted-foreground' };

/** Those who have come first. */
const STATES = [...RESERVATION_STATES].sort((a, b) => Number(b.value === 'confirmed') - Number(a.value === 'confirmed'));

const formatDT = (value: number) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const greeting = (hour = new Date().getHours()) => (hour >= 5 && hour < 18 ? 'Bonjour' : 'Bonsoir');

export default function Dashboard() {
  const { user, role } = useAuth();
  const { subscribe } = useFirestore();
  const today = useToday();
  const [loaded, setLoaded] = useState({ reservations: false, workers: false, inventory: false, orders: false });
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [inventory, setInventory] = useState<StockItem[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [dayTableOrders, setDayTableOrders] = useState<DayTableOrder[]>([]);

  useEffect(() => {
    const unsubReservations = subscribe<Reservation>('reservations', (data) => { setReservations(data); setLoaded((l) => ({ ...l, reservations: true })); });
    const unsubWorkers = subscribe<Worker>('workers', (data) => { setWorkers(data); setLoaded((l) => ({ ...l, workers: true })); });
    const unsubInventory = subscribe<StockItem>('inventory', (data) => { setInventory(data); setLoaded((l) => ({ ...l, inventory: true })); });
    const unsubPositions = subscribe<Area>('positions', setAreas);
    const unsubOrders = subscribe<DayTableOrder>(
      'table_orders',
      (data) => { setDayTableOrders(data || []); setLoaded((l) => ({ ...l, orders: true })); },
      [where('created_at', '>=', Timestamp.fromDate(startOf(today)))],
    );
    return () => {
      unsubReservations();
      unsubWorkers();
      unsubInventory();
      unsubPositions();
      unsubOrders();
    };
  }, [subscribe, today]);

  const derivedStats = useMemo(() => {
    const todayReservations = reservations.filter((r) => r.date === today);
    const confirmedReservations = todayReservations.filter((r) => stateOf(r).value === 'confirmed');
    const todayRevenue = confirmedReservations.reduce((sum, r) => sum + (entryPrice(r, areas) ?? 0), 0);

    const inventoryAlerts = inventory.filter(isCritical).length;

    const totalAdults   = confirmedReservations.reduce((sum, r) => sum + (r.adults || 0), 0);
    const totalChildren = confirmedReservations.reduce((sum, r) => sum + (r.children || 0), 0);
    const paidOrders    = dayTableOrders.filter((o) => o.status === 'paid');
    const tablesServed  = paidOrders.length;
    const ordersRevenue = paidOrders.reduce((sum, o) => sum + (o.grandTotal ?? o.total_price ?? 0), 0);

    return {
      todayRevenue,
      totalReservations: todayReservations.length,
      inventoryAlerts,
      totalAdults,
      totalChildren,
      tablesServed,
      ordersRevenue,
    };
  }, [inventory, areas, reservations, dayTableOrders, today]);

  // Those who are there first, those whose presence is not noted yet last.
  const team = useMemo(() => {
    const rank = (presence: ReturnType<typeof presenceToday>) => (presence ? PRESENCES.indexOf(presence) : PRESENCES.length);
    return workers
      .map((w) => ({ id: w.id, name: w.fullName || w.name || w.id, presence: presenceToday(w, today) }))
      .sort((a, b) => rank(a.presence) - rank(b.presence));
  }, [workers, today]);
  const present = team.filter(({ presence }) => presence?.value === 'present' || presence?.value === 'half').length;
  const toNote = team.filter(({ presence }) => !presence).length;

  const stats = derivedStats;
  const kpiLoading = !loaded.reservations;

  // Reservations per day over the last 14 days (cancelled ones excluded).
  const last14Days = useMemo<BarDatum[]>(() => {
    const counts = new Map<string, number>();
    for (const r of reservations) {
      if (stateOf(r).value === 'cancelled') continue;
      counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
    }
    const now = new Date(`${today}T12:00:00`);
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (13 - i));
      const key = localDay(d);
      return {
        key,
        label: d.toLocaleDateString('fr-FR', { day: 'numeric' }),
        fullLabel: d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
        value: counts.get(key) ?? 0,
        highlight: i === 13,
      };
    });
  }, [reservations, today]);

  const weekTotals = useMemo(() => {
    const thisWeek = last14Days.slice(7).reduce((s, d) => s + d.value, 0);
    const lastWeek = last14Days.slice(0, 7).reduce((s, d) => s + d.value, 0);
    return { thisWeek, lastWeek };
  }, [last14Days]);

  // Today's reservations by status and by area.
  const todayBreakdown = useMemo(() => {
    const todays = reservations.filter((r) => r.date === today);
    const byStatus = Object.fromEntries(
      STATES.map(({ value }) => [value, todays.filter((r) => stateOf(r).value === value).length]),
    ) as Record<ReservationStatus, number>;
    const byArea = new Map<string, number>();
    for (const r of todays) {
      if (stateOf(r).value === 'cancelled') continue;
      const area = r.positionType?.trim() || 'Non précisé';
      byArea.set(area, (byArea.get(area) ?? 0) + peopleIn([r]));
    }
    return {
      total: todays.length,
      byStatus,
      byArea: [...byArea.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [reservations, today]);

  const presencePercent = team.length > 0 ? Math.round((present / team.length) * 100) : 0;
  const totalRevenue = stats.todayRevenue + stats.ordersRevenue;
  const clientsPresent = stats.totalAdults + stats.totalChildren;
  const pendingToday = todayBreakdown.byStatus.pending;
  const alerts = useMemo(() => buildAlerts({ inventory, reservations, workers }, today), [inventory, reservations, workers, today]);

  const trend = weekTotals.lastWeek > 0
    ? Math.round(((weekTotals.thisWeek - weekTotals.lastWeek) / weekTotals.lastWeek) * 100)
    : null;

  const firstName = user?.displayName?.trim().split(/\s+/)[0];

  return (
    <div className="stagger space-y-4 sm:space-y-6">
      <h1 className="sr-only">Tableau de bord</h1>

      {/* Revenue in front of the sea: the one bold element of the page */}
      <Seascape className="rounded-3xl shadow-level-3">
        <section aria-labelledby="revenue-title" className="flex min-h-[330px] flex-col justify-between gap-8 p-6 sm:p-8">
          <p className="font-heading text-2xl font-semibold sm:text-3xl">{greeting()}{firstName ? ` ${firstName}` : ''}</p>

          <div className="flex flex-wrap items-end gap-x-14 gap-y-6">
            <div className="min-w-0">
              <h2 id="revenue-title" className="font-sans text-base font-semibold text-white/90">Chiffre d'affaires du jour</h2>
              {kpiLoading ? (
                <div className="mt-2 h-16 w-64 animate-pulse rounded-2xl bg-white/20" />
              ) : (
                <p className="flex items-baseline gap-3 font-heading text-6xl font-bold leading-[1.1] sm:text-7xl">
                  <CountUp value={totalRevenue} format={formatDT} />
                  <span className="text-2xl font-semibold text-white/85">DT</span>
                </p>
              )}
            </div>
            <dl className="flex gap-8 text-white">
              {[
                { label: 'Entrées', value: stats.todayRevenue },
                { label: 'Consommations', value: stats.ordersRevenue },
              ].map(({ label, value }) => (
                <div key={label}>
                  <dt className="text-sm text-white/90">{label}</dt>
                  <dd className="font-heading text-2xl font-bold">
                    <CountUp value={value} format={formatDT} /> <span className="text-sm font-semibold text-white/85">DT</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </Seascape>

      {/* KPIs */}
      <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Réservations du jour"
          to="/reservations"
          value={stats.totalReservations}
          icon={CalendarCheck}
          loading={kpiLoading}
          hint={`${todayBreakdown.byStatus.confirmed} arrivée${todayBreakdown.byStatus.confirmed !== 1 ? 's' : ''} · ${pendingToday} en attente`}
        />
        <KpiCard
          label="Clients présents"
          to="/arrivals"
          value={clientsPresent}
          icon={Users}
          tone="success"
          loading={kpiLoading}
          hint="Personnes des réservations arrivées"
        />
        <KpiCard
          label="Adultes"
          to="/arrivals"
          value={stats.totalAdults}
          icon={UserRound}
          loading={kpiLoading}
          hint="Clients arrivés aujourd'hui"
        />
        <KpiCard
          label="Enfants"
          to="/arrivals"
          value={stats.totalChildren}
          icon={Baby}
          tone="brand"
          loading={kpiLoading}
          hint="Clients arrivés aujourd'hui"
        />
        <KpiCard
          label="Présence du personnel"
          to="/workers"
          value={`${present} / ${team.length}`}
          icon={UserCheck}
          tone={present < team.length ? 'warning' : 'success'}
          loading={!loaded.workers}
          hint={
            <div className="space-y-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                <div className="h-full origin-left animate-grow-right rounded-full bg-success transition-[width] duration-700" style={{ width: `${presencePercent}%` }} />
              </div>
              <span className="block">{toNote > 0 ? `${toNote} à noter` : `${presencePercent} % présents`}</span>
            </div>
          }
        />
        <KpiCard
          label="Tables servies"
          to="/payment"
          value={stats.tablesServed}
          icon={UtensilsCrossed}
          loading={!loaded.orders}
          hint="Commandes payées aujourd'hui"
        />
        <KpiCard
          label="CA consommations"
          to="/payment"
          value={stats.ordersRevenue}
          format={formatDT}
          unit="DT"
          icon={Receipt}
          loading={!loaded.orders}
          hint="Commandes payées aujourd'hui"
        />
        <KpiCard
          label="Stock critique"
          to="/stock"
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
          description="Sans les annulations. Aujourd'hui en couleur."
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
            <Skeleton className="h-[230px]" />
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
              <div className="flex h-3.5 origin-left animate-grow-right gap-[3px] overflow-hidden rounded-full bg-muted" role="presentation">
                {STATES.map(({ value, dot }) =>
                  todayBreakdown.byStatus[value] > 0 ? (
                    <div
                      key={value}
                      className={cn('h-full', dot)}
                      style={{ width: `${(todayBreakdown.byStatus[value] / todayBreakdown.total) * 100}%` }}
                    />
                  ) : null,
                )}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-3">
                {STATES.map(({ value, many, dot }) => (
                  <li key={value} className="flex items-center gap-2 text-sm">
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dot)} aria-hidden />
                    <span className="text-muted-foreground">{many}</span>
                    <span className="ml-auto font-semibold tabular-nums">{todayBreakdown.byStatus[value]}</span>
                  </li>
                ))}
              </ul>
              {todayBreakdown.byArea.length > 0 && (
                <div className="border-t border-border/70 pt-4">
                  <p className="mb-3 text-sm font-medium text-foreground">Personnes attendues par espace</p>
                  <ul className="space-y-2.5">
                    {todayBreakdown.byArea.map(([area, people], i) => {
                      const maxPeople = todayBreakdown.byArea[0][1] || 1;
                      return (
                        <li key={area} className="text-sm">
                          <div className="mb-1 flex justify-between gap-2">
                            <span className="truncate text-muted-foreground">{area}</span>
                            <span className="font-semibold tabular-nums">{people}</span>
                          </div>
                          <div className="h-2 rounded-full bg-muted" role="presentation">
                            <div
                              className="h-full origin-left animate-grow-right rounded-full bg-primary-gradient"
                              style={{ width: `${(people / maxPeople) * 100}%`, animationDelay: `${i * 60}ms` }}
                            />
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
      <div className="grid items-start gap-4 sm:gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Équipe du jour"
          description={`${plural(present, 'présent')} sur ${team.length}`}
          actions={
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/workers" />}>
              {role === USER_ROLES.ADMIN ? 'Noter les présences' : 'Voir ma fiche'}
            </Button>
          }
          bodyClassName="p-0 sm:p-0"
        >
          {team.length === 0 ? (
            <EmptyState compact icon={Users} title="Aucun employé enregistré" description="Ajoutez votre équipe depuis la page Travailleurs." />
          ) : (
            <ul className="grid divide-border/70 max-sm:divide-y sm:grid-cols-2">
              {team.map(({ id, name, presence }) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 px-5 py-3 sm:border-b sm:border-border/70 sm:odd:border-r"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', (presence ?? TO_NOTE).dot)} aria-hidden />
                    <span className="truncate text-sm font-medium">{name}</span>
                  </span>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', (presence ?? TO_NOTE).chosen)}>
                    {(presence ?? TO_NOTE).label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Alertes" description={alerts.length > 0 ? `${alerts.length} point${alerts.length > 1 ? 's' : ''} à traiter` : undefined} bodyClassName="p-0 sm:p-0">
          <AlertList alerts={alerts} />
        </Panel>
      </div>
    </div>
  );
}
