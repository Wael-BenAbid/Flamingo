import * as React from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { requestAccess, resolveAccess, watchAccess } from '../lib/access';
import { closeDevice, registerSession, reportDevice, watchBlocked } from '../lib/deviceSession';
import { USER_ROLES, type StaffRole } from '../../shared/constants';

export type UserRole = StaffRole;

interface CachedUserProfile {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  uid: string;
}

interface AuthContextType {
  user: User | null;
  cachedPhotoURL: string | null;
  role: UserRole;
  /** Alone accepts new people, gives roles and sees the tracking page. */
  isOwner: boolean;
  /** The role could not be read (no connection): the person may still have one. */
  accessUnknown: boolean;
  loading: boolean;
  /** An administrator turned this account off; shown on the login page. */
  accessBlocked: boolean;
  login: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmailPassword: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Cache keys
const PROFILE_CACHE_KEY = 'user_profile_cache';

function getCachedProfile(): CachedUserProfile | null {
  try {
    const cached = localStorage.getItem(PROFILE_CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}

function setCachedProfile(profile: CachedUserProfile): void {
  try {
    localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    console.warn('Failed to cache profile');
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [cachedPhotoURL, setCachedPhotoURL] = useState<string | null>(getCachedProfile()?.photoURL || null);
  const [role, setRole] = useState<UserRole>('none');
  const [isOwner, setIsOwner] = useState(false);
  const [accessUnknown, setAccessUnknown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessBlocked, setAccessBlocked] = useState(false);

  useEffect(() => {
    let activeRequestId = 0;
    let isMounted = true;

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      const requestId = ++activeRequestId;
      setLoading(true);

      const syncAuthState = async () => {
        if (!nextUser) {
          setUser(null);
          setRole(USER_ROLES.NONE);
          setIsOwner(false);
          setCachedPhotoURL(null);
          localStorage.removeItem(PROFILE_CACHE_KEY);
          if (isMounted && requestId === activeRequestId) {
            setLoading(false);
          }
          return;
        }

        // Cache profile on login
        const profileCache: CachedUserProfile = {
          displayName: nextUser.displayName,
          email: nextUser.email,
          photoURL: nextUser.photoURL,
          uid: nextUser.uid
        };

        setUser(nextUser);
        setCachedProfile(profileCache);
        setCachedPhotoURL(nextUser.photoURL);
        setRole(USER_ROLES.NONE);
        setIsOwner(false);
        setAccessUnknown(false);

        try {
          await registerSession(nextUser);
          const access = await resolveAccess(nextUser.uid);
          if (!isMounted || requestId !== activeRequestId) {
            return;
          }
          setRole(access.role);
          setIsOwner(access.isOwner);
          setAccessUnknown(access.unknown);
        } finally {
          if (isMounted && requestId === activeRequestId) {
            setLoading(false);
          }
        }
      };

      void syncAuthState();
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    return watchBlocked(user.uid, () => {
      setAccessBlocked(true);
      void signOut(auth);
    });
  }, [user]);

  // The owner may accept this person, or change the role, while the page is open.
  useEffect(() => {
    if (!user || loading || isOwner) return;
    return watchAccess(user.uid, (nextRole, owner) => {
      setRole(nextRole);
      setIsOwner(owner);
      setAccessUnknown(false);
    });
  }, [user, loading, isOwner]);

  useEffect(() => {
    if (!user || loading || accessUnknown || role !== USER_ROLES.NONE) return;
    void requestAccess(user);
  }, [user, loading, accessUnknown, role]);

  useEffect(() => {
    if (!user || loading || role === USER_ROLES.NONE) return;
    return reportDevice(user, role);
  }, [user, role, loading]);

  const loginWithGoogle = async () => {
    setAccessBlocked(false);
    const provider = new GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    provider.setCustomParameters({ prompt: 'select_account' });
    await signOut(auth).catch(() => undefined);
    await signInWithPopup(auth, provider);
  };

  const loginWithEmailPassword = async (email: string, password: string) => {
    setAccessBlocked(false);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const login = loginWithGoogle;

  const logout = async () => {
    if (user) await closeDevice(user.uid);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, cachedPhotoURL, role, isOwner, accessUnknown, loading, accessBlocked, login, loginWithGoogle, loginWithEmailPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
