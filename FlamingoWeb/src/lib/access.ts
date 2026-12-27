import {
  collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc, writeBatch, type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { USER_ROLES, type StaffRole } from '../../shared/constants';
import { db } from './firebase';
import { normalizeRole } from './roles';

/**
 * Who may enter, and as what. Nobody is known by e-mail address:
 *   owners/{uid}           the owner, written from the Firebase console only
 *   admin/{uid}            administrators, named by the owner
 *   workers/{uid}.role     everybody else, role given by the owner
 *   access_requests/{uid}  people waiting for the owner
 * firestore.rules enforces the same thing.
 */
export interface Access {
  role: StaffRole;
  isOwner: boolean;
  unknown: boolean;
}

export interface AccessRequest {
  id: string;
  uid: string;
  name: string;
  email: string | null;
  emailVerified: boolean;
  platform: 'web' | 'android' | 'ios';
  requestedAt?: Timestamp | null;
}

/** Staff category that goes with a role; administrators have no staff record. */
const CATEGORY: Partial<Record<StaffRole, string>> = {
  responsable: 'Responsable',
  cuisinier: 'Cuisinier',
  barman: 'Barman',
  serveur: 'Serveur',
};

const staffRole = (value: unknown): StaffRole => normalizeRole(value) ?? USER_ROLES.NONE;

export async function resolveAccess(uid: string): Promise<Access> {
  let unknown = false;
  const read = async (path: string) => {
    try {
      return await getDoc(doc(db, path, uid));
    } catch (error) {
      // A refusal is an answer; anything else means the server was not reached.
      if ((error as { code?: string }).code !== 'permission-denied') unknown = true;
      return null;
    }
  };
  const [owner, admin, worker] = await Promise.all([read('owners'), read('admin'), read('workers')]);
  const isOwner = owner?.exists() ?? false;
  const role = isOwner || admin?.exists() ? USER_ROLES.ADMIN : staffRole(worker?.data()?.role);
  return { role, isOwner, unknown: unknown && role === USER_ROLES.NONE };
}

/**
 * Follows the role given by the owner. Only the server's answer counts, never the browser's copy.
 * The owner is looked for too: on a slow start resolveAccess may have missed them.
 */
export function watchAccess(uid: string, onAccess: (role: StaffRole, isOwner: boolean) => void): () => void {
  let owner: boolean | null = null;
  let admin: boolean | null = null;
  let worker: StaffRole | null = null;
  const update = () => {
    if (owner) onAccess(USER_ROLES.ADMIN, true);
    else if (owner !== null && admin !== null && worker !== null) onAccess(admin ? USER_ROLES.ADMIN : worker, false);
  };
  const stops = [
    onSnapshot(doc(db, 'owners', uid), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache) return;
      owner = snap.exists();
      update();
    }, () => {
      owner = false;
      update();
    }),
    onSnapshot(doc(db, 'admin', uid), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache) return;
      admin = snap.exists();
      update();
    }, () => undefined),
    onSnapshot(doc(db, 'workers', uid), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache) return;
      worker = staffRole(snap.data()?.role);
      update();
    }, () => undefined),
  ];
  return () => stops.forEach((stop) => stop());
}

/** Tells the owner that this person would like to enter. */
export async function requestAccess(user: User): Promise<void> {
  try {
    const { claims } = await user.getIdTokenResult();
    await setDoc(doc(db, 'access_requests', user.uid), {
      uid: user.uid,
      name: (user.displayName || '').slice(0, 100),
      email: claims.email ?? null,
      emailVerified: claims.email_verified ?? false,
      platform: 'web',
      requestedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn("Demande d'accès non envoyée", error);
  }
}

export function watchRequests(onRequests: (requests: AccessRequest[]) => void, onError: () => void): () => void {
  return onSnapshot(
    collection(db, 'access_requests'),
    (snap) => onRequests(snap.docs
      .map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }) as AccessRequest)
      .sort((a, b) => (a.requestedAt?.toMillis() ?? 0) - (b.requestedAt?.toMillis() ?? 0))),
    onError,
  );
}

/**
 * Gives a role and closes the request. A person without staff record gets one with a
 * daily wage of 0, to fill in on the "Travailleurs" page; an existing wage is kept.
 */
export async function setPersonRole(
  person: { uid: string; name: string; email: string | null },
  role: StaffRole,
  hasStaffRecord: boolean,
): Promise<void> {
  const batch = writeBatch(db);
  const name = person.name.trim() || person.email || 'Compte sans nom';
  const adminRef = doc(db, 'admin', person.uid);
  const workerRef = doc(db, 'workers', person.uid);

  if (role === USER_ROLES.ADMIN) {
    batch.set(adminRef, { uid: person.uid, fullName: name, email: person.email, grantedAt: serverTimestamp() });
  } else {
    batch.delete(adminRef);
    const category = CATEGORY[role];
    if (hasStaffRecord) {
      batch.update(workerRef, { role, uid: person.uid, ...(category ? { category } : {}), updatedAt: serverTimestamp() });
    } else if (category) {
      batch.set(workerRef, {
        uid: person.uid, fullName: name.slice(0, 100), email: person.email, category, role,
        dailyWage: 0, totalAdvances: 0, totalPenalties: 0, totalPaid: 0, totalEarned: 0,
        attendanceCount: 0, currentPresence: 'absent',
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    }
  }
  batch.delete(doc(db, 'access_requests', person.uid));
  await batch.commit();
}

/** Refuses a person for good: they can no longer ask. "Réactiver l'accès" undoes it. */
export async function refuseRequest(request: AccessRequest, ownerUid: string): Promise<void> {
  await setDoc(doc(db, 'blocked_users', request.uid), {
    name: request.name, email: request.email, blockedAt: serverTimestamp(), blockedBy: ownerUid,
  });
  await deleteDoc(doc(db, 'access_requests', request.uid));
}
