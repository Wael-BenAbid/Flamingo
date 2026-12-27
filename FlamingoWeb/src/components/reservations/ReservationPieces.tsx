import { cn } from '@/lib/utils';
import {
  clientName, inUse, partyText, placeNumbers, stateOf,
  type Area, type Reservation,
} from '@/lib/reservations';
import { dtText } from '@/lib/money';

export function StateChip({ reservation, className }: { reservation: Reservation; className?: string }) {
  const { icon: Icon, label, chip } = stateOf(reservation);
  return (
    <span className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold', chip, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
    </span>
  );
}

/** "Transat n°4". In red when the place is still to be given. */
export function PlaceText({ reservation, className }: { reservation: Reservation; className?: string }) {
  const number = reservation.positionNumber?.trim();
  return (
    <span className={cn('inline-flex rounded-lg px-2 py-1 text-xs font-semibold', number ? 'bg-info-soft text-info-ink' : 'bg-error-soft text-error-ink', className)}>
      {reservation.positionType || 'Espace'}{number ? ` n°${number}` : ', place à donner'}
    </span>
  );
}

/**
 * The area, then the place in it. Someone who books cannot take a place already booked.
 * At the arrival only the places in use are closed: the others say who booked them.
 */
export function PlacePicker({ areas, type, number, holdersOf, arrival, invalid, onType, onNumber }: {
  areas: Area[];
  type: string;
  number: string;
  holdersOf: (type: string) => Map<string, Reservation>;
  arrival?: boolean;
  invalid?: boolean;
  onType: (type: string) => void;
  onNumber: (number: string) => void;
}) {
  const closed = (holders: Map<string, Reservation>, place: string) => (arrival ? inUse(holders, place) : holders.has(place));
  const area = areas.find((candidate) => candidate.type === type);
  const holders = holdersOf(type);
  const numbers = placeNumbers(area);
  const waiting = arrival && numbers.some((place) => holders.has(place) && !inUse(holders, place));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium" id="place-area">Espace</p>
        <div role="radiogroup" aria-labelledby="place-area" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {areas.map((candidate) => {
            const chosen = candidate.type === type;
            const taken = holdersOf(candidate.type);
            const free = placeNumbers(candidate).filter((place) => !closed(taken, place)).length;
            return (
              <button
                key={candidate.id}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => { if (!chosen) onType(candidate.type); }}
                className={cn(
                  'rounded-2xl border px-3.5 py-3 text-left outline-none transition duration-200 ease-standard focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]',
                  chosen ? 'border-primary bg-primary-soft text-primary-ink' : 'border-border bg-card hover:border-foreground/25',
                )}
              >
                <span className="block text-sm font-semibold leading-snug">{candidate.type}</span>
                <span className={cn('mt-0.5 block text-xs', !chosen && 'text-muted-foreground', free === 0 && !chosen && 'text-error-ink')}>
                  {free === 0 ? 'Complet' : `${free} libre${free > 1 ? 's' : ''}`}{candidate.price ? `, ${dtText(candidate.price)}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {numbers.length > 0 && (
        <div className="space-y-2">
          <p className={cn('text-sm font-medium', invalid && 'text-error-ink')} id="place-number">Place</p>
          <div role="radiogroup" aria-labelledby="place-number" className="grid grid-cols-6 gap-2 sm:grid-cols-8">
            {numbers.map((place) => {
              const holder = holders.get(place);
              const shut = closed(holders, place);
              const chosen = place === number && !shut;
              const why = holder && (shut ? `prise par ${clientName(holder)}` : `réservée par ${clientName(holder)} à ${holder.time}, ${partyText(holder)}`);
              return (
                <button
                  key={place}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={why ? `${place}, ${why}` : place}
                  title={why && `N° ${place}, ${why}`}
                  disabled={shut}
                  onClick={() => onNumber(place)}
                  className={cn(
                    'h-11 rounded-xl border font-heading text-base font-semibold tabular-nums outline-none transition duration-200 ease-standard focus-visible:ring-2 focus-visible:ring-ring active:scale-95',
                    chosen ? 'border-primary bg-primary text-white shadow-glow'
                      : shut ? 'border-dashed border-border bg-muted text-muted-foreground line-through'
                      : holder ? 'border-warning/50 bg-warning-soft text-warning-ink hover:border-warning'
                      : 'border-border bg-card hover:border-primary hover:bg-primary-soft',
                  )}
                >
                  {place}
                </button>
              );
            })}
          </div>
          {(waiting || holders.size > 0) && (
            <p className="text-xs text-muted-foreground">
              {numbers.some((place) => closed(holders, place)) && 'Barrée : déjà prise. '}
              {waiting && 'En jaune : réservée par un client qui n\'est pas encore arrivé.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
