import { useId } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';
import { Label } from './label';

/** A number typed by hand, comma accepted (see parseAmount), with its unit inside. */
export function NumberField({ label, unit, value, invalid, onChange, autoFocus }: {
  label: string;
  unit?: string;
  value: string;
  invalid?: boolean;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          aria-invalid={invalid}
          onChange={(event) => onChange(event.target.value)}
          className={cn('font-heading text-lg font-semibold md:text-lg', unit && 'pr-10')}
        />
        {unit && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground" aria-hidden="true">{unit}</span>}
      </div>
    </div>
  );
}
