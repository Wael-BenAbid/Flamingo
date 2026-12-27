import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** A small whole number, changed one by one, or typed. `label`: a plural, "adultes". */
export function Counter({ label, value, min = 0, max = 50, large, typed, className, onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  large?: boolean;
  /** The number can also be written. */
  typed?: boolean;
  className?: string;
  onChange: (value: number) => void;
}) {
  const of = /^[aeiouhé]/i.test(label) ? "d'" : 'de ';
  const figure = cn('min-w-12 text-center font-heading font-bold tabular-nums', large ? 'text-3xl' : 'text-xl');
  return (
    <div className={cn('flex items-center justify-between gap-1 rounded-2xl bg-muted p-1', className)} role="group" aria-label={label}>
      <Button type="button" variant="ghost" size="icon" aria-label={`Moins ${of}${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus aria-hidden="true" /></Button>
      {typed ? (
        <input
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          value={value}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value.replace(/\D/g, '')))))}
          className={cn(figure, 'h-11 w-full rounded-xl bg-transparent outline-none focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring')}
        />
      ) : <output className={figure} aria-live="polite">{value}</output>}
      <Button type="button" variant="ghost" size="icon" aria-label={`Plus ${of}${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus aria-hidden="true" /></Button>
    </div>
  );
}
