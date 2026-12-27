import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from './firebase';

export function generateTemporaryPassword(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

const PROBLEMS: Record<string, string> = {
  'auth/email-already-in-use': 'Cette adresse a déjà un compte. Choisissez « Compte déjà créé », ou une autre adresse.',
  'auth/invalid-email': "Cette adresse e-mail n'est pas valide.",
  'auth/missing-email': "Entrez l'adresse e-mail.",
  'auth/weak-password': 'Le mot de passe doit avoir au moins 6 caractères.',
  'auth/operation-not-allowed': 'La création de comptes par e-mail est désactivée dans Firebase.',
  'auth/too-many-requests': 'Trop de tentatives. Attendez quelques minutes, puis réessayez.',
};

const toReadable = (error: unknown) =>
  new Error(PROBLEMS[(error as { code?: string })?.code ?? ''] ?? 'Vérifiez la connexion, puis réessayez.');

async function createAuthUser(email: string, password: string): Promise<{ uid: string; email: string }> {
  // Secondary app so admin stays signed in while the new account is created.
  const secondaryApp = initializeApp(
    {
      apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId:             import.meta.env.VITE_FIREBASE_APP_ID,
    },
    `staff-creation-${Date.now()}`,
  );
  try {
    const secondaryAuth = getAuth(secondaryApp);
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    return { uid: cred.user.uid, email: cred.user.email ?? email };
  } catch (error) {
    throw toReadable(error);
  } finally {
    await deleteApp(secondaryApp);
  }
}

/** The person picks the new password from the e-mail Firebase sends. */
export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw toReadable(error);
  }
}

export async function createStaffAccount(input: {
  email: string;
  password: string;
  displayName: string;
  role: string;
  category?: string;
}) {
  const email = input.email.trim();
  const password = input.password.trim();

  if (!email) throw new Error(PROBLEMS['auth/missing-email']);
  if (password.length < 6) throw new Error(PROBLEMS['auth/weak-password']);

  const result = await createAuthUser(email, password);
  return { uid: result.uid, email: result.email, password };
}
