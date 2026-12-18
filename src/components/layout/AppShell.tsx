import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, Users, Wrench, ArrowRightLeft,
  Moon, Sun, LogOut, Menu, X, ChevronDown, Warehouse,
  FileBarChart, Search, UserCog, Package, Star,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import NotificationBell from '@/components/layout/NotificationBell';
import { useTheme } from '@/contexts/ThemeContext';
import { RoleBadge } from '@/components/ui/Badge';
import type { Role } from '@/types';
import logo from '@/assets/intero-logo.png';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

const superAdminNav: NavItem[] = [
  { to: '/super', label: 'Dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
  { to: '/super/warehouses', label: 'Branches', icon: <Warehouse className="h-5 w-5" /> },
  { to: '/super/admins', label: 'Service Admins', icon: <UserCog className="h-5 w-5" /> },
  { to: '/super/tickets', label: 'All Tickets', icon: <ClipboardList className="h-5 w-5" /> },
  { to: '/super/customers', label: 'Customers', icon: <Users className="h-5 w-5" /> },
  { to: '/super/engineers', label: 'Engineers', icon: <Wrench className="h-5 w-5" /> },
  { to: '/super/transfers', label: 'Transfers', icon: <ArrowRightLeft className="h-5 w-5" /> },
  { to: '/super/reports', label: 'Reports', icon: <FileBarChart className="h-5 w-5" /> },
  { to: '/super/search', label: 'Global Search', icon: <Search className="h-5 w-5" /> },
];

const adminNav: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
  { to: '/admin/tickets', label: 'Tickets', icon: <ClipboardList className="h-5 w-5" /> },
  { to: '/admin/customers', label: 'Customers', icon: <Users className="h-5 w-5" /> },
  { to: '/admin/engineers', label: 'Engineers', icon: <Wrench className="h-5 w-5" /> },
  { to: '/admin/transfers', label: 'Transfer Requests', icon: <ArrowRightLeft className="h-5 w-5" /> },
  { to: '/admin/reports', label: 'Reports', icon: <FileBarChart className="h-5 w-5" /> },
];

const engineerNav: NavItem[] = [
  { to: '/engineer', label: 'Dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
  { to: '/engineer/tickets', label: 'My Tickets', icon: <ClipboardList className="h-5 w-5" /> },
  { to: '/engineer/reports', label: 'Reports', icon: <FileBarChart className="h-5 w-5" /> },
];

const customerNav: NavItem[] = [
  { to: '/portal', label: 'Dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
  { to: '/portal/products', label: 'My Products', icon: <Package className="h-5 w-5" /> },
  { to: '/portal/tickets', label: 'My Tickets', icon: <ClipboardList className="h-5 w-5" /> },
  { to: '/portal/feedback', label: 'Feedback', icon: <Star className="h-5 w-5" /> },
];

const navByRole: Record<Role, NavItem[]> = {
  super_admin: superAdminNav,
  admin: adminNav,
  engineer: engineerNav,
  customer: customerNav,
};

const roleWorkspaceLabel: Record<Role, string> = {
  super_admin: 'Super Admin',
  admin: 'Service Admin',
  engineer: 'Engineer',
  customer: 'Customer Portal',
};

export function AppShell({ children, role }: { children: ReactNode; role: Role }) {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const nav = navByRole[role];
  const basePath = `/${role === 'super_admin' ? 'super' : role === 'customer' ? 'portal' : role}`;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };
  useEffect(() => {
  const handleClickOutside = (event: MouseEvent) => {
    if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
      setMenuOpen(false);
    }
  };

  const handleEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setMenuOpen(false);
    }
  };

  document.addEventListener('mousedown', handleClickOutside);
  document.addEventListener('keydown', handleEscape);

  return () => {
    document.removeEventListener('mousedown', handleClickOutside);
    document.removeEventListener('keydown', handleEscape);
  };
}, []);
  const isActive = (to: string) =>
    to === basePath ? location.pathname === to : location.pathname.startsWith(to);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl text-white">
          <img
            src={logo}
            alt="Intero Logo"
            className="h-6 w-6 object-contain"
          />
        </div>
        <div>
          <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">Intero Pactec Pvt. Ltd</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Service Management</p>
        </div>
      </div>

      {profile?.warehouse && (
        <div className="mx-3 mb-2 rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800/50">
          <p className="text-xs text-slate-400">Branch</p>
          <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{profile.warehouse.name}</p>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {nav.map((item) => {
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 px-3 py-3 dark:border-slate-800">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            {profile?.name?.charAt(0).toUpperCase() ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{profile?.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{profile?.designation ?? profile?.role}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            title="Sign out"
          >
            <LogOut className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 sm:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300 hidden sm:inline">
              {roleWorkspaceLabel[role]} workspace
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {profile && <RoleBadge role={profile.role} />}
            {profile && <NotificationBell key={profile.id} />}
            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </button>
            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {profile?.name?.charAt(0).toUpperCase() ?? '?'}
                </div>
                <ChevronDown className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-800 dark:bg-slate-900">
                  <div className="px-3 py-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{profile?.name}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{profile?.username}</p>
                  </div>
                  <button
                    onClick={() => { setMenuOpen(false); handleSignOut(); }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>

    </div>
  );
}
