import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, ChevronDown, LogOut, Moon, Package, Settings, Sun, UserPlus, UserX, CalendarClock } from 'lucide-react';
import { AppearanceQuick } from '@/components/AppearanceSettings';
import { EmptyState } from '@/components/ui/page';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAuth } from '@/context/AuthContext';
import { ROLE_LABEL } from '@/lib/roles';
import type { StaffAlert } from '@/lib/alerts';
import { isDark, useAppearance } from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { SETTINGS_ITEM, prefetchPage } from './navigation';

const iconButton =
  'relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-foreground/80 outline-none transition duration-200 hover:bg-card hover:text-foreground hover:shadow-level-1 focus-visible:ring-2 focus-visible:ring-ring active:scale-90';

export function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className={iconButton}>{children}</button>;
}

export function ThemeMenu() {
  const Icon = isDark(useAppearance((s) => s.mode)) ? Moon : Sun;
  return (
    <Popover>
      <PopoverTrigger aria-label="Apparence" title="Apparence" className={iconButton}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-80 gap-4 p-4">
        <PopoverTitle className="font-heading text-lg font-semibold">Apparence</PopoverTitle>
        <AppearanceQuick />
      </PopoverContent>
    </Popover>
  );
}

const ALERT_ICON = { stock: Package, arrivals: CalendarClock, staff: UserX, access: UserPlus } as const;

/** One line per alert, shared by the bell and the dashboard. */
export function AlertList({ alerts, onOpen }: { alerts: StaffAlert[]; onOpen?: () => void }) {
  if (alerts.length === 0) {
    return <EmptyState compact icon={CheckCircle2} title="Rien à signaler" description="Stock, arrivées et équipe sont en ordre." />;
  }
  return (
    <ul className="divide-y divide-border/70">
      {alerts.map((alert) => {
        const Icon = ALERT_ICON[alert.kind];
        return (
          <li key={alert.id}>
            <Link
              to={alert.to}
              onClick={onOpen}
              className="group flex items-center gap-3 px-5 py-3.5 outline-none transition-colors hover:bg-muted/70 focus-visible:bg-muted"
            >
              <span
                className={cn(
                  'grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-transform duration-300 ease-spring group-hover:scale-110',
                  alert.tone === 'danger' ? 'bg-error-soft text-error-ink' : 'bg-warning-soft text-warning-ink',
                )}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{alert.title}</span>
                <span className="block text-xs text-muted-foreground">{alert.detail}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AlertsMenu({ alerts }: { alerts: StaffAlert[] }) {
  const [open, setOpen] = useState(false);
  const count = alerts.length;
  const label = count > 0 ? `Alertes : ${count} à traiter` : 'Alertes : rien à signaler';
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={label} title={label} className={iconButton}>
        {/* A new key replays the ringing each time the number changes. */}
        <Bell key={count} className={cn('h-5 w-5 origin-top', count > 0 && 'animate-ring')} aria-hidden="true" />
        {count > 0 && (
          <span className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-none text-white ring-2 ring-background" aria-hidden="true">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(23rem,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0">
        <PopoverTitle className="border-b border-border px-5 py-3.5 font-heading text-lg font-semibold">Alertes</PopoverTitle>
        <div className="max-h-[min(26rem,60vh)] overflow-y-auto">
          <AlertList alerts={alerts} onOpen={() => setOpen(false)} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ProfileMenu({ canOpenSettings, onLogout }: { canOpenSettings: boolean; onLogout: () => void }) {
  const { user, role, isOwner, cachedPhotoURL } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Utilisateur';
  const entry = 'flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold outline-none transition-colors';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Menu du compte"
        className="group flex items-center gap-2.5 rounded-full p-1 outline-none transition duration-200 hover:bg-card hover:shadow-level-1 focus-visible:ring-2 focus-visible:ring-ring lg:pr-3"
      >
        <UserAvatar photoURL={cachedPhotoURL} displayName={user?.displayName || null} email={user?.email || null} size="md" />
        <span className="hidden min-w-0 text-left lg:block">
          <span className="block max-w-[160px] truncate text-sm font-bold leading-tight">{displayName}</span>
          <span className="block text-xs text-muted-foreground">{isOwner ? 'Propriétaire' : ROLE_LABEL[role]}</span>
        </span>
        <ChevronDown className={cn('hidden h-4 w-4 text-muted-foreground transition-transform duration-300 lg:block', open && 'rotate-180')} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-64 gap-1 p-2">
        <div className="border-b border-border px-3 pb-3 pt-2">
          <PopoverTitle className="truncate text-sm font-bold">{displayName}</PopoverTitle>
          <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
        </div>
        {canOpenSettings && (
          <button
            type="button"
            onMouseEnter={() => prefetchPage(SETTINGS_ITEM.path)}
            onClick={() => { setOpen(false); navigate(SETTINGS_ITEM.path); }}
            className={cn(entry, 'mt-1 hover:bg-muted focus-visible:bg-muted')}
          >
            <Settings className="h-[18px] w-[18px] text-muted-foreground" aria-hidden="true" />
            Paramètres
          </button>
        )}
        <button
          type="button"
          onClick={() => { setOpen(false); onLogout(); }}
          className={cn(entry, 'text-error-ink hover:bg-error-soft focus-visible:bg-error-soft')}
        >
          <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
          Se déconnecter
        </button>
      </PopoverContent>
    </Popover>
  );
}
