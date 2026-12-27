import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The list of the device itself: the most comfortable one on a phone. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative block', className)}>
      <select
        className="h-11 w-full appearance-none truncate rounded-xl border border-input bg-card pl-3.5 pr-10 text-sm font-semibold text-foreground outline-none transition-[border-color,box-shadow] duration-200 hover:border-foreground/30 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-ring/15 disabled:opacity-60"
        {...props}
      />
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </span>
  );
}
