import { create } from 'zustand';
import { toast } from '@/components/ui/feedback';
import { chime } from './sound';

/** Chosen in Paramètres and kept on this device. They work while the site is open. */
export interface NotificationChoices {
  reservations: boolean;
  stock: boolean;
  access: boolean;
  sound: boolean;
  /** System notifications, when the site is open but hidden behind something else. */
  browser: boolean;
}

export const NOTIFICATIONS_KEY = 'flamingo.notifications';
const DEFAULTS: NotificationChoices = { reservations: true, stock: true, access: true, sound: false, browser: false };

export function parseChoices(raw: string | null): NotificationChoices {
  let saved: Partial<Record<string, unknown>> = {};
  try {
    saved = (JSON.parse(raw ?? '{}') as typeof saved | null) ?? {};
  } catch {
    /* damaged value */
  }
  const choice = (key: keyof NotificationChoices) => (typeof saved[key] === 'boolean' ? (saved[key] as boolean) : DEFAULTS[key]);
  return {
    reservations: choice('reservations'), stock: choice('stock'), access: choice('access'),
    sound: choice('sound'), browser: choice('browser'),
  };
}

const load = () => {
  try {
    return parseChoices(window.localStorage.getItem(NOTIFICATIONS_KEY));
  } catch {
    return DEFAULTS;
  }
};

interface NotificationState {
  choices: NotificationChoices;
  choose: (next: Partial<NotificationChoices>) => void;
}

export const useNotifications = create<NotificationState>((set, get) => ({
  choices: load(),
  choose: (next) => {
    const choices = { ...get().choices, ...next };
    set({ choices });
    try {
      window.localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(choices));
    } catch {
      /* storage unavailable: kept until the page closes */
    }
  },
}));

function showInSystem(title: string, body: string): boolean {
  try {
    const notification = new Notification(title, { body, icon: '/logo-flamingo.jpeg', lang: 'fr' });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    // Chrome on Android has the permission but refuses notifications without a service worker.
    return false;
  }
}

export type BrowserAnswer = 'granted' | 'denied' | 'unsupported';

/** Asks the browser, then shows a first notification to be sure that it works. */
export async function allowBrowserNotifications(): Promise<BrowserAnswer> {
  if (!('Notification' in window)) return 'unsupported';
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  return showInSystem('Flamingo', 'Les notifications sont activées.') ? 'granted' : 'unsupported';
}

/** Tells the person about something new, in the ways chosen in Paramètres. */
export function notify(kind: 'reservations' | 'stock' | 'access', title: string, detail: string) {
  const { choices } = useNotifications.getState();
  if (!choices[kind]) return;
  if (kind === 'stock') toast.warning(title, detail);
  else toast.info(title, detail);
  if (choices.sound) chime([784, 1047], 0.25);
  if (choices.browser && document.hidden && Notification.permission === 'granted') showInSystem(title, detail);
}
