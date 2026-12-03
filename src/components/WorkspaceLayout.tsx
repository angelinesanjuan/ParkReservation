import { useState } from 'react';
import {
  BarChart3,
  CalendarPlus,
  CarFront,
  ClipboardList,
  GitBranch,
  LogOut,
  MapPin,
  Menu,
  ParkingSquare,
  Users,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useParkingStore } from '../store/useParkingStore';
import type { UserRole } from '../types/parking';

interface NavItem {
  to: string;
  label: string;
  icon: typeof MapPin;
  end?: boolean;
}

const DRIVER_NAV: NavItem[] = [
  { to: '/slots', label: 'Parking Slots', icon: MapPin, end: true },
  { to: '/reserve', label: 'Reserve Slot', icon: CalendarPlus },
  { to: '/reservations', label: 'My History', icon: ClipboardList },
  { to: '/flowchart', label: 'System Flowchart', icon: GitBranch },
];

const ATTENDANT_NAV: NavItem[] = [
  { to: '/gate', label: 'Gate Check-In / Out', icon: CarFront, end: true },
  { to: '/slots', label: 'Live Parking Status', icon: MapPin },
  { to: '/flowchart', label: 'System Flowchart', icon: GitBranch },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/reports', label: 'Income & Reports', icon: BarChart3, end: true },
  { to: '/admin/slots', label: 'Parking Slots', icon: ParkingSquare },
  { to: '/admin/attendants', label: 'Admins & Attendants', icon: Users },
  { to: '/slots', label: 'Live Parking Status', icon: MapPin },
  { to: '/flowchart', label: 'System Flowchart', icon: GitBranch },
];

function getNavForRole(role: UserRole): NavItem[] {
  if (role === 'admin') return ADMIN_NAV;
  if (role === 'attendant') return ATTENDANT_NAV;
  return DRIVER_NAV;
}

function getRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'Parking Administrator';
  if (role === 'attendant') return 'Parking Attendant';
  return 'Driver Portal';
}

function getPageTitle(pathname: string): string {
  const map: Record<string, string> = {
    '/slots': 'Live Parking Slots',
    '/reserve': 'Reserve a Parking Slot',
    '/reservations': 'My Parking History',
    '/gate': 'Gate Check-In & Check-Out',
    '/admin/reports': 'Income Summary & Transaction Reports',
    '/admin/slots': 'Manage Parking Slots',
    '/admin/attendants': 'Manage Administrators & Attendants',
    '/flowchart': 'System Flowchart',
  };
  return map[pathname] || 'Workspace';
}

export function WorkspaceLayout() {
  const user = useParkingStore((s) => s.user);
  const logout = useParkingStore((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user) {
    return null;
  }

  const navItems = getNavForRole(user.role);
  const portalLabel = getRoleLabel(user.role);
  const pageTitle = getPageTitle(location.pathname);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col bg-slate-900 text-slate-100 lg:flex no-print">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800 px-6">
          <ParkingSquare className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            ParkEase
          </span>
        </div>

        <div className="px-4 py-5">
          <p className="px-2 pb-2 text-xs font-medium text-slate-400">{portalLabel}</p>
          <nav className="flex flex-col gap-1" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-800 p-4">
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-medium text-white">{user.full_name}</p>
            <p className="truncate text-xs text-slate-400">{portalLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-60 flex-col bg-slate-900 text-slate-100">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
              <span className="font-display text-lg font-bold text-white">ParkEase</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 p-4" aria-label="Mobile navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-slate-800 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">ParkEase</span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.role === 'driver' && (
              <button
                type="button"
                onClick={() => navigate('/reserve')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                Reserve Slot
              </button>
            )}
            {user.role === 'attendant' && (
              <button
                type="button"
                onClick={() => navigate('/gate')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                Gate Check-In
              </button>
            )}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin/slots')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                Manage Slots
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
