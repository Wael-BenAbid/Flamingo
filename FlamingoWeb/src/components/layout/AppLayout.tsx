import * as React from 'react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronRight, LayoutGrid, LogOut, PanelLeft, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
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
import { slide } from '@/components/ui/page';
import { useAlerts } from '@/hooks/useAlerts';
import { cn } from '../../lib/utils';
import { featuresFor, type StaffRole } from '../../../shared/constants';
import {
  SETTINGS_ITEM,
  groupsForFeatures,
  navItemForPath,
  prefetchPage,
  type NavGroup,
  type NavItem,
} from './navigation';
import { CommandPalette } from './CommandPalette';
import { AlertsMenu, HeaderButton, ProfileMenu, ThemeMenu } from './HeaderMenus';
import { PageSkeleton } from './SplashScreen';
import { ConfirmHost, Toaster } from '@/components/ui/feedback';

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
      // Folded at first on a tablet held upright, where the page needs the room.
      const chosen = window.localStorage.getItem(SIDEBAR_KEY);
      return chosen ? chosen === '1' : window.innerWidth < 1024;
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
          'group relative flex h-11 items-center gap-3 rounded-2xl text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/80',
          collapsed ? 'justify-center' : 'px-3.5',
          isActive ? 'text-white' : 'text-sidebar-foreground/75 hover:bg-white/10 hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span layoutId="sidebar-active" transition={slide} className="absolute inset-0 rounded-2xl bg-primary-gradient shadow-glow" aria-hidden="true" />
          )}
          <item.icon className="relative h-[19px] w-[19px] shrink-0 transition-transform duration-300 ease-spring group-hover:scale-110" aria-hidden="true" />
          {!collapsed && <span className="relative truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  );
}

