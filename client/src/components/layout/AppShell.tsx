import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Map, Route, FilePlus2, ListChecks, CloudSun, Activity, ShieldCheck, ClipboardList, Users, UserCircle2, LogOut, Menu, X, ChevronDown, Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { initials } from '../../lib/format';
import { Logo } from './Logo';
import { NotificationsMenu } from './NotificationsMenu';
import { IncidentDetailModal } from '../IncidentDetail';
import { Button, IconButton, cx } from '../ui';
import { DemoBanner } from '../DemoAccess';

const NAV = [
  { section: 'Overview', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/map', label: 'Live hazard map', icon: Map },
    { to: '/route', label: 'Smart route planner', icon: Route },
  ] },
  { section: 'Reporting', items: [
    { to: '/report', label: 'Report an incident', icon: FilePlus2 },
    { to: '/my-reports', label: 'My reports', icon: ListChecks },
  ] },
  { section: 'Intelligence', items: [
    { to: '/weather', label: 'Weather', icon: CloudSun },
    { to: '/risk', label: 'Risk analytics', icon: Activity },
  ] },
];
const ADMIN_NAV = { section: 'Administration', items: [
  { to: '/admin', label: 'Admin overview', icon: ShieldCheck, end: true },
  { to: '/admin/incidents', label: 'Incident management', icon: ClipboardList },
  { to: '/admin/users', label: 'Users & access', icon: Users },
] };

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const groups = user?.role === 'admin' ? [...NAV, ADMIN_NAV] : NAV;
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main">
      {groups.map((g) => (
        <div key={g.section}>
          <p className="mb-1.5 px-3 text-[11px] font-medium tracking-wider text-ink-400 uppercase">{g.section}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ to, label, icon: I, ...rest }) => (
              <li key={to}>
                <NavLink to={to} end={'end' in rest} onClick={onNavigate}
                  className={({ isActive }) => cx('group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors',
                    isActive ? 'bg-ink-700 font-medium text-ink-50' : 'text-ink-300 hover:bg-ink-750 hover:text-ink-100')}>
                  {({ isActive }) => (<><I className={cx('size-4', isActive ? 'text-brand-400' : 'text-ink-400 group-hover:text-ink-200')} />{label}</>)}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pr-1.5 pl-1 hover:bg-ink-750" aria-haspopup="menu" aria-expanded={open}>
        <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-sky-700 text-xs font-semibold text-white">{initials(user.name)}</span>
        <span className="hidden max-w-36 truncate text-[13px] font-medium text-ink-100 md:block">{user.name}</span>
        <ChevronDown className="hidden size-3.5 text-ink-400 md:block" />
      </button>
      {open && (
        <div role="menu" className="absolute top-11 right-0 z-[1300] w-60 origin-top-right animate-pop-in overflow-hidden rounded-xl border border-ink-600 bg-ink-800 p-1 shadow-2xl shadow-black/50">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-medium text-ink-50">{user.name}</p>
            <p className="truncate text-xs text-ink-300">{user.email}</p>
            <p className="mt-1.5 inline-flex rounded bg-ink-700 px-1.5 py-0.5 text-[10.5px] font-medium tracking-wide text-ink-200 uppercase">{user.role === 'admin' ? 'Administrator' : 'Citizen'}</p>
          </div>
          <div className="my-1 h-px bg-ink-600/70" />
          <button role="menuitem" onClick={() => { setOpen(false); nav('/profile'); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink-100 hover:bg-ink-700"><UserCircle2 className="size-4 text-ink-300" /> Profile & settings</button>
          <button role="menuitem" onClick={() => { setOpen(false); nav('/my-reports'); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink-100 hover:bg-ink-700"><ListChecks className="size-4 text-ink-300" /> My reports</button>
          <div className="my-1 h-px bg-ink-600/70" />
          <button role="menuitem" onClick={() => { logout(); nav('/login', { replace: true }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-risk-critical hover:bg-ink-700"><LogOut className="size-4" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

const MOBILE = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/map', label: 'Map', icon: Map },
  { to: '/report', label: 'Report', icon: Plus, primary: true },
  { to: '/route', label: 'Route', icon: Route },
  { to: '/profile', label: 'Profile', icon: UserCircle2 },
];

export function AppShell() {
  const [drawer, setDrawer] = useState(false);
  const [openIncident, setOpenIncident] = useState<number | null>(null);
  const loc = useLocation();
  const nav = useNavigate();
  const { logout } = useAuth();
  const fullBleed = ['/map', '/route'].includes(loc.pathname);
  useEffect(() => setDrawer(false), [loc.pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-ink-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-ink-700/80 bg-ink-900 lg:flex">
        <div className="flex h-14 items-center px-5"><Logo to="/dashboard" /></div>
        <SideNav />
        <div className="border-t border-ink-700/80 p-3">
          <button onClick={() => { logout(); nav('/login', { replace: true }); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] text-ink-300 hover:bg-ink-750 hover:text-ink-100"><LogOut className="size-4 text-ink-400" /> Sign out</button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[1400] lg:hidden">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 animate-slide-up flex-col border-r border-ink-700 bg-ink-900">
            <div className="flex h-14 items-center justify-between px-4"><Logo to="/dashboard" /><IconButton label="Close menu" onClick={() => setDrawer(false)}><X className="size-5" /></IconButton></div>
            <SideNav onNavigate={() => setDrawer(false)} />
            <div className="border-t border-ink-700 p-3">
              <button onClick={() => { logout(); nav('/login', { replace: true }); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-risk-critical hover:bg-ink-750"><LogOut className="size-4" /> Sign out</button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <header className="z-[1100] flex h-14 shrink-0 items-center justify-between gap-3 border-b border-ink-700/80 bg-ink-900/95 px-3 backdrop-blur sm:px-5">
          <div className="flex items-center gap-2">
            <IconButton label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)}><Menu className="size-5" /></IconButton>
            <div className="lg:hidden"><Logo to="/dashboard" compact /></div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button size="sm" className="hidden sm:inline-flex" icon={<Plus className="size-4" />} onClick={() => nav('/report')}>Report hazard</Button>
            <NotificationsMenu onOpenIncident={setOpenIncident} />
            <ProfileMenu />
          </div>
        </header>
        <main className={cx('min-h-0 flex-1', fullBleed ? 'overflow-hidden' : 'overflow-y-auto')}>
          <div key={loc.pathname} className={cx('animate-fade-in', fullBleed ? 'h-full' : 'mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-10')}>
            <Outlet />
          </div>
        </main>
        {/* Mobile bottom nav */}
        <nav className="z-[1100] grid shrink-0 grid-cols-5 border-t border-ink-700/80 bg-ink-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Quick">
          {MOBILE.map(({ to, label, icon: I, primary }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium', isActive ? 'text-brand-400' : 'text-ink-300')}>
              {primary ? <span className="-mt-1 flex size-9 items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-500/30"><I className="size-5" /></span> : <I className="size-5" />}
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <IncidentDetailModal id={openIncident} onClose={() => setOpenIncident(null)} />
    </div>
  );
}
