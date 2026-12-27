import { useState } from 'react';
import { addDays, addMonths, format, isThisYear } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { capitalize, cn } from '@/lib/utils';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const frame = 'flex items-center justify-between rounded-2xl border border-border bg-card p-1 sm:gap-1';

/** The date in full, and a shorter one where the screen is narrow. */
const Dated = ({ date, full, short }: { date: Date; full: string; short: string }) => (
  <>
    <span className="max-sm:hidden">{capitalize(format(date, full, { locale: fr }))}</span>
    <span className="sm:hidden">{capitalize(format(date, short, { locale: fr }))}</span>
  </>
);

/** One day: before, after, or picked in the calendar. */
export function DayStepper({ date, onChange, className }: { date: Date; onChange: (date: Date) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const pick = (next: Date | undefined) => {
    if (next) onChange(next);
    setOpen(false);
  };
  return (
    <div className={cn(frame, className)}>
      <Button variant="ghost" size="icon" aria-label="Jour précédent" onClick={() => onChange(addDays(date, -1))}><ChevronLeft aria-hidden="true" /></Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={
          <Button variant="ghost" className="px-1 sm:px-3">
            <CalendarDays className="max-sm:hidden" aria-hidden="true" />
            <Dated date={date} full="EEE d MMM yyyy" short={isThisYear(date) ? 'EEE d MMM' : 'd MMM yyyy'} />
          </Button>
        } />
        <PopoverContent align="end" className="w-auto">
          <Calendar mode="single" required selected={date} defaultMonth={date} onSelect={pick} />
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon" aria-label="Jour suivant" onClick={() => onChange(addDays(date, 1))}><ChevronRight aria-hidden="true" /></Button>
    </div>
  );
}

export function MonthStepper({ date, onChange, className }: { date: Date; onChange: (date: Date) => void; className?: string }) {
  return (
    <div className={cn(frame, className)}>
      <Button variant="ghost" size="icon" aria-label="Mois précédent" onClick={() => onChange(addMonths(date, -1))}><ChevronLeft aria-hidden="true" /></Button>
      <p className="whitespace-nowrap px-1 text-center text-sm font-semibold sm:min-w-36 sm:px-2" aria-live="polite"><Dated date={date} full="MMMM yyyy" short="MMM yyyy" /></p>
      <Button variant="ghost" size="icon" aria-label="Mois suivant" onClick={() => onChange(addMonths(date, 1))}><ChevronRight aria-hidden="true" /></Button>
    </div>
  );
}
