import { useId } from 'react';
import { eachDayOfInterval, endOfMonth, endOfWeek, format, getISODay, startOfMonth, startOfWeek } from 'date-fns';
import { fr } from 'date-fns/locale';
import { motion } from 'motion/react';
import { slide } from '@/components/ui/page';
import { localDay } from '@/lib/local-day';
import { cn, plural } from '@/lib/utils';

export interface DayLoad {
  bookings: number;
  people: number;
}

/** The busier the day, the stronger its colour. */
const TINTS = ['bg-muted/60', 'bg-primary/10', 'bg-primary/20', 'bg-primary/30'];

/** The week or the month around a day, with how full each day is. */
export function DayBoard({ date, month, loads, today, onPick }: {
  date: Date;
  month: boolean;
  loads: Map<string, DayLoad>;
  today: string;
  onPick: (date: Date) => void;
}) {
  const pill = useId();
  const chosen = localDay(date);
  const days = month
    ? eachDayOfInterval({ start: startOfMonth(date), end: endOfMonth(date) })
    : eachDayOfInterval({ start: startOfWeek(date, { weekStartsOn: 1 }), end: endOfWeek(date, { weekStartsOn: 1 }) });
  const busiest = Math.max(1, ...days.map((day) => loads.get(localDay(day))?.people ?? 0));

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground sm:gap-2" aria-hidden="true">
        {eachDayOfInterval({ start: startOfWeek(date, { weekStartsOn: 1 }), end: endOfWeek(date, { weekStartsOn: 1 }) })
          .map((day) => <span key={day.getDay()} className="first-letter:uppercase">{format(day, 'EEE', { locale: fr })}</span>)}
      </div>
      <div key={format(days[0], 'yyyy-MM-dd')} role="radiogroup" aria-label={month ? 'Jours du mois' : 'Jours de la semaine'} className="grid animate-rise grid-cols-7 gap-1 sm:gap-2">
        {days.map((day, index) => {
          const key = localDay(day);
          const load = loads.get(key);
          const active = key === chosen;
          const tint = load ? TINTS[Math.max(1, Math.ceil((load.people / busiest) * 3))] : TINTS[0];
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${format(day, 'EEEE d MMMM', { locale: fr })}, ${load ? `${plural(load.bookings, 'réservation')}, ${plural(load.people, 'personne')}` : 'aucune réservation'}`}
              style={index === 0 ? { gridColumnStart: getISODay(day) } : undefined}
              onClick={() => onPick(day)}
              className={cn(
                'relative flex flex-col items-center justify-center rounded-2xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                month ? 'h-14 sm:h-[4.25rem]' : 'h-[4.25rem] sm:h-24',
                active ? 'text-white' : cn(tint, 'hover:bg-primary-soft'),
              )}
            >
              {active && <motion.span layoutId={pill} transition={slide} className="absolute inset-0 rounded-2xl bg-primary-gradient shadow-glow" aria-hidden="true" />}
              <span className={cn('relative font-heading font-bold leading-tight', month ? 'text-lg' : 'text-xl sm:text-3xl', key === today && !active && 'text-primary-ink underline decoration-2 underline-offset-4')}>{day.getDate()}</span>
              <span className={cn('relative text-xs tabular-nums', !active && 'text-muted-foreground')}>
                {load ? <>{load.bookings}<span className="max-sm:hidden"> rés.</span></> : '–'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
