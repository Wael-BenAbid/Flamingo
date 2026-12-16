import type { ComponentType } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  CheckSquare,
  Users,
  Package,
  FileBarChart,
  ChefHat,
  Table2,
  CreditCard,
  ClipboardList,
  UtensilsCrossed,
  MonitorSmartphone,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import type { StaffFeature } from '../../../shared/constants';

type PageModule = { default: ComponentType };

/**
 * One loader per page. Routes are code-split: each page ships in its own
 * chunk, and heavy libraries (xlsx, jspdf, html2canvas) only download with
 * the page that uses them. The same loader is used to prefetch a page when
 * its nav link is hovered or focused, so navigation feels instant.
 */
export const pageLoaders = {
  '/': () => import('@/pages/Dashboard'),
  '/reservations': () => import('@/pages/Reservations'),
  '/arrivals': () => import('@/pages/DailyCheck'),
  '/kitchen': () => import('@/pages/KitchenOrders'),
  '/place-order': () => import('@/pages/PlaceOrder'),
  '/payment': () => import('@/pages/Payment'),
  '/workers': () => import('@/pages/Workers'),
  '/stock': () => import('@/pages/Inventory'),
  '/menu-tables': () => import('@/pages/MenuAndTablesManagement'),
  '/reports': () => import('@/pages/Reports'),
  '/audit': () => import('@/pages/AuditLog'),
  '/tracking': () => import('@/pages/Tracking'),
  '/settings': () => import('@/pages/Settings'),
} satisfies Record<string, () => Promise<PageModule>>;

export type AppPath = keyof typeof pageLoaders;

const prefetched = new Set<string>();

export function prefetchPage(path: string) {
  if (prefetched.has(path) || !(path in pageLoaders)) return;
  prefetched.add(path);
  pageLoaders[path as AppPath]().catch(() => prefetched.delete(path));
}

export interface NavItem {
  label: string;
  /** Shorter label for the mobile tab bar. */
  shortLabel?: string;
  icon: LucideIcon;
  path: AppPath;
  feature: StaffFeature;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Accueil',
    items: [
      { label: 'Tableau de bord', shortLabel: 'Accueil', icon: LayoutDashboard, path: '/', feature: 'dashboard' },
    ],
  },
  {
    label: 'Service',
    items: [
      { label: 'Réservations', icon: CalendarDays, path: '/reservations', feature: 'reservations' },
      { label: 'Arrivées', icon: CheckSquare, path: '/arrivals', feature: 'arrivals' },
      { label: 'Prendre commande', shortLabel: 'Commander', icon: Table2, path: '/place-order', feature: 'placeOrder' },
      { label: 'Cuisine', icon: ChefHat, path: '/kitchen', feature: 'kitchenOrders' },
      { label: 'Paiement', icon: CreditCard, path: '/payment', feature: 'payment' },
    ],
  },
  {
    label: 'Gestion',
    items: [
      { label: 'Travailleurs', icon: Users, path: '/workers', feature: 'workers' },
      { label: 'Stock', icon: Package, path: '/stock', feature: 'stock' },
      { label: 'Menus & tables', shortLabel: 'Menus', icon: UtensilsCrossed, path: '/menu-tables', feature: 'menuTables' },
    ],
  },
  {
    label: 'Suivi',
    items: [
      { label: 'Bilan journalier', shortLabel: 'Bilan', icon: FileBarChart, path: '/reports', feature: 'reports' },
      { label: "Journal d'activité", shortLabel: 'Journal', icon: ClipboardList, path: '/audit', feature: 'auditLog' },
      { label: 'Tracking & métriques', shortLabel: 'Tracking', icon: MonitorSmartphone, path: '/tracking', feature: 'tracking' },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  label: 'Paramètres',
  icon: Settings,
  path: '/settings',
  feature: 'settings',
};

const ALL_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];

export function navItemForPath(pathname: string): NavItem | undefined {
  return ALL_ITEMS.find((item) => item.path === pathname);
}

export function groupsForFeatures(allowed: readonly StaffFeature[]): NavGroup[] {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed.includes(i.feature)) }))
    .filter((g) => g.items.length > 0);
}
