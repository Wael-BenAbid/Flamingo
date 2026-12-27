import { useId, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ChevronDown, MessageSquare, Pencil, Phone, Trash2 } from 'lucide-react';
import { PlaceText, StateChip } from '@/components/reservations/ReservationPieces';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/page';
import { dtText } from '@/lib/money';
import {
  cleanPhone, clientName, partyText, RESERVATION_STATES, stateOf,
  type Reservation, type ReservationStatus,
} from '@/lib/reservations';
import { cn } from '@/lib/utils';

/** Hour, client, party and place at a glance; the rest opens underneath. */
export function ReservationCard({ reservation, price, showDate, onStatus, onEdit, onDelete }: {
  reservation: Reservation;
  price: number | null;
  /** In a search the days are mixed. */
  showDate?: boolean;
  onStatus: (status: ReservationStatus) => void;
  onEdit: () => void;
  /** Missing for those who may not delete. */
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const name = clientName(reservation);
  const gone = ['cancelled', 'absent'].includes(stateOf(reservation).value);

  return (
    <article className={cn('panel overflow-hidden transition-shadow duration-300', open && 'shadow-level-3')}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex w-full items-start gap-4 p-4 text-left font-sans outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted"
        >
          <span className="w-[3.6rem] shrink-0">
            <span className={cn('block font-heading text-xl font-bold leading-tight tabular-nums', gone && 'text-muted-foreground')}>{reservation.time || '—'}</span>
            {showDate && <span className="block text-xs text-muted-foreground">{format(new Date(`${reservation.date}T12:00:00`), 'd MMM', { locale: fr })}</span>}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block break-words font-semibold leading-snug', gone && 'text-muted-foreground')}>{name}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{partyText(reservation)}</span>
            <span className="mt-2 flex flex-wrap items-center gap-1.5">
              <PlaceText reservation={reservation} />
              {reservation.notes && <MessageSquare className="h-4 w-4 text-muted-foreground" aria-label="Avec une note" />}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <StateChip reservation={reservation} />
            <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform duration-300 ease-standard', open && 'rotate-180')} aria-hidden="true" />
          </span>
        </button>
      </h3>

      <div id={id} hidden={!open} className="animate-rise space-y-4 border-t border-border/70 p-4">
        <dl className="space-y-2 text-sm">
          {reservation.phone && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Téléphone</dt>
              <dd>
                <a href={`tel:${cleanPhone(reservation.phone)}`} className="inline-flex items-center gap-1.5 rounded-lg py-1 font-semibold text-primary-ink underline-offset-4 hover:underline">
                  <Phone className="h-4 w-4" aria-hidden="true" />{reservation.phone}
                </a>
              </dd>
            </div>
          )}
          {price !== null && (
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Prix de l'entrée</dt><dd className="font-semibold tabular-nums">{dtText(price)}</dd></div>
          )}
          {reservation.notes && (
            <div className="rounded-xl bg-muted px-3.5 py-2.5"><dt className="sr-only">Note</dt><dd className="whitespace-pre-line break-words">{reservation.notes}</dd></div>
          )}
        </dl>
        <Segmented
          label={`État de la réservation de ${name}`}
          value={stateOf(reservation).value}
          onChange={onStatus}
          options={RESERVATION_STATES.map(({ value, label }) => ({ value, label }))}
          className="flex w-full"
        />
        <div className="flex gap-2 [&>button]:flex-1">
          <Button variant="outline" onClick={onEdit}><Pencil aria-hidden="true" />Modifier</Button>
          {onDelete && (
            <Button variant="ghost" className="text-error-ink hover:bg-error-soft hover:text-error-ink" onClick={onDelete}><Trash2 aria-hidden="true" />Supprimer</Button>
          )}
        </div>
      </div>
    </article>
  );
}
