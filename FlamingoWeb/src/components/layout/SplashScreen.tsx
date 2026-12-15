import { Skeleton } from '@/components/ui/skeleton';

/** Full-screen branded loader shown while the session is being restored. */
export function SplashScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-dvh w-full flex-col items-center justify-center gap-6 bg-background text-foreground"
    >
      <div className="relative">
        <span className="absolute inset-0 rounded-2xl bg-primary/25 motion-safe:animate-ping" aria-hidden="true" />
        <img
          src="/logo-flamingo.jpeg"
          alt=""
          width={64}
          height={64}
          className="relative h-16 w-16 rounded-2xl object-cover shadow-level-3 ring-1 ring-primary/20"
        />
      </div>
      <div className="flex flex-col items-center gap-1">
        <p className="text-base font-semibold tracking-tight">Flamingo</p>
        <p className="text-sm text-muted-foreground">Chargement de votre espace…</p>
      </div>
    </div>
  );
}

/** Placeholder shown in the content area while a page's code is downloading. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Chargement de la page" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
