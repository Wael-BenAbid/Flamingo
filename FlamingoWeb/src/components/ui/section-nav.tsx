import { useEffect, useId, useRef, type ComponentType } from 'react';
import { motion } from 'motion/react';
import type { LucideProps } from 'lucide-react';
import { cn } from '@/lib/utils';
import { slide } from './page';

export interface SectionNavItem<T extends string> {
  id: T;
  label: string;
  /** Second line, on wide screens. */
  hint?: string;
  icon: ComponentType<LucideProps>;
}

/** Sections of a page: a column on a computer, a strip that scrolls sideways on a phone. */
export function SectionNav<T extends string>({ label, items, value, onChange }: {
  label: string;
  items: readonly SectionNavItem<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  const pill = useId();
  const box = useRef<HTMLElement>(null);

  // The open section stays in sight in the strip.
  useEffect(() => {
    const item = box.current?.querySelector<HTMLElement>('[aria-current]');
    if (box.current && item) box.current.scrollTo({ left: item.offsetLeft - (box.current.clientWidth - item.offsetWidth) / 2, behavior: 'smooth' });
  }, [value]);

  return (
    <nav
      ref={box}
      aria-label={label}
      className="relative -mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:sticky lg:top-2 lg:self-start lg:overflow-visible lg:pb-0"
    >
      <ul className="flex gap-1.5 lg:flex-col">
        {items.map(({ id, label: name, hint, icon: Icon }) => {
          const active = id === value;
          return (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring lg:px-4 lg:py-3',
                  !active && 'hover:bg-card/80',
                )}
              >
                {active && <motion.span layoutId={pill} transition={slide} className="absolute inset-0 rounded-2xl border border-border bg-card shadow-level-2" aria-hidden="true" />}
                <span
                  className={cn(
                    'relative grid h-10 w-10 shrink-0 place-items-center rounded-xl transition duration-300 ease-spring group-hover:scale-105',
                    active ? 'bg-primary-gradient text-white' : 'bg-muted text-muted-foreground',
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="relative min-w-0 pr-1 lg:pr-0">
                  <span className="block whitespace-nowrap text-sm font-bold lg:truncate">{name}</span>
                  {hint && <span className="hidden truncate text-xs text-muted-foreground lg:block">{hint}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
