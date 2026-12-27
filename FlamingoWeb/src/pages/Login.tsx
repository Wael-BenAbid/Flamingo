import * as React from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FloatingLogo, SplashScreen } from '@/components/layout/SplashScreen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Seascape } from '@/components/ui/seascape';
import { ROLE_HOME_ROUTE, USER_ROLES, type StaffRole } from '../../shared/constants';

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.28a12 12 0 0 0 0 10.76l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.53 11.53 0 0 0 12 0 12 12 0 0 0 1.28 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77z" />
    </svg>
  );
}

function getLoginErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: string }).code)
    : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou mot de passe incorrect.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'La connexion Google a été annulée.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessayez plus tard.';
    default:
      return 'Impossible de vous connecter. Vérifiez vos identifiants.';
  }
}

export default function Login() {
  const { user, role, loginWithEmailPassword, loginWithGoogle, loading, accessBlocked, accessUnknown, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const redirectTarget = user && role !== USER_ROLES.NONE
    ? ROLE_HOME_ROUTE[role as StaffRole] || '/'
    : null;

  useEffect(() => {
    if (!loading && redirectTarget) {
      navigate(redirectTarget, { replace: true });
    }
  }, [loading, navigate, redirectTarget]);

  // The account was refused after the password was accepted: give the form back.
  useEffect(() => {
    if (accessBlocked) setSubmitting(false);
  }, [accessBlocked]);

  useEffect(() => {
    const savedEmail = localStorage.getItem('remember_email');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  if (loading) return <SplashScreen message="Vérification de votre session…" />;
  if (user && redirectTarget) return <SplashScreen title="Bienvenue" message="Ouverture de votre espace…" />;

  if (user) {
    return (
      <Shore title={accessUnknown ? 'Rôle non vérifié' : 'En attente du propriétaire'} subtitle={`Connecté avec ${user.email || 'votre compte'}`}>
        <p role="status" className="text-muted-foreground">
          {accessUnknown
            ? 'La connexion est trop faible pour lire votre rôle. Vérifiez le réseau, puis réessayez.'
            : "Votre demande d'accès est envoyée. Le propriétaire doit l'accepter et choisir votre rôle : cette page s'ouvrira alors toute seule."}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {accessUnknown && <Button type="button" onClick={() => window.location.reload()}>Réessayer</Button>}
          <Button type="button" variant="outline" onClick={logout}>Se déconnecter</Button>
        </div>
      </Shore>
    );
  }

  const handleEmailLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Veuillez saisir votre adresse e-mail et votre mot de passe.');
      return;
    }

    if (rememberMe) {
      localStorage.setItem('remember_email', email.trim());
    } else {
      localStorage.removeItem('remember_email');
    }

    setSubmitting(true);
    try {
      await loginWithEmailPassword(email, password);
    } catch (authError) {
      setError(getLoginErrorMessage(authError));
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);

    try {
      await loginWithGoogle();
    } catch (authError) {
      setError(getLoginErrorMessage(authError));
    } finally {
      setSubmitting(false);
    }
  };

  const message = error ?? (accessBlocked ? 'Votre accès a été désactivé. Contactez un administrateur.' : null);

  return (
    <Shore title="Connexion" subtitle="Avec votre e-mail et votre mot de passe, ou avec Google.">
      <form className="space-y-5" onSubmit={handleEmailLogin}>
        <div className="space-y-2">
          <Label htmlFor="email" className="font-semibold">Adresse e-mail</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="exemple@flamingo.com"
              className="h-[52px] rounded-2xl pl-12"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="font-semibold">Mot de passe</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              className="h-[52px] rounded-2xl pl-12 pr-14"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Cacher le mot de passe' : 'Voir le mot de passe'}
              className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Checkbox id="remember" checked={rememberMe} onCheckedChange={(checked) => setRememberMe(!!checked)} disabled={submitting} />
          <Label htmlFor="remember" className="text-muted-foreground">Se souvenir de mon e-mail</Label>
        </div>

        {message && (
          <div role="alert" className="flex animate-rise items-start gap-3 rounded-2xl bg-error-soft px-4 py-3 text-sm font-medium text-error-ink">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{message}</p>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />}
          Connexion
        </Button>
      </form>

      <div className="my-6 flex items-center gap-4 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        ou
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={handleGoogleLogin} disabled={submitting}>
        {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <GoogleIcon className="size-5" />}
        Continuer avec Google
      </Button>
    </Shore>
  );
}

/** The sea on one side, the form on the beach. */
function Shore({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      <Seascape className="shrink-0 lg:min-h-dvh lg:flex-1">
        <div className="flex h-full flex-col items-start justify-between gap-4 p-6 pb-16 lg:p-14">
          <FloatingLogo />
          <div className="lg:max-w-xl">
            <p className="font-heading text-4xl font-bold leading-none sm:text-5xl lg:text-7xl">Flamingo</p>
            <p className="mt-2 text-base text-white/90 lg:mt-4 lg:text-xl">Beach Club & Restaurant</p>
          </div>
        </div>
      </Seascape>
      <div className="relative -mt-8 flex flex-1 flex-col items-center rounded-t-[2rem] bg-background px-6 pb-8 pt-10 lg:mt-0 lg:w-[34rem] lg:flex-none lg:justify-center lg:rounded-none lg:px-14">
        <div className="stagger w-full max-w-[25rem]">
          <h1 className="text-4xl font-bold">{title}</h1>
          <p className="mb-8 mt-2 text-muted-foreground">{subtitle}</p>
          <div>{children}</div>
        </div>
        <p className="mt-auto pt-10 text-xs text-muted-foreground lg:absolute lg:bottom-8">© 2026 Flamingo, créé par wael_ben_abid</p>
      </div>
    </main>
  );
}
