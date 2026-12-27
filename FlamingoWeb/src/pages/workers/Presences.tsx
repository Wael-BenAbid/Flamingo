import { useEffect, useId, useRef } from 'react';
import { eachDayOfInterval, endOfMonth, format, isToday, startOfMonth } from 'date-fns';
import { fr } from 'date-fns/locale';
import { motion } from 'motion/react';
import { slide } from '@/components/ui/page';
import { Initials } from '@/components/ui/user-avatar';
import { PRESENCES, presenceOf, type Presence } from '@/lib/presence';
import { cn } from '@/lib/utils';
import type { Worker } from '@/types/workers';

type DaysOf = ((workerId: string) => Record<string, string>) | null;

const Dot = ({ className }: { className: string }) => <span className={cn('h-3 w-3 shrink-0 rounded-full', className)} aria-hidden="true" />;

/** The four states of a day, one tap each. Nothing is chosen until the day is noted. */
export function PresencePicker({ value, label, disabled, onChange }: {
  value: Presence | null;
  label: string;
  disabled?: boolean;
  onChange: (presence: Presence) => void;
}) {
  const pill = useId();
  return (
    <div role="radiogroup" aria-label={label} className="grid w-full grid-cols-4 gap-1 rounded-2xl bg-secondary p-1 sm:w-[23rem]">
      {PRESENCES.map((presence) => {
        const chosen = presence.value === value;
        return (
          <button
            key={presence.value}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={presence.label}
            disabled={disabled}
            onClick={() => { if (!chosen) onChange(presence.value); }}
            className={cn(
              'relative h-11 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
              chosen ? '' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {chosen && <motion.span layoutId={pill} transition={slide} className={cn('absolute inset-0 rounded-xl shadow-level-1', presence.chosen)} aria-hidden="true" />}
            <span className={cn('relative', chosen && presence.chosen, 'bg-transparent')}>{presence.short}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Everybody's presence for one day. */
export function DayList({ workers, dayKey, daysOf, onOpen, onNote }: {
  workers: Worker[];
  /** "01" to "31" */
  dayKey: string;
  daysOf: DaysOf;
  onOpen: (worker: Worker) => void;
  onNote: (worker: Worker, presence: Presence) => void;
}) {
  return (
    <ul className="divide-y divide-border/70">
      {workers.map((worker) => (
        <li key={worker.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => onOpen(worker)}
            className="group flex min-w-0 flex-1 basis-52 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Initials name={worker.fullName} />
            <span className="min-w-0">
              <span className="block truncate font-semibold group-hover:text-primary-ink">{worker.fullName}</span>
              <span className="block text-sm text-muted-foreground">{worker.category}</span>
            </span>
          </button>
          <PresencePicker
            label={`Présence de ${worker.fullName}`}
            value={presenceOf(daysOf?.(worker.id)[dayKey])?.value ?? null}
            disabled={!daysOf}
            onChange={(presence) => onNote(worker, presence)}
          />
        </li>
      ))}
    </ul>
  );
}

/** The whole month at a glance. `onPick` is missing for those who may only look. */
export function MonthGrid({ month, workers, daysOf, onOpen, onPick }: {
  month: Date;
  workers: Worker[];
  daysOf: DaysOf;
  onOpen: (worker: Worker) => void;
  onPick?: (worker: Worker, day: Date) => void;
}) {
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const scroller = useRef<HTMLDivElement>(null);
  const today = useRef<HTMLTableCellElement>(null);
  const monthKey = format(month, 'yyyy-MM');

  // On a phone the month is wider than the screen: start at today.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = today.current ? today.current.offsetLeft - scroller.current.clientWidth / 2 : 0;
  }, [monthKey]);

  return (
    <>
      <div ref={scroller} className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-36 bg-card px-4 py-3 text-left text-sm font-semibold sm:min-w-48 sm:px-6">Travailleur</th>
              {days.map((day) => (
                <th key={day.getTime()} scope="col" ref={isToday(day) ? today : undefined} aria-label={format(day, 'EEEE d MMMM', { locale: fr })} className={cn('min-w-10 py-2 text-center font-normal last:pr-3 lg:min-w-7', isToday(day) && 'bg-primary-soft')}>
                  <span className="block text-[11px] uppercase text-muted-foreground">{format(day, 'EEEEE', { locale: fr })}</span>
                  <span className={cn('block font-semibold tabular-nums', isToday(day) && 'text-primary-ink')}>{day.getDate()}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {workers.map((worker) => {
              const noted = daysOf?.(worker.id);
              return (
                <tr key={worker.id} className="group/row border-t border-border/70">
                  <th scope="row" className="sticky left-0 z-10 bg-card p-0 text-left font-normal">
                    <button type="button" onClick={() => onOpen(worker)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:text-primary-ink focus-visible:text-primary-ink sm:px-6">
                      <Initials name={worker.fullName} className="h-9 w-9 text-xs max-sm:hidden" />
                      <span className="min-w-0">
                        <span className="block max-w-28 truncate font-semibold sm:max-w-40">{worker.fullName}</span>
                        <span className="block text-xs text-muted-foreground">{worker.category}</span>
                      </span>
                    </button>
                  </th>
                  {days.map((day) => {
                    const presence = presenceOf(noted?.[format(day, 'dd')]);
                    const text = `${worker.fullName}, ${format(day, 'd MMMM', { locale: fr })} : ${presence?.label.toLowerCase() ?? 'non noté'}`;
                    const dot = <Dot className={presence?.dot ?? (day <= new Date() ? 'border-2 border-border' : 'h-1.5 w-1.5 bg-border')} />;
                    return (
                      <td key={day.getTime()} className={cn('h-14 p-0 text-center last:pr-3', isToday(day) && 'bg-primary-soft/60')}>
                        {onPick ? (
                          <button type="button" title={text} aria-label={text} onClick={() => onPick(worker, day)} className="grid h-full w-full place-items-center outline-none transition-transform duration-200 ease-spring hover:scale-150 focus-visible:scale-150">{dot}</button>
                        ) : (
                          <span title={text} className="grid h-full w-full place-items-center">{dot}<span className="sr-only">{text}</span></span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border/70 px-4 py-3.5 text-sm text-muted-foreground sm:px-6">
        {PRESENCES.map((presence) => <li key={presence.value} className="flex items-center gap-2"><Dot className={presence.dot} />{presence.label}</li>)}
        <li className="flex items-center gap-2"><Dot className="border-2 border-border" />Non noté</li>
      </ul>
    </>
  );
}
