import { useId } from 'react';
import { motion } from 'motion/react';
import { Check, MonitorSmartphone, Moon, Sun } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Segmented, slide } from '@/components/ui/page';
import { Switch } from '@/components/ui/switch';
import { ACCENTS, useAppearance, type AccentName, type ThemeMode } from '@/lib/appearance';
import { cn } from '@/lib/utils';

export const MODES = [
  { value: 'light', label: 'Clair', hint: 'Lisible en plein soleil', icon: Sun },
  { value: 'dark', label: 'Sombre', hint: 'Doux le soir', icon: Moon },
  { value: 'auto', label: 'Automatique', hint: "Comme l'appareil", icon: MonitorSmartphone },
] as const satisfies readonly { value: ThemeMode; label: string; hint: string; icon: typeof Sun }[];

/** A tiny Flamingo page, painted with the real colours of the theme. */
function Miniature({ dark, accent, half }: { dark: boolean; accent: AccentName; half?: boolean }) {
  return (
    <span
      className={cn(dark ? 'dark' : 'light', 'absolute inset-0 flex gap-2 bg-background p-2.5')}
      data-accent={accent}
      style={half ? { clipPath: 'polygon(58% 0, 100% 0, 100% 100%, 42% 100%)' } : undefined}
    >
      <span className="flex w-1/4 flex-col gap-1.5 rounded-lg bg-sidebar-gradient p-1.5">
        <span className="h-2 rounded-full bg-primary-gradient" />
        <span className="h-1.5 rounded-full bg-white/25" />
        <span className="h-1.5 w-3/4 rounded-full bg-white/25" />
      </span>
      <span className="flex flex-1 flex-col gap-2">
        <span className="h-2 w-1/2 rounded-full bg-foreground/80" />
        <span className="grid flex-1 grid-cols-2 gap-1.5">
          <span className="rounded-lg border border-border bg-card" />
          <span className="rounded-lg border border-border bg-card" />
        </span>
        <span className="flex h-2/5 items-end gap-1 rounded-lg border border-border bg-card p-1.5">
          {[45, 70, 55, 100].map((height, i) => (
            <span key={height} className={cn('flex-1 rounded-sm', i === 3 ? 'bg-primary-gradient' : 'bg-bar')} style={{ height: `${height}%` }} />
          ))}
        </span>
      </span>
    </span>
  );
}

export function ModeCards() {
  const { mode, accent, change } = useAppearance();
  return (
    <div role="radiogroup" aria-label="Thème" className="grid gap-3 sm:grid-cols-3">
      {MODES.map(({ value, label, hint, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={mode === value}
          onClick={(event) => change({ mode: value }, event.currentTarget)}
          className={cn(
            'group flex items-center gap-4 rounded-2xl border-2 bg-card p-2.5 text-left transition duration-300 ease-standard hover:-translate-y-1 hover:shadow-level-3 sm:flex-col sm:items-stretch sm:gap-3',
            mode === value ? 'border-primary shadow-level-2' : 'border-border',
          )}
        >
          <span className="relative block h-20 w-32 shrink-0 overflow-hidden rounded-xl border border-border sm:h-28 sm:w-full" aria-hidden="true">
            <Miniature dark={value === 'dark'} accent={accent} />
            {value === 'auto' && <Miniature dark accent={accent} half />}
          </span>
          <span className="flex min-w-0 items-center gap-2.5 sm:px-1 sm:pb-1">
            <Icon className={cn('h-5 w-5 shrink-0', mode === value ? 'text-primary-ink' : 'text-muted-foreground')} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-bold">{label}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function AccentPicker({ className }: { className?: string }) {
  const { accent, change } = useAppearance();
  const halo = useId();
  return (
    <div role="radiogroup" aria-label="Couleur" className={cn('grid grid-cols-4 gap-2', className)}>
      {ACCENTS.map(({ name, label, gradient }) => {
        const active = accent === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={(event) => change({ accent: name }, event.currentTarget)}
            className="group flex flex-col items-center gap-2 rounded-2xl py-2 text-xs font-semibold"
          >
            <span className="relative grid h-12 w-12 place-items-center">
              {active && <motion.span layoutId={halo} transition={slide} className="absolute inset-0 rounded-full border-2 border-primary-ink" aria-hidden="true" />}
              <span
                className="grid h-9 w-9 place-items-center rounded-full text-white transition-transform duration-300 ease-spring group-hover:scale-110 group-active:scale-90"
                style={{ backgroundImage: gradient }}
                aria-hidden="true"
              >
                {active && <Check className="h-4 w-4 animate-rise" strokeWidth={3} />}
              </span>
            </span>
            <span className={active ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MotionSwitch({ hint }: { hint?: string }) {
  const { motion: moving, change } = useAppearance();
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <Label htmlFor={id} className="text-sm font-semibold">Animations</Label>
        {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={moving} onCheckedChange={(next) => change({ motion: next })} />
    </div>
  );
}

/** Same settings in a small format, for the menu of the header. */
export function AppearanceQuick() {
  const { mode, change } = useAppearance();
  return (
    <div className="space-y-4">
      <Segmented
        label="Thème"
        value={mode}
        onChange={(next, from) => change({ mode: next }, from)}
        options={MODES.map(({ value, label, icon: Icon }) => ({
          value,
          label: <><Icon className="h-4 w-4" aria-hidden="true" />{value === 'auto' ? 'Auto' : label}</>,
        }))}
        className="flex w-full"
      />
      <AccentPicker />
      <MotionSwitch />
    </div>
  );
}
