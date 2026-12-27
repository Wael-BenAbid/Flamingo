import { localDay } from './local-day';

export type Presence = 'present' | 'half' | 'absent' | 'off';

export const PRESENCES: { value: Presence; label: string; short: string; dot: string; chosen: string }[] = [
  { value: 'present', label: 'Présent', short: 'Présent', dot: 'bg-success', chosen: 'bg-success-soft text-success-ink' },
  { value: 'half', label: 'Demi-journée', short: '½ jour', dot: 'bg-warning', chosen: 'bg-warning-soft text-warning-ink' },
  { value: 'absent', label: 'Absent', short: 'Absent', dot: 'bg-error', chosen: 'bg-error-soft text-error-ink' },
  { value: 'off', label: 'Repos', short: 'Repos', dot: 'bg-muted-foreground/60', chosen: 'bg-muted text-foreground' },
];

export const presenceOf = (value: unknown) => PRESENCES.find((presence) => presence.value === value) ?? null;

/** Presence noted for today. The record keeps the last one, which may be yesterday's: then it is null. */
export const presenceToday = (worker: { currentPresence?: string; lastPresenceDate?: string }, today = localDay()) =>
  worker.lastPresenceDate === today ? presenceOf(worker.currentPresence) : null;