function Sidebar({
  groups,
  canOpenSettings,
  collapsed,
  onLogout,
}: {
  groups: NavGroup[];
  canOpenSettings: boolean;
  collapsed: boolean;
  onLogout: () => void;
}) {
  return (
    <aside
      className={cn(
        'relative isolate my-3 ml-3 hidden shrink-0 flex-col overflow-hidden rounded-3xl bg-sidebar-gradient text-sidebar-foreground shadow-level-3 transition-[width] duration-300 ease-standard md:flex',
        collapsed ? 'w-[76px]' : 'w-64',
      )}
    >
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-10 h-28 w-full text-white/[0.05]" aria-hidden="true">
        <path d="M0 40C150 0 450 80 600 40V120H0Z" fill="currentColor" />
        <path d="M0 74C150 104 450 44 600 74V120H0Z" fill="currentColor" />
      </svg>

      <div className={cn('flex items-center gap-3', collapsed ? 'justify-center py-4' : 'px-5 pb-4 pt-5')}>
        <img src="/logo-flamingo.jpeg" alt="" width={48} height={48} className={cn('shrink-0 rounded-full object-cover ring-2 ring-white/20', collapsed ? 'h-11 w-11' : 'h-12 w-12')} />
        {!collapsed && (
          <div className="min-w-0">
            <p className="font-heading text-2xl font-bold leading-7 text-white">Flamingo</p>
            <p className="truncate text-xs text-sidebar-foreground/75">Beach Club & Restaurant</p>
          </div>
        )}
      </div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-4 overflow-y-auto px-3 pb-4 [scrollbar-width:none]">
        {groups.map((group) => (
          <div key={group.label}>
            {collapsed ? (
              <div className="mx-3 mb-2 border-t border-white/10" aria-hidden="true" />
            ) : group.items.length > 1 && (
              <p className="mb-1 px-3.5 text-xs font-medium text-sidebar-foreground/60">{group.label}</p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <SidebarLink key={item.path} item={item} collapsed={collapsed} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        {canOpenSettings && <SidebarLink item={SETTINGS_ITEM} collapsed={collapsed} />}
        <button
          type="button"
          onClick={onLogout}
          aria-label="Déconnexion"
          title={collapsed ? 'Déconnexion' : undefined}
          className={cn(
            'flex h-11 w-full items-center gap-3 rounded-2xl text-sm font-semibold text-sidebar-foreground/75 outline-none transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/80',
            collapsed ? 'justify-center' : 'px-3.5',
          )}
        >
          <LogOut className="h-[19px] w-[19px]" aria-hidden="true" />
          {!collapsed && 'Déconnexion'}
        </button>
      </div>
    </aside>
  );
}

function MobileTabBar({ items, onMore }: { items: NavItem[]; onMore: (() => void) | null }) {
  const tab = 'relative flex min-h-[58px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] px-1 text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <nav
      aria-label="Navigation principale"
      className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] mt-1 flex rounded-[26px] border border-border bg-card p-1.5 shadow-level-4 md:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end
          {...prefetchHandlers(item.path)}
          className={({ isActive }) => cn(tab, isActive ? 'text-primary-ink' : 'text-muted-foreground')}
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span layoutId="tab-active" transition={slide} className="absolute inset-0 rounded-[20px] bg-primary-soft" aria-hidden="true" />
              )}
              <item.icon className={cn('relative h-[22px] w-[22px] transition-transform duration-300 ease-spring', isActive && '-translate-y-0.5 scale-110')} aria-hidden="true" />
              <span className="relative max-w-full truncate">{item.shortLabel ?? item.label}</span>
            </>
          )}
        </NavLink>
      ))}
      {onMore && (
        <button type="button" onClick={onMore} className={cn(tab, 'text-muted-foreground')}>
          <LayoutGrid className="h-[22px] w-[22px]" aria-hidden="true" />
          <span>Plus</span>
        </button>
      )}
    </nav>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { role, isOwner, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();

  const allowed = featuresFor(role as StaffRole, isOwner);
  const groups = groupsForFeatures(allowed);
  // Stock, arrivals and staff: only the roles that see the dashboard may read them all.
  const seesAlerts = allowed.includes('dashboard');
  const alerts = useAlerts(seesAlerts);
  const flatItems = groups.flatMap((g) => g.items);
  const canOpenSettings = allowed.includes(SETTINGS_ITEM.feature);
  const current = navItemForPath(location.pathname);
  const currentGroup = groups.find((g) => g.items.some((i) => i.path === location.pathname));

  const allPages = canOpenSettings ? [...groups, { label: 'Réglages', items: [SETTINGS_ITEM] }] : groups;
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = async () => {
    setLogoutDialogOpen(false);
    setLeaveDialogOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="horizon flex h-dvh overflow-hidden bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Aller au contenu
      </a>

      <Sidebar groups={groups} canOpenSettings={canOpenSettings} collapsed={collapsed} onLogout={() => setLogoutDialogOpen(true)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            'z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4 transition-colors duration-300 md:h-[72px] md:gap-4 md:px-6 lg:px-8',
            scrolled ? 'border-border' : 'border-transparent',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="-ml-2 hidden md:block">
              <HeaderButton label={collapsed ? 'Déplier le menu' : 'Replier le menu'} onClick={toggleCollapsed}>
                <PanelLeft className="h-5 w-5" aria-hidden="true" />
              </HeaderButton>
            </div>
            <img src="/logo-flamingo.jpeg" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover shadow-level-1 md:hidden" />
            {/* Breadcrumb, not a heading: each page renders its own title. */}
            <nav aria-label="Fil d'Ariane" className="flex min-w-0 items-center gap-1.5 text-sm">
              {currentGroup && currentGroup.label !== current?.label && (
                <>
                  <span className="hidden shrink-0 text-muted-foreground sm:inline">{currentGroup.label}</span>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground sm:inline" aria-hidden="true" />
                </>
              )}
              <span aria-current="page" className="truncate font-bold">{current?.label ?? 'Flamingo'}</span>
            </nav>
            <p className="ml-3 hidden border-l border-border pl-4 text-sm text-muted-foreground xl:block">{todayLabel()}</p>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 md:gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="mr-1 hidden h-11 w-52 items-center gap-2.5 rounded-2xl border border-border bg-card px-3.5 text-sm text-muted-foreground shadow-level-1 outline-none transition duration-200 hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring lg:flex"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span className="flex-1 text-left">Rechercher</span>
              <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-sans text-[11px] font-semibold">Ctrl K</kbd>
            </button>
            <div className="hidden md:block lg:hidden">
              <HeaderButton label="Rechercher" onClick={() => setSearchOpen(true)}>
                <Search className="h-5 w-5" aria-hidden="true" />
              </HeaderButton>
            </div>
            <ThemeMenu />
            {seesAlerts && <AlertsMenu alerts={alerts} />}
            <ProfileMenu canOpenSettings={canOpenSettings} onLogout={() => setLogoutDialogOpen(true)} />
          </div>
        </header>

        {/* Page */}
        <main
          id="main-content"
          ref={scrollRef}
          tabIndex={-1}
          onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}
          className="flex-1 overflow-y-auto overscroll-contain outline-none [scrollbar-gutter:stable]"
        >
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="mx-auto w-full max-w-[1600px] px-4 pb-6 pt-2 sm:px-6 lg:px-8 lg:pb-10"
          >
            <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
          </motion.div>
        </main>

        <MobileTabBar items={mobileTabs} onMore={needsMore ? () => setMoreOpen(true) : null} />
      </div>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} groups={allPages} />

      {/* Mobile: every page the role can open */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[calc(var(--screen)*0.85)] rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="px-5 pb-0 pt-5">
            <SheetTitle>Toutes les pages</SheetTitle>
          </SheetHeader>
          <div className="stagger space-y-5 overflow-y-auto px-4 pb-2">
            {allPages.map((group) => (
              <div key={group.label}>
                <p className="mb-2 px-1 text-xs font-semibold text-muted-foreground">{group.label}</p>
                <div className="grid grid-cols-3 gap-2">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end
                      onClick={() => setMoreOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl border p-2 text-center text-xs font-semibold transition duration-200 active:scale-95',
                          isActive ? 'border-transparent bg-primary-gradient bg-origin-border text-white shadow-glow' : 'border-border bg-card',
                        )
                      }
                    >
                      <item.icon className="h-6 w-6" aria-hidden="true" />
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
