import { cn } from '@/lib/utils';

/** A bar that fills up. `share` and `mark` (a limit drawn on it) go from 0 to 1. The figures are written beside it. */
export function Meter({ share, mark, tone = 'bg-success', className }: { share: number; mark?: number; tone?: string; className?: string }) {
  const filled = Math.min(1, Math.max(0, share));
  return (
    <div className={cn('relative h-3 overflow-hidden rounded-full bg-muted', className)} role="presentation">
      <div
        className={cn('h-full rounded-full transition duration-1000 ease-standard', tone)}
        style={{ transform: `translateX(${filled * 100 - 100}%)` }}
      />
      {!!mark && <span className="absolute inset-y-0 w-0.5 bg-foreground/60" style={{ left: `${mark * 100}%` }} />}
    </div>
  );
}
