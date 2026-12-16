import type { Timestamp } from 'firebase/firestore';
import { isAdminEmail } from '../../shared/constants';
import { localDay } from './local-day';

/** Every open app reports itself at this pace, on web, Android and iPhone. */
export const HEARTBEAT_MINUTES = 2;
/** Two missed reports and a margin: the app is closed or in the background. */
export const ONLINE_WINDOW_MS = 5 * 60_000;

export type Platform = 'web' | 'android' | 'ios';

/** devices/{uid}_{installId}: one app or browser used by one person. */
export interface Device {
  id: string;
  uid: string;
  installId: string;
  platform: Platform;
  deviceName: string;
  name: string;
  email: string | null;
  role: string;
  online: boolean;
  connectedAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
  minutesByDay?: Record<string, number>;
  /** Mobile apps only, e.g. "1.2 (3)". */
  appVersion?: string;
}

/** blocked_users/{uid}: the document exists while access is off. */
export interface BlockedUser {
  id: string;
  name?: string;
  email?: string | null;
  blockedAt?: Timestamp | null;
  blockedBy?: string;
}

export interface StaffMember {
  id: string;
  uid?: string | null;
  fullName?: string;
  email?: string;
  role?: string;
}

export interface Person {
  uid: string;
  name: string;
  email: string | null;
  role: string;
  devices: Device[];
  online: boolean;
  lastSeen: number;
  blocked: boolean;
  /** Built-in administrators cannot be blocked, or nobody could undo it. */
  permanent: boolean;
}

const millis = (t?: Timestamp | null) => t?.toMillis() ?? 0;

export function isOnline(device: Device, now: number): boolean {
  return device.online && now - millis(device.lastSeenAt) < ONLINE_WINDOW_MS;
}

/** Staff accounts, people seen on a device and blocked accounts, as one list. */
export function listPeople(devices: Device[], staff: StaffMember[], blocked: BlockedUser[], now: number): Person[] {
  const people = new Map<string, Person>();
  const entry = (uid: string, name?: string | null, email?: string | null, role?: string) => {
    const known = people.get(uid);
    const person = known ?? {
      uid, name: '', email: null, role: 'none', devices: [], online: false, lastSeen: 0, blocked: false, permanent: false,
    };
    person.name ||= name || '';
    person.email ||= email || null;
    if (person.role === 'none' && role) person.role = role;
    if (!known) people.set(uid, person);
    return person;
  };

  for (const s of staff) if (s.uid) entry(s.uid, s.fullName, s.email, s.role);
  for (const d of devices) {
    const person = entry(d.uid, d.name, d.email, d.role);
    person.devices.push(d);
    person.online ||= isOnline(d, now);
    person.lastSeen = Math.max(person.lastSeen, millis(d.lastSeenAt));
  }
  for (const b of blocked) entry(b.id, b.name, b.email).blocked = true;

  for (const person of people.values()) {
    person.name ||= person.email || 'Compte sans nom';
    person.permanent = isAdminEmail(person.email);
    // Access is off: the last report may be recent, but the session is closed.
    if (person.blocked) person.online = false;
    person.devices.sort((a, b) => millis(b.lastSeenAt) - millis(a.lastSeenAt));
  }
  return [...people.values()].sort(
    (a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen || a.name.localeCompare(b.name, 'fr'),
  );
}

/** The last `count` calendar days, oldest first. */
export function lastDays(count: number, today: Date = new Date()): string[] {
  return Array.from({ length: count }, (_, i) =>
    localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - i))));
}

export function minutesOn(devices: Device[], days: string[]): number {
  return devices.reduce((sum, d) => sum + days.reduce((s, day) => s + (d.minutesByDay?.[day] ?? 0), 0), 0);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}

export function formatLastSeen(at: number, now: number): string {
  if (!at) return 'Jamais vu';
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  const date = new Date(at);
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (localDay(date) === localDay(new Date(now))) return `Aujourd'hui à ${time}`;
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${time}`;
}

/** "Chrome sur Windows", from the browser's user agent. */
export function describeBrowser(ua: string): string {
  const browser =
    /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome'
    : /Safari/.test(ua) ? 'Safari'
    : 'Navigateur';
  const system =
    /iPhone/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) ? 'iPad'
    : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux'
    : null;
  return system ? `${browser} sur ${system}` : browser;
}
