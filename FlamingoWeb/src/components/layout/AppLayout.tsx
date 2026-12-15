import * as React from 'react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  CalendarDays,
  LogOut,
  Menu,
  MoreHorizontal,
  Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '../../lib/utils';
import { STAFF_FEATURE_ACCESS, type StaffRole } from '../../../shared/constants';
import {
  SETTINGS_ITEM,
  groupsForFeatures,
  navItemForPath,
  prefetchPage,
  type NavGroup,
  type NavItem,
} from './navigation';
import { PageSkeleton } from './SplashScreen';
import { ConfirmHost, Toaster } from '@/components/ui/feedback';

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrateur',
  responsable: 'Responsable',
  cuisinier: 'Cuisine',
  barman: 'Bar',
  serveur: 'Service',
};

const MOBILE_TAB_LIMIT = 4;

const todayLabel = () => {
  const label = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/**
 * Keeps staff inside the app when they press the browser's Back button from
 * the first page they opened: instead of leaving (and losing their session
 * view), a confirmation appears. Back between pages of the app works normally.
 */
function useLeaveGuard(onLeaveAttempt: () => void) {
  const callback = useRef(onLeaveAttempt);
  callback.current = onLeaveAttempt;

  useEffect(() => {
    const entryKey = (window.history.state as { key?: string } | null)?.key;
    const armGuard = () =>
      window.history.pushState({ ...window.history.state, flamingoGuard: true }, '', window.location.href);

    armGuard();
    const handlePopState = () => {
      const state = window.history.state as { key?: string; flamingoGuard?: boolean } | null;
      if (!state?.flamingoGuard && state?.key === entryKey) {
        armGuard();
        callback.current();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
}

function prefetchHandlers(path: string) {
  const prefetch = () => prefetchPage(path);
  return { onMouseEnter: prefetch, onFocus: prefetch, onTouchStart: prefetch };
}

const SIDEBAR_KEY = 'flamingo.sidebar.collapsed';

function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = useCallback(() => {
    setCollapsed((v) => {
      try {
        window.localStorage.setItem(SIDEBAR_KEY, v ? '0' : '1');
      } catch {
        /* storage unavailable: keep in memory only */
      }
      return !v;
    });
  }, []);
  return [collapsed, toggle] as const;
}

function SidebarLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return (
    <NavLink
      to={item.path}
      end
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      {...prefetchHandlers(item.path)}
      className={({ isActive }) =>
        cn(
          'group relative flex h-10 items-center gap-3 rounded-lg text-sm font-medium outline-none transition-colors duration-150',
          collapsed ? 'justify-center px-0' : 'px-3',
          'focus-visible:ring-2 focus-visible:ring-sidebar-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
          isActive
            ? 'text-white'
            : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="sidebar-active"
              className="absolute inset-0 rounded-lg bg-coral-strong"
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              aria-hidden="true"
            />
          )}
          <item.icon
            className="relative h-[18px] w-[18px] shrink-0"
            aria-hidden="true"
          />
          {!collapsed && <span className="relative truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  );
}

function Sidebar({
  groups,
  collapsed,
  onLogout,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  onLogout: () => void;
}) {
  const { user, role, cachedPhotoURL } = useAuth();
  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out md:flex',
        collapsed ? 'w-[76px]' : 'w-64',
      )}
    >
      <div className={cn('flex flex-col items-center border-b border-white/10 text-center', collapsed ? 'py-3' : 'px-4 pb-4 pt-5')}>
        <img
          src="/logo-flamingo.jpeg"
          alt=""
          width={64}
          height={64}
          className={cn('shrink-0 rounded-full object-cover ring-2 ring-white/15', collapsed ? 'h-10 w-10' : 'h-16 w-16')}
        />
        {!collapsed && (
          <>
            <p className="mt-2 text-lg font-bold leading-tight tracking-tight text-white">Flamingo</p>
            <p className="text-xs text-sidebar-foreground/70">Beach Club & Restaurant</p>
          </>
        )}
      </div>

      <nav
        aria-label="Navigation principale"
        className={cn('flex-1 space-y-5 overflow-y-auto pb-4 pt-3', collapsed ? 'px-3' : 'px-3')}
      >
        {groups.map((group) => (
          <div key={group.label}>
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-white/10" aria-hidden="true" />
            ) : (
              <p className="mb-1.5 px-3 text-xs font-medium text-sidebar-foreground/50">{group.label}</p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <SidebarLink key={item.path} item={item} collapsed={collapsed} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        {!collapsed && (
          <div className="mb-1 flex items-center gap-3 px-2 py-1.5">
            <span className="shrink-0 rounded-full ring-1 ring-white/35">
              <UserAvatar photoURL={cachedPhotoURL} displayName={user?.displayName || null} email={user?.email || null} size="md" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {user?.displayName || user?.email?.split('@')[0] || 'Utilisateur'}
              </p>
              <p className="text-xs text-sidebar-foreground/70">{ROLE_LABEL[role] ?? 'Équipe'}</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          aria-label="Déconnexion"
          title={collapsed ? 'Déconnexion' : undefined}
          className={cn(
            'flex h-11 w-full items-center gap-3 rounded-lg text-sm font-medium text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent/60 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-primary',
            collapsed ? 'justify-center' : 'px-3',
          )}
        >
          <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
          {!collapsed && 'Déconnexion'}
        </button>
      </div>
    </aside>
  );
}

function ProfileMenu({
  canOpenSettings,
  onLogout,
  variant,
}: {
  canOpenSettings: boolean;
  onLogout: () => void;
  variant: 'desktop' | 'mobile';
}) {
  const { user, role, cachedPhotoURL } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Utilisateur';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu du compte"
        className={cn(
          'flex items-center gap-3 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
          variant === 'desktop' ? 'py-1 pl-1 pr-3 hover:bg-muted' : 'p-0.5',
        )}
      >
        <UserAvatar
          photoURL={cachedPhotoURL}
          displayName={user?.displayName || null}
          email={user?.email || null}
          size={variant === 'desktop' ? 'md' : 'sm'}
        />
        {variant === 'desktop' && (
          <>
            <span className="hidden min-w-0 text-left lg:block">
              <span className="block max-w-[180px] truncate text-sm font-semibold leading-tight">{displayName}</span>
              <span className="block text-xs text-muted-foreground">{ROLE_LABEL[role] ?? 'Équipe'}</span>
            </span>
            <ChevronDown
              className={cn('h-4 w-4 text-muted-foreground transition-transform duration-200', open && 'rotate-180')}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: reduceMotion ? 0 : -6, scale: reduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -4, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-level-4"
          >
            <div className="border-b border-border px-4 py-3">
              <p className="truncate text-sm font-semibold">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <div className="p-1.5">
              {canOpenSettings && (
                <button
                  type="button"
                  role="menuitem"
                  onMouseEnter={() => prefetchPage(SETTINGS_ITEM.path)}
                  onClick={() => {
                    setOpen(false);
                    navigate(SETTINGS_ITEM.path);
                  }}
                  className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  Paramètres
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-destructive outline-none transition-colors hover:bg-destructive/10 focus-visible:bg-destructive/10"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Se déconnecter
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MobileTabBar({ items, onMore }: { items: NavItem[]; onMore: (() => void) | null }) {
  const tabClass = 'relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium outline-none transition-colors focus-visible:bg-muted';
  return (
    <nav
      aria-label="Navigation principale"
      className="flex border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-card/80 md:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end
          {...prefetchHandlers(item.path)}
          className={({ isActive }) => cn(tabClass, isActive ? 'text-navy' : 'text-muted-foreground')}
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  layoutId="tab-active"
                  className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-coral"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  aria-hidden="true"
                />
              )}
              <item.icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
            </>
          )}
        </NavLink>
      ))}
      {onMore && (
        <button type="button" onClick={onMore} className={cn(tabClass, 'text-muted-foreground')}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>Plus</span>
        </button>
      )}
    </nav>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();

  const allowed = STAFF_FEATURE_ACCESS[role as StaffRole] || [];
  const groups = groupsForFeatures(allowed);
  const flatItems = groups.flatMap((g) => g.items);
  const canOpenSettings = allowed.includes(SETTINGS_ITEM.feature);
  const current = navItemForPath(location.pathname);
  const currentGroup = groups.find((g) => g.items.some((i) => i.path === location.pathname));

  const needsMore = flatItems.length > MOBILE_TAB_LIMIT + 1;
  const mobileTabs = needsMore ? flatItems.slice(0, MOBILE_TAB_LIMIT) : flatItems;

  useLeaveGuard(useCallback(() => setLeaveDialogOpen(true), []));

  // Each page starts at the top, and the browser tab names the current page.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    document.title = current ? `${current.label} · Flamingo` : 'Flamingo';
    setMoreOpen(false);
  }, [location.pathname, current]);

  // Warm up the other pages this role can open once the current one is idle.
  useEffect(() => {
    const paths = flatItems.map((i) => i.path);
    const run = () => paths.forEach(prefetchPage);
    // Safari has no requestIdleCallback.
    const idle = window as Partial<Pick<Window, 'requestIdleCallback' | 'cancelIdleCallback'>>;
    if (idle.requestIdleCallback && idle.cancelIdleCallback) {
      const id = idle.requestIdleCallback(run, { timeout: 4000 });
      return () => idle.cancelIdleCallback?.(id);
    }
    const id = setTimeout(run, 2500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const handleLogout = async () => {
    setLogoutDialogOpen(false);
    setLeaveDialogOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Aller au contenu
      </a>

      <Sidebar groups={groups} collapsed={collapsed} onLogout={() => setLogoutDialogOpen(true)} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:h-16 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
              aria-expanded={!collapsed}
              className="-ml-2 hidden h-11 w-11 shrink-0 place-items-center rounded-lg outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring md:grid"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <img
              src="/logo-flamingo.jpeg"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-primary/15 md:hidden"
            />
            {/* Breadcrumb, not a heading: each page renders its own title. */}
            <div className="min-w-0">
              <nav aria-label="Fil d'Ariane" className="flex min-w-0 items-center gap-1.5 text-sm md:text-[15px]">
                {currentGroup && currentGroup.label !== current?.label && (
                  <>
                    <span className="hidden shrink-0 text-muted-foreground sm:inline">{currentGroup.label}</span>
                    <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/60 sm:inline" aria-hidden="true" />
                  </>
                )}
                <span aria-current="page" className="truncate font-semibold tracking-tight">
                  {current?.label ?? 'Flamingo'}
                </span>
              </nav>
            </div>
            <p className="ml-2 hidden h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium lg:flex">
              <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {todayLabel()}
            </p>
          </div>

          <div className="hidden md:block">
            <ProfileMenu variant="desktop" canOpenSettings={canOpenSettings} onLogout={() => setLogoutDialogOpen(true)} />
          </div>
          <div className="md:hidden">
            <ProfileMenu variant="mobile" canOpenSettings={canOpenSettings} onLogout={() => setLogoutDialogOpen(true)} />
          </div>
        </header>

        {/* Page */}
        <main
          id="main-content"
          ref={scrollRef}
          tabIndex={-1}
          className="flex-1 overflow-y-auto overscroll-contain outline-none [scrollbar-gutter:stable]"
        >
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8"
          >
            <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
          </motion.div>
        </main>

        <MobileTabBar items={mobileTabs} onMore={needsMore ? () => setMoreOpen(true) : null} />
      </div>

      {/* Mobile: every page the role can open */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="pb-0">
            <SheetTitle>Toutes les pages</SheetTitle>
          </SheetHeader>
          <div className="space-y-5 overflow-y-auto px-4 pb-2">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  {group.label}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end
                      className={({ isActive }) =>
                        cn(
                          'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center text-xs font-medium transition-colors',
                          isActive
                            ? 'border-navy bg-navy text-white'
                            : 'border-border bg-card text-foreground/80 active:bg-muted',
                        )
                      }
                    >
                      <item.icon className="h-5 w-5" aria-hidden="true" />
                      <span className="leading-tight">{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <Toaster />
      <ConfirmHost />

      {/* Back button on the first page */}
      <AlertDialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Quitter l'application ?</AlertDialogTitle>
            <AlertDialogDescription>Vous allez être déconnecté de Flamingo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Rester</AlertDialogCancel>
            <Button variant="destructive" onClick={handleLogout}>Quitter</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Logout from the account menu */}
      <AlertDialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Se déconnecter ?</AlertDialogTitle>
            <AlertDialogDescription>Vous devrez vous reconnecter pour continuer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <Button variant="destructive" onClick={handleLogout}>Se déconnecter</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
