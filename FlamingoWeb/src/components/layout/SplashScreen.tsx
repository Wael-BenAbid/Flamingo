import { Seascape } from '@/components/ui/seascape';
import { Skeleton } from '@/components/ui/skeleton';

/** The logo floating on the sea like a buoy. */
export function FloatingLogo({ className }: { className?: string }) {
  return (
    <span className={`block animate-bob ${className ?? ''}`}>
      <img
        src="/logo-flamingo.jpeg"
        alt=""
        width={112}
        height={112}
        className="h-24 w-24 rounded-full object-cover shadow-level-5 ring-4 ring-white/25 sm:h-28 sm:w-28"
      />
    </span>
  );
}

/** Full-screen loader shown while the session is being restored. */
export function SplashScreen({ title = 'Flamingo', message = 'Chargement de votre espace…' }: { title?: string; message?: string }) {
  return (
    <Seascape className="h-dvh w-full">
      <div role="status" className="flex h-full flex-col items-center justify-center gap-6 px-6 pb-[12vh] text-center">
        <FloatingLogo />
        <div>
          <p className="font-heading text-4xl font-bold">{title}</p>
          <p className="mt-1 text-white/85">{message}</p>
        </div>
      </div>
    </Seascape>
  );
}

/** Placeholder shown in the content area while a page's code is downloading. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Chargement de la page" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
