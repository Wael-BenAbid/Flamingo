import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';
import { Label } from './label';

/** A field with its name above. */
export function TextField({ label, invalid, className, ...props }: ComponentProps<typeof Input> & { label: string; invalid?: boolean }) {
  const id = useId();
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} autoComplete="off" aria-invalid={invalid} {...props} />
    </div>
  );
}
