import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, homePathForRole } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import LoginPage from '@/screens/auth/LoginPage';
import CustomerRegisterPage from '@/screens/auth/CustomerRegisterPage';
import { LoadingScreen } from '@/components/ui/Feedback';
import type { Role } from '@/types';

import SuperAdminDashboard from '@/screens/super/SuperAdminDashboard';
import SuperAdminWarehouses from '@/screens/super/SuperAdminWarehouses';
import SuperAdminAdmins from '@/screens/super/SuperAdminAdmins';

import AdminDashboard from '@/screens/admin/AdminDashboard';
import AdminTickets from '@/screens/admin/AdminTickets';
import AdminTicketDetail from '@/screens/admin/AdminTicketDetail';
import AdminCustomers from '@/screens/admin/AdminCustomers';
import AdminEngineers from '@/screens/admin/AdminEngineers';
import AdminTransfers from '@/screens/admin/AdminTransfers';

import EngineerDashboard from '@/screens/engineer/EngineerDashboard';
import EngineerTickets from '@/screens/engineer/EngineerTickets';
import EngineerTicketDetail from '@/screens/engineer/EngineerTicketDetail';

import CustomerDashboard from '@/screens/customer/CustomerDashboard';
import CustomerProducts from '@/screens/customer/CustomerProducts';
import CustomerTickets from '@/screens/customer/CustomerTickets';
import CustomerTicketDetail from '@/screens/customer/CustomerTicketDetail';
import CustomerFeedback from '@/screens/customer/CustomerFeedback';
import CustomerProfile from '@/screens/customer/CustomerProfile';

import ReportsPage from '@/screens/reports/ReportsPage';
import GlobalSearch from '@/screens/search/GlobalSearch';
import SuperAdminTickets from '@/screens/super/SuperAdminTickets';
import SuperAdminCustomers from '@/screens/super/SuperAdminCustomers';
import SuperAdminEngineers from '@/screens/super/SuperAdminEngineers';
import SuperAdminTransfers from '@/screens/super/SuperAdminTransfers';

import { RealtimeProvider } from '@/contexts/RealtimeProvider';
// import PwaUpdater from '@/components/PwaUpdater';

function ProtectedRoute({ role, children }: { role: Role; children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingScreen label="Preparing your workspace…" />;
  if (!profile) return <Navigate to="/login" replace />;
  if (profile.role !== role) {
    return <Navigate to={homePathForRole(profile.role)} replace />;
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  return <Navigate to={homePathForRole(profile.role)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RealtimeProvider>
        {/* {import.meta.env.PROD && <PwaUpdater />} */}
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<CustomerRegisterPage />} />
            <Route path="/" element={<RootRedirect />} />

            {/* Super Admin */}
            <Route path="/super" element={<ProtectedRoute role="super_admin"><SuperAdminDashboard /></ProtectedRoute>} />
            <Route path="/super/warehouses" element={<ProtectedRoute role="super_admin"><SuperAdminWarehouses /></ProtectedRoute>} />
            <Route path="/super/admins" element={<ProtectedRoute role="super_admin"><SuperAdminAdmins /></ProtectedRoute>} />
            <Route path="/super/tickets" element={<ProtectedRoute role="super_admin"><SuperAdminTickets /></ProtectedRoute>} />
            <Route path="/super/tickets/:id" element={<ProtectedRoute role="super_admin"><AdminTicketDetail /></ProtectedRoute>} />
            <Route path="/super/customers" element={<ProtectedRoute role="super_admin"><SuperAdminCustomers /></ProtectedRoute>} />
            <Route path="/super/engineers" element={<ProtectedRoute role="super_admin"><SuperAdminEngineers /></ProtectedRoute>} />
            <Route path="/super/transfers" element={<ProtectedRoute role="super_admin"><SuperAdminTransfers /></ProtectedRoute>} />
            <Route path="/super/reports" element={<ProtectedRoute role="super_admin"><ReportsPage /></ProtectedRoute>} />
            <Route path="/super/search" element={<ProtectedRoute role="super_admin"><GlobalSearch /></ProtectedRoute>} />

            {/* Service Admin */}
            <Route path="/admin" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/tickets" element={<ProtectedRoute role="admin"><AdminTickets /></ProtectedRoute>} />
            <Route path="/admin/tickets/:id" element={<ProtectedRoute role="admin"><AdminTicketDetail /></ProtectedRoute>} />
            <Route path="/admin/customers" element={<ProtectedRoute role="admin"><AdminCustomers /></ProtectedRoute>} />
            <Route path="/admin/engineers" element={<ProtectedRoute role="admin"><AdminEngineers /></ProtectedRoute>} />
            <Route path="/admin/transfers" element={<ProtectedRoute role="admin"><AdminTransfers /></ProtectedRoute>} />
            <Route path="/admin/reports" element={<ProtectedRoute role="admin"><ReportsPage /></ProtectedRoute>} />

            {/* Engineer */}
            <Route path="/engineer" element={<ProtectedRoute role="engineer"><EngineerDashboard /></ProtectedRoute>} />
            <Route path="/engineer/tickets" element={<ProtectedRoute role="engineer"><EngineerTickets /></ProtectedRoute>} />
            <Route path="/engineer/tickets/:id" element={<ProtectedRoute role="engineer"><EngineerTicketDetail /></ProtectedRoute>} />
            <Route path="/engineer/reports" element={<ProtectedRoute role="engineer"><ReportsPage /></ProtectedRoute>} />
            {/* Customer Portal */}
            <Route path="/portal" element={<ProtectedRoute role="customer"><CustomerDashboard /></ProtectedRoute>} />
            <Route path="/portal/products" element={<ProtectedRoute role="customer"><CustomerProducts /></ProtectedRoute>} />
            <Route path="/portal/tickets" element={<ProtectedRoute role="customer"><CustomerTickets /></ProtectedRoute>} />
            <Route path="/portal/tickets/:id" element={<ProtectedRoute role="customer"><CustomerTicketDetail /></ProtectedRoute>} />
            <Route path="/portal/feedback" element={<ProtectedRoute role="customer"><CustomerFeedback /></ProtectedRoute>} />
            <Route path="/portal/profile" element={<ProtectedRoute role="customer"><CustomerProfile /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        </RealtimeProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
