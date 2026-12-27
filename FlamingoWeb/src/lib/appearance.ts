import { useEffect } from 'react';
import { useReducedMotion } from 'motion/react';
import { create } from 'zustand';
import colors from '@/theme/colors.json';

export type ThemeMode = 'light' | 'dark' | 'auto';
export type AccentName = keyof typeof colors.accents;

export interface Appearance {
  mode: ThemeMode;
  accent: AccentName;
  /** Off: nothing moves, whatever the device says. */
  motion: boolean;
}

/** index.html reads the same key, so the page never flashes in the wrong colours. */
export const APPEARANCE_KEY = 'flamingo.appearance';
const DEFAULTS: Appearance = { mode: 'light', accent: 'corail', motion: true };

export const ACCENTS = Object.entries(colors.accents).map(([name, accent]) => ({
  name: name as AccentName,
  label: accent.label,
  gradient: `linear-gradient(120deg, ${accent.light.primary}, ${accent.light['primary-end']})`,
}));

/** Unknown or damaged values fall back to the default ones. */
export function parseAppearance(raw: string | null): Appearance {
  let saved: Partial<Appearance> = {};
  try {
    saved = (JSON.parse(raw ?? '{}') as Partial<Appearance> | null) ?? {};
  } catch {
    /* damaged value */
  }
  return {
    mode: saved.mode === 'dark' || saved.mode === 'auto' ? saved.mode : DEFAULTS.mode,
    accent: ACCENTS.some(({ name }) => name === saved.accent) ? saved.accent! : DEFAULTS.accent,
    motion: typeof saved.motion === 'boolean' ? saved.motion : DEFAULTS.motion,
  };
}

const deviceDark = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export const isDark = (mode: ThemeMode) => (mode === 'auto' ? deviceDark()?.matches ?? false : mode === 'dark');

function paint({ mode, accent, motion }: Appearance) {
  const root = document.documentElement;
  const dark = isDark(mode);
  root.classList.toggle('dark', dark);
  root.dataset.accent = accent;
  root.dataset.motion = motion ? 'on' : 'off';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', (dark ? colors.dark : colors.light).background);
}

const load = () => {
  try {
    return parseAppearance(window.localStorage.getItem(APPEARANCE_KEY));
  } catch {
    return DEFAULTS;
  }
};

interface AppearanceState extends Appearance {
  /** `from`: where the change was asked, to open the new colours from there. */
  change: (next: Partial<Appearance>, from?: Element | null) => void;
}

export const useAppearance = create<AppearanceState>((set, get) => ({
  ...load(),
  change: (next, from) => {
    const { mode, accent, motion } = { ...get(), ...next };
    const appearance = { mode, accent, motion };
    try {
      window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
    } catch {
      /* storage unavailable: kept until the page closes */
    }
    const apply = () => {
      paint(appearance);
      set(appearance);
    };
    const still = !motion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!from || still || !document.startViewTransition) return apply();

    const box = from.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    document.startViewTransition(apply).ready.then(
      () => document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
      () => undefined,
    );
  },
}));

/** Applies the saved theme, and follows the device in "auto". */
export function useApplyAppearance() {
  const { mode, accent, motion } = useAppearance();
  useEffect(() => {
    const apply = () => paint({ mode, accent, motion });
    apply();
    if (mode !== 'auto') return;
    const device = deviceDark();
    device?.addEventListener?.('change', apply);
    return () => device?.removeEventListener?.('change', apply);
  }, [mode, accent, motion]);
}

/** True when nothing should move: asked by the device or in Paramètres. */
export function useCalm() {
  const device = useReducedMotion();
  const motion = useAppearance((s) => s.motion);
  return !motion || !!device;
}
