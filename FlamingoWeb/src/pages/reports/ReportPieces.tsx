import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { CountUp } from '@/components/ui/count-up';
import { Skeleton } from '@/components/ui/skeleton';
import { dtToMillimes, formatMillimes2Dec } from '@/lib/money';
import { cn } from '@/lib/utils';

export const dt = (amount: number) => formatMillimes2Dec(dtToMillimes(amount));

/** A part of the report that opens and closes. */
export function Fold({ icon: Icon, title, count, defaultOpen = true, className, children }: {
  icon: LucideIcon;
  title: string;
  count: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className={cn('panel overflow-hidden', className)}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-3 px-5 py-4 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted sm:px-6"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-ink" aria-hidden="true">
            <Icon className="h-[19px] w-[19px]" />
          </span>
          <span className="min-w-0 flex-1 font-heading text-lg font-semibold leading-snug">{title}</span>
          <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-sm font-semibold tabular-nums text-foreground/80">{count}</span>
          <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 ease-standard', open && 'rotate-180')} aria-hidden="true" />
        </button>
      </h2>
      <div id={id} hidden={!open} className="animate-rise border-t border-border/70">{children}</div>
    </section>
  );
}

export interface ResultPart {
  label: string;
  sign: '' | '−';
  total: number;
  lines: { label: string; amount: number }[];
}

/** The profit of the day, and what it is made of. */
export function DayResult({ net, parts, loading }: { net: number; parts: ResultPart[]; loading: boolean }) {
  const Trend = net < 0 ? TrendingDown : TrendingUp;
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-primary-gradient px-5 py-6 text-white sm:px-8 sm:py-7">
        <div>
          <h2 className="text-sm font-semibold">Bénéfice net du jour</h2>
          {loading ? (
            <Skeleton className="mt-2 h-12 w-52 bg-white/25" />
          ) : (
            <p className="mt-1 font-heading text-[40px] font-bold leading-none sm:text-[52px]"><CountUp value={net} format={dt} /></p>
          )}
        </div>
        {!loading && net !== 0 && (
          <p className="inline-flex items-center gap-2 rounded-full bg-black/20 px-3.5 py-1.5 text-sm font-semibold">
            <Trend className="h-4 w-4" aria-hidden="true" />
            {net < 0 ? 'Journée à perte' : 'Journée bénéficiaire'}
          </p>
        )}
      </div>
      <div className="grid divide-y divide-border/70 md:grid-cols-3 md:divide-x md:divide-y-0">
        {parts.map((part) => (
          <div key={part.label} className="px-5 py-5 sm:px-6">
            <h3 className="text-sm font-medium text-muted-foreground">{part.label}</h3>
            {loading ? <Skeleton className="mt-2 h-8 w-32" /> : (
              <p className="mt-1 font-heading text-2xl font-bold tabular-nums">{part.sign && part.total > 0 && `${part.sign} `}{dt(part.total)}</p>
            )}
            <dl className="mt-3 space-y-1.5 text-sm">
              {part.lines.map((line) => (
                <div key={line.label} className="flex justify-between gap-4">
                  <dt className="min-w-0 text-muted-foreground">{line.label}</dt>
                  <dd className="shrink-0 font-medium tabular-nums">{dt(line.amount)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
