import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { where } from 'firebase/firestore';
import { motion } from 'motion/react';
import { Check, CheckSquare, CloudOff, Phone, RotateCcw, Search, UserX, X } from 'lucide-react';
import { PlacePicker, PlaceText, StateChip } from '@/components/reservations/ReservationPieces';
import { Button } from '@/components/ui/button';
import { CountUp } from '@/components/ui/count-up';
import { confirmAction, notSaved, toast } from '@/components/ui/feedback';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Meter } from '@/components/ui/meter';
import { EmptyState, PageHeader, Segmented } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFirestore } from '@/hooks/useFirestore';
import { useAreas } from '@/hooks/useReservations';
import { useToday } from '@/hooks/useToday';
import { useCalm } from '@/lib/appearance';
import { logAudit } from '@/lib/auditLogger';
import {
  areaOf, cleanPhone, clientName, inUse, isExpected, matchesClient, partyText, peopleIn, placeHolders, RESERVATION_STATES, stateOf, suggestPlace,
  type Area, type Reservation, type ReservationStatus,
} from '@/lib/reservations';
import { capitalize, cn, plural } from '@/lib/utils';

type Filter = 'all' | ReservationStatus;

/** Those still expected first, each group by hour. */
const inOrder = (a: Reservation, b: Reservation) =>
  Number(stateOf(a).value !== 'pending') - Number(stateOf(b).value !== 'pending') || (a.time ?? '').localeCompare(b.time ?? '');

/** How many of the people expected today are here: the bar fills as they come. */
function ArrivalProgress({ reservations }: { reservations: Reservation[] }) {
  const expected = peopleIn(reservations.filter(isExpected));
  const here = peopleIn(reservations.filter((r) => stateOf(r).value === 'confirmed'));
  const waiting = reservations.filter((r) => stateOf(r).value === 'pending').length;
  return (
    <section className="panel space-y-4 p-5 sm:p-6" aria-label="Avancement des arrivées">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-2.5">
          <span className="font-heading text-5xl font-bold leading-none tabular-nums"><CountUp value={here} /></span>
          <span className="text-muted-foreground">{here > 1 ? 'personnes arrivées' : 'personne arrivée'} sur {expected}</span>
        </p>
        <p className={cn('rounded-full px-3 py-1 text-sm font-semibold', waiting > 0 ? 'bg-warning-soft text-warning-ink' : 'bg-success-soft text-success-ink')}>
          {waiting > 0 ? `${plural(waiting, 'réservation')} en attente` : "Plus personne n'est attendu"}
        </p>
      </div>
      <Meter share={expected > 0 ? here / expected : 0} />
    </section>
  );
}

/** Gives a place to a client who has come. */
function ArrivalDialog({ reservation, reservations, areas, onConfirm, onClose }: {
  reservation: Reservation;
  reservations: Reservation[];
  areas: Area[];
  onConfirm: (type: string, number: string) => Promise<void>;
  onClose: () => void;
}) {
  const holdersOf = (type: string) => placeHolders(reservations, { date: reservation.date, type, except: reservation.id });
  const [picked, setPicked] = useState<{ type: string; number: string } | null>(null);
  const area = areaOf(areas, picked?.type ?? reservation.positionType) ?? areas[0];
  const type = area?.type ?? '';
  const holders = holdersOf(type);
  // Until a place is touched, the best one is offered. Somebody else may take it meanwhile.
  const place = picked?.number && !inUse(holders, picked.number)
    ? picked.number
    : suggestPlace(area, holders, type === reservation.positionType ? reservation.positionNumber : null);

  return (
    <FormDialog
      title={`Arrivée de ${clientName(reservation)}`}
      description={`${partyText(reservation)}, à ${reservation.time}`}
      problem={!area ? "Aucun espace n'est réglé. Ajoutez-en un dans Paramètres." : place ? null : 'Tout est occupé ici. Choisissez un autre espace.'}
      saveLabel={place ? `Installer à ${type} n°${place}` : "Confirmer l'arrivée"}
      className="sm:max-w-xl"
      onSave={() => onConfirm(type, place)}
      onClose={onClose}
    >
      {(tried) => (
        <PlacePicker
          arrival
          areas={areas}
          type={type}
          number={place}
          holdersOf={holdersOf}
          invalid={tried && !place}
          onType={(next) => setPicked({ type: next, number: '' })}
          onNumber={(number) => setPicked({ type, number })}
        />
      )}
    </FormDialog>
  );
}

