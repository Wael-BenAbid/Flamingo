import { doc, increment, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';
import { localDay } from './local-day';
import { describeBrowser, HEARTBEAT_MINUTES } from './tracking';

const INSTALL_KEY = 'flamingo_install_id';

/** Identifies this browser. It stays the same from one visit to the next. */
function installId(): string {
  try {
    const known = localStorage.getItem(INSTALL_KEY);
    if (known) return known;
    const created = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(INSTALL_KEY, created);
    return created;
  } catch {
    return 'private';
  }
}

const deviceRef = (uid: string) => doc(db, 'devices', `${uid}_${installId()}`);

const SESSION_KEY = 'flamingo_session';

/**
 * Records this sign-in, which the rules ask for while old mobile versions are
 * refused. Must come before the first read; never holds the page more than 3 seconds.
 */
export async function registerSession(user: User): Promise<void> {
  const write = async () => {
    const { claims } = await user.getIdTokenResult();
    const session = `${user.uid}_${claims.auth_time}`;
    if (localStorage.getItem(SESSION_KEY) === session) return;
    await setDoc(doc(db, 'app_sessions', session), { uid: user.uid, platform: 'web', build: 0, at: serverTimestamp() });
    localStorage.setItem(SESSION_KEY, session);
  };
  await Promise.race([write().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}

/**
 * Reports this browser while the page is on screen. Never disturbs the app:
 * without the matching Firestore rules it stops at the first refusal.
 */
export function reportDevice(user: User, role: string): () => void {
  let stopped = false;
  let first = true;
  let lastReport = 0;

  const report = async (minutes: number) => {
    if (stopped) return;
    lastReport = Date.now();
    try {
      await setDoc(deviceRef(user.uid), {
        uid: user.uid,
        installId: installId(),
        platform: 'web',
        deviceName: describeBrowser(navigator.userAgent),
        name: (user.displayName || '').slice(0, 100),
        email: user.email,
        role,
        online: true,
        lastSeenAt: serverTimestamp(),
        ...(first ? { connectedAt: serverTimestamp() } : {}),
        minutesByDay: { [localDay()]: increment(minutes) },
      }, { merge: true });
      first = false;
    } catch {
      stopped = true;
    }
  };

  const tick = () => { if (document.visibilityState === 'visible') void report(HEARTBEAT_MINUTES); };
  // Coming back to the page shows as online at once, without a write per tab switch.
  const onVisible = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastReport > 60_000) void report(0);
  };

  void report(0);
  const timer = window.setInterval(tick, HEARTBEAT_MINUTES * 60_000);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/** Marks this browser as disconnected. Never delays the sign-out by more than a second. */
export async function closeDevice(uid: string): Promise<void> {
  const write = setDoc(deviceRef(uid), { uid, online: false, lastSeenAt: serverTimestamp() }, { merge: true }).catch(() => undefined);
  await Promise.race([write, new Promise((resolve) => setTimeout(resolve, 1000))]);
}

/** Calls back as soon as an administrator turns this account off. */
export function watchBlocked(uid: string, onBlocked: () => void): () => void {
  return onSnapshot(
    doc(db, 'blocked_users', uid),
    { includeMetadataChanges: true },
    // The browser's own copy may be older than a reactivation: only the server decides.
    (snap) => { if (snap.exists() && !snap.metadata.fromCache) onBlocked(); },
    () => undefined,
  );
}
