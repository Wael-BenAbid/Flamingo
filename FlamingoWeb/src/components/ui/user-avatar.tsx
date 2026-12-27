import { memo, useState } from 'react';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
};

const lettersOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase();

/** Photo of the account, or the letters of its name when there is none or it does not load. */
export const UserAvatar = memo(function UserAvatar({ photoURL, displayName, email, size = 'md', className }: {
  photoURL: string | null;
  displayName: string | null;
  email: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-foreground/10 font-bold', SIZES[size], className)}>
      {photoURL && photoURL !== failed ? (
        // Without the referrer policy, Google answers "too many requests".
        <img
          src={photoURL}
          alt={displayName || email || 'Photo du compte'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          className="h-full w-full object-cover"
          onError={() => setFailed(photoURL)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-primary-gradient text-white">
          {(displayName && lettersOf(displayName)) || email?.charAt(0).toUpperCase() || 'U'}
        </div>
      )}
    </div>
  );
});

/** Letters of a name in a soft circle, for lists. */
export function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary-ink', className)} aria-hidden="true">
      {lettersOf(name) || '?'}
    </span>
  );
}