export default function DailyCheck() {
  const { update, subscribe } = useFirestore();
  const { role, user } = useAuth();
  const calm = useCalm();
  const areas = useAreas();
  const today = useToday();
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [arriving, setArriving] = useState<Reservation | null>(null);

  useEffect(() => {
    setReservations(null);
    setUnreadable(false);
    return subscribe<Reservation>('reservations', setReservations, [where('date', '==', today)], () => setUnreadable(true));
  }, [subscribe, today]);

  const all = reservations ?? [];
  const count = (status: ReservationStatus) => all.filter((r) => stateOf(r).value === status).length;
  const shown = all
    .filter((r) => (filter === 'all' || stateOf(r).value === filter) && (!search.trim() || matchesClient(r, search)))
    .sort(inOrder);

  const change = async (reservation: Reservation, values: Partial<Reservation>, action: string, details: Record<string, unknown> = {}) => {
    await update<Reservation>('reservations', reservation.id, values);
    void logAudit(user, role, action, {
      collection: 'reservations', documentId: reservation.id, details: { client: clientName(reservation), ...details },
    });
  };

  const confirmArrival = async (reservation: Reservation, positionType: string, positionNumber: string) => {
    const position = `${positionType} ${positionNumber}`;
    await change(reservation, { status: 'confirmed', positionType, positionNumber }, 'confirm-arrival', { position });
    toast.success('Client installé', `${clientName(reservation)}, ${positionType} n°${positionNumber}`);
  };

  const cancel = async (reservation: Reservation) => {
    const sure = await confirmAction({
      title: `Annuler la réservation de ${clientName(reservation)} ?`,
      description: 'Elle reste dans la liste, avec le mot « Annulé ».',
      confirmLabel: 'Annuler la réservation',
      cancelLabel: 'Garder',
      destructive: true,
    });
    if (sure) await change(reservation, { status: 'cancelled' }, 'cancel-arrival').catch(notSaved);
  };

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={CheckSquare}
        title="Arrivées du jour"
        description={capitalize(format(new Date(`${today}T12:00:00`), 'EEEE d MMMM yyyy', { locale: fr }))}
      />

      {!reservations ? <Skeleton className="h-32 rounded-2xl" /> : all.length > 0 && <ArrivalProgress reservations={all} />}

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Quels clients"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tous', count: all.length },
              ...RESERVATION_STATES.map(({ value, many }) => ({ value, label: many, count: count(value) })).filter(({ value, count: some }) => some > 0 || value === filter),
            ]}
          />
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" className="pl-10" placeholder="Nom ou téléphone…" aria-label="Rechercher un client" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
        </div>

        {unreadable ? (
          <EmptyState icon={CloudOff} title="Réservations non chargées" description="Vérifiez la connexion, puis rechargez la page." />
        ) : !reservations ? (
          <div className="space-y-4 p-4 sm:p-6" aria-busy="true">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title={all.length > 0 ? 'Personne dans cette liste' : "Aucune arrivée prévue aujourd'hui"}
            description={all.length > 0 ? 'Changez le filtre ou la recherche.' : 'Les réservations du jour apparaissent ici.'}
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {shown.map((reservation) => {
              const waiting = stateOf(reservation).value === 'pending';
              return (
                <motion.li
                  key={reservation.id}
                  layout={calm ? false : 'position'}
                  transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                  className={cn('flex justify-between gap-3 bg-card px-4 py-4 sm:px-6 lg:items-center', waiting && 'max-lg:flex-col')}
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <p className="w-[3.6rem] shrink-0 font-heading text-xl font-bold leading-tight tabular-nums">{reservation.time || '—'}</p>
                    <div className="min-w-0">
                      <h2 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-base font-semibold leading-snug">
                        {clientName(reservation)}<StateChip reservation={reservation} />
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                        <span>{partyText(reservation)}</span>
                        <PlaceText reservation={reservation} />
                        {reservation.phone && (
                          <a href={`tel:${cleanPhone(reservation.phone)}`} className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />{reservation.phone}
                          </a>
                        )}
                      </div>
                      {reservation.notes && <p className="mt-1.5 break-words text-sm text-muted-foreground">{reservation.notes}</p>}
                    </div>
                  </div>
                  {waiting ? (
                    <div className="grid grid-cols-3 gap-2 lg:flex lg:shrink-0">
                      <Button variant="success" className="px-3 lg:px-5" onClick={() => setArriving(reservation)}><Check aria-hidden="true" />Arrivé</Button>
                      <Button variant="outline" className="px-3" onClick={() => void change(reservation, { status: 'absent' }, 'absent').catch(notSaved)}><UserX aria-hidden="true" />Absent</Button>
                      <Button variant="ghost" className="px-3 text-error-ink hover:bg-error-soft hover:text-error-ink" onClick={() => void cancel(reservation)}><X aria-hidden="true" />Annuler</Button>
                    </div>
                  ) : (
                    <Button variant="ghost" title="Remettre en attente" className="shrink-0 px-3 text-muted-foreground" onClick={() => void change(reservation, { status: 'pending' }, 'status-pending').catch(notSaved)}>
                      <RotateCcw aria-hidden="true" /><span className="max-lg:sr-only">Remettre en attente</span>
                    </Button>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>

      {arriving && (
        <ArrivalDialog
          reservation={arriving}
          reservations={all}
          areas={areas}
          onConfirm={(type, number) => confirmArrival(arriving, type, number)}
          onClose={() => setArriving(null)}
        />
      )}
    </div>
  );
}
