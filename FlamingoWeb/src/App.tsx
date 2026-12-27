import * as React from 'react';
import { lazy } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { pageLoaders } from './components/layout/navigation';
import { SplashScreen } from './components/layout/SplashScreen';
import { useAppearance, useApplyAppearance } from './lib/appearance';
import Login from './pages/Login';
import { featuresFor, ROLE_HOME_ROUTE, type StaffFeature, type StaffRole } from '../shared/constants';

// Each page is its own chunk (see pageLoaders), so the first screen only
// downloads what it needs.
const Dashboard = lazy(pageLoaders['/']);
const Reservations = lazy(pageLoaders['/reservations']);
const DailyCheck = lazy(pageLoaders['/arrivals']);
const KitchenOrders = lazy(pageLoaders['/kitchen']);
const PlaceOrder = lazy(pageLoaders['/place-order']);
const Payment = lazy(pageLoaders['/payment']);
const Workers = lazy(pageLoaders['/workers']);
const Inventory = lazy(pageLoaders['/stock']);
const MenuAndTablesManagement = lazy(pageLoaders['/menu-tables']);
const Reports = lazy(pageLoaders['/reports']);
const AuditLog = lazy(pageLoaders['/audit']);
const Tracking = lazy(pageLoaders['/tracking']);
const Settings = lazy(pageLoaders['/settings']);

const FALLBACK_ROUTE_BY_FEATURE: Record<StaffFeature, string> = {
  dashboard: '/',
  reservations: '/reservations',
  arrivals: '/arrivals',
  workers: '/workers',
  stock: '/stock',
  reports: '/reports',
  settings: '/settings',
  menuTables: '/menu-tables',
  kitchenOrders: '/kitchen',
  placeOrder: '/place-order',
  payment: '/payment',
  auditLog: '/audit',
  tracking: '/tracking',
};

/**
 * Authenticated shell. It is mounted once for every staff page, so the
 * sidebar and header stay in place while only the page content changes.
 */
function AuthenticatedShell() {
  const { user, loading } = useAuth();

  if (loading) return <SplashScreen />;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}

/** Sends the user to the first page their role allows when they open a page it does not. */
function FeatureGate({ feature, children }: { feature: StaffFeature; children: React.ReactNode }) {
  const { role, isOwner } = useAuth();
  const allowedFeatures = featuresFor(role as StaffRole, isOwner);

  if (!allowedFeatures.includes(feature)) {
    const fallbackFeature = allowedFeatures[0];
    const target =
      (fallbackFeature && FALLBACK_ROUTE_BY_FEATURE[fallbackFeature]) ||
      ROLE_HOME_ROUTE[role as StaffRole] ||
      '/login';
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  useApplyAppearance();
  const moving = useAppearance((s) => s.motion);

  return (
    <MotionConfig reducedMotion={moving ? 'user' : 'always'}>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<AuthenticatedShell />}>
            <Route path="/" element={<FeatureGate feature="dashboard"><Dashboard /></FeatureGate>} />
            <Route path="/reservations" element={<FeatureGate feature="reservations"><Reservations /></FeatureGate>} />
            <Route path="/arrivals" element={<FeatureGate feature="arrivals"><DailyCheck /></FeatureGate>} />
            <Route path="/workers" element={<FeatureGate feature="workers"><Workers /></FeatureGate>} />
            <Route path="/stock" element={<FeatureGate feature="stock"><Inventory /></FeatureGate>} />
            <Route path="/reports" element={<FeatureGate feature="reports"><Reports /></FeatureGate>} />
            <Route path="/settings" element={<FeatureGate feature="settings"><Settings /></FeatureGate>} />
            <Route path="/menu-tables" element={<FeatureGate feature="menuTables"><MenuAndTablesManagement /></FeatureGate>} />
            <Route path="/kitchen" element={<FeatureGate feature="kitchenOrders"><KitchenOrders /></FeatureGate>} />
            <Route path="/place-order" element={<FeatureGate feature="placeOrder"><PlaceOrder /></FeatureGate>} />
            <Route path="/payment" element={<FeatureGate feature="payment"><Payment /></FeatureGate>} />
            <Route path="/audit" element={<FeatureGate feature="auditLog"><AuditLog /></FeatureGate>} />
            <Route path="/tracking" element={<FeatureGate feature="tracking"><Tracking /></FeatureGate>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </MotionConfig>
  );
}
