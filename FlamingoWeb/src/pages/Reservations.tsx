import { useMemo, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarDays, CloudOff, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountUp } from '@/components/ui/count-up';
import { DayStepper, MonthStepper } from '@/components/ui/date-stepper';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { EmptyState, PageHeader, Segmented } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useAreas, useReservations } from '@/hooks/useReservations';
import { useToday } from '@/hooks/useToday';
import { logAudit } from '@/lib/auditLogger';
import { localDay } from '@/lib/local-day';
import { dtText } from '@/lib/money';
import { clientName, entryPrice, isExpected, matchesClient, stateOf, type Reservation, type ReservationStatus } from '@/lib/reservations';
import { capitalize, plural } from '@/lib/utils';
import { USER_ROLES } from '../../shared/constants';
import { DayBoard, type DayLoad } from './reservations/DayBoard';
import { ReservationCard } from './reservations/ReservationCard';
import { ReservationDialog } from './reservations/ReservationDialog';

const byTime = (a: Reservation, b: Reservation) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '');

const Figure = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col-reverse px-2 py-3 text-center sm:px-4">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="truncate font-heading text-xl font-bold tabular-nums sm:text-2xl">{children}</dd>
  </div>
);

export default function Reservations() {
  const { user, role } = useAuth();
  const { update, remove } = useFirestore();
  const { reservations, unreadable } = useReservations();
  const areas = useAreas();
  const today = useToday();
  const [date, setDate] = useState(() => new Date());
  const [span, setSpan] = useState<'semaine' | 'mois'>('semaine');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<{ reservation: Reservation | null } | null>(null);

  const day = localDay(date);
  // Cancelled reservations take no room.
  const loads = useMemo(() => {
    const map = new Map<string, DayLoad>();
    for (const r of reservations ?? []) {
      if (stateOf(r).value === 'cancelled') continue;
      const load = map.get(r.date) ?? { bookings: 0, people: 0 };
      map.set(r.date, { bookings: load.bookings + 1, people: load.people + (r.adults || 0) + (r.children || 0) });
    }
    return map;
  }, [reservations]);

  const wanted = search.trim();
  const shown = useMemo(() => {
    const all = reservations ?? [];
    if (!wanted) return all.filter((r) => r.date === day).sort(byTime);
    const found = all.filter((r) => matchesClient(r, wanted)).sort(byTime);
    // Those to come first, then the most recent of the past ones.
    return [...found.filter((r) => r.date >= today), ...found.filter((r) => r.date < today).reverse()].slice(0, 60);
  }, [reservations, wanted, day, today]);

  const expected = shown.filter(isExpected);
  const sum = (of: (r: Reservation) => number) => expected.reduce((total, r) => total + of(r), 0);

  const changeStatus = async (reservation: Reservation, status: ReservationStatus) => {
    try {
      await update('reservations', reservation.id, { status });
      void logAudit(user, role, `status-${status}`, {
        collection: 'reservations', documentId: reservation.id, details: { name: clientName(reservation), status },
      });
    } catch {
      notSaved();
    }
  };

  const deleteReservation = async (reservation: Reservation) => {
    const name = clientName(reservation);
    const sure = await confirmAction({
      title: `Supprimer la réservation de ${name} ?`,
      description: 'Elle est effacée pour toujours. Pour en garder la trace, choisissez plutôt « Annulé ».',
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (!sure) return;
    try {
      await remove('reservations', reservation.id);
      void logAudit(user, role, 'delete-reservation', {
        collection: 'reservations', documentId: reservation.id, details: { name, date: reservation.date },
      });
      toast.success('Réservation supprimée', name);
    } catch {
      notSaved();
    }
  };

  const add = () => setForm({ reservation: null });

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={CalendarDays}
        title="Réservations"
        description="Qui vient, quand, et à quelle place."
        actions={<Button size="lg" className="w-full px-5 text-sm sm:w-auto" onClick={add}><Plus aria-hidden="true" />Nouvelle réservation</Button>}
      />

      <section className="panel">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Calendrier" value={span} onChange={setSpan} options={[{ value: 'semaine', label: 'Semaine' }, { value: 'mois', label: 'Mois' }]} />
            {span === 'semaine'
              ? <DayStepper date={date} onChange={setDate} className="max-sm:flex-1" />
              : <MonthStepper date={date} onChange={setDate} className="max-sm:flex-1" />}
            {day !== today && <Button variant="ghost" onClick={() => setDate(new Date())}>Aujourd'hui</Button>}
          </div>
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" className="pl-10" placeholder="Nom ou téléphone…" aria-label="Rechercher une réservation" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
        </div>
        {!wanted && (
          <div className="p-3 sm:px-6 sm:py-5">
            <DayBoard date={date} month={span === 'mois'} loads={loads} today={today} onPick={setDate} />
          </div>
        )}
        {!wanted && reservations && (
          <dl className="grid grid-cols-4 divide-x divide-border/70 border-t border-border/70">
            <Figure label="réservations"><CountUp value={loads.get(day)?.bookings ?? 0} /></Figure>
            <Figure label="adultes"><CountUp value={sum((r) => r.adults || 0)} /></Figure>
            <Figure label="enfants"><CountUp value={sum((r) => r.children || 0)} /></Figure>
            <Figure label="d'entrées"><CountUp value={sum((r) => entryPrice(r, areas) ?? 0)} format={dtText} /></Figure>
          </dl>
        )}
      </section>

      <section className="space-y-4" aria-busy={!reservations}>
        <h2 className="text-xl font-semibold">
          {wanted ? (shown.length > 0 ? `${plural(shown.length, 'réservation')} pour « ${wanted} »` : 'Recherche') : capitalize(format(date, 'EEEE d MMMM', { locale: fr }))}
        </h2>
        {unreadable ? (
          <div className="panel"><EmptyState icon={CloudOff} title="Réservations non chargées" description="Vérifiez la connexion, puis rechargez la page." /></div>
        ) : !reservations ? (
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
        ) : shown.length === 0 ? (
          <div className="panel">
            {wanted
              ? <EmptyState icon={Search} title="Personne de ce nom" description="Cherchez par nom, ou avec au moins trois chiffres du téléphone." />
              : <EmptyState icon={CalendarDays} title="Aucune réservation ce jour" action={day >= today && <Button variant="tertiary" onClick={add}><Plus aria-hidden="true" />Réserver pour ce jour</Button>} />}
          </div>
        ) : (
          <div key={wanted ? 'recherche' : day} className="stagger grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {shown.map((reservation) => (
              <ReservationCard
                key={reservation.id}
                reservation={reservation}
                price={entryPrice(reservation, areas)}
                showDate={!!wanted}
                onStatus={(status) => void changeStatus(reservation, status)}
                onEdit={() => setForm({ reservation })}
                onDelete={role === USER_ROLES.ADMIN ? () => void deleteReservation(reservation) : undefined}
              />
            ))}
          </div>
        )}
      </section>

      {form && (
        <ReservationDialog
          reservation={form.reservation}
          day={day}
          reservations={reservations ?? []}
          areas={areas}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
