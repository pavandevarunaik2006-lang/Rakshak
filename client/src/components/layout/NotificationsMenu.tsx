import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, BellRing, CheckCheck, MapPinned, Route, ShieldCheck, Info, Inbox } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { ago } from '../../lib/format';
import { EmptyState, IconButton, cx } from '../ui';

const ICON: Record<string, { i: typeof Bell; c: string }> = {
  nearby_critical: { i: AlertTriangle, c: 'text-risk-critical bg-risk-critical/12' },
  status_change: { i: ShieldCheck, c: 'text-sky-300 bg-sky-400/12' },
  newly_verified: { i: MapPinned, c: 'text-risk-high bg-risk-high/12' },
  route_warning: { i: Route, c: 'text-risk-moderate bg-risk-moderate/12' },
  new_report: { i: Inbox, c: 'text-violet-300 bg-violet-400/12' },
  system: { i: Info, c: 'text-ink-200 bg-ink-600/50' },
};

export function NotificationsMenu({ onOpenIncident }: { onOpenIncident: (id: number) => void }) {
  const { items, unread, markRead, markAll, clearRead, browserPermission, enableBrowser } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <IconButton label={`Notifications${unread ? ` (${unread} unread)` : ''}`} onClick={() => setOpen((o) => !o)} className="relative">
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-risk-critical px-1 text-[10px] font-bold text-white tabular">{unread > 9 ? '9+' : unread}</span>}
      </IconButton>
      {open && (
        <div className="fixed inset-x-3 top-16 z-[1300] origin-top-right animate-pop-in overflow-hidden rounded-xl border border-ink-600 bg-ink-800 shadow-2xl shadow-black/50 sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-96">
          <div className="flex items-center justify-between border-b border-ink-600/70 px-4 py-3">
            <p className="text-sm font-semibold text-ink-50">Notifications</p>
            <div className="flex items-center gap-1">
              {unread > 0 && <button onClick={markAll} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-200 hover:bg-ink-700"><CheckCheck className="size-3.5" /> Mark all read</button>}
              {items.some((n) => n.isRead) && <button onClick={clearRead} className="rounded-md px-2 py-1 text-xs text-ink-300 hover:bg-ink-700">Clear read</button>}
            </div>
          </div>
          {browserPermission === 'default' && (
            <button onClick={enableBrowser} className="flex w-full items-center gap-2.5 border-b border-ink-600/70 bg-brand-500/8 px-4 py-2.5 text-left text-[12.5px] text-brand-300 hover:bg-brand-500/12">
              <BellRing className="size-4 shrink-0" /> Get desktop alerts for critical hazards and report updates
            </button>
          )}
          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <EmptyState icon={<Bell className="size-5" />} title="You're all caught up" body="Alerts about hazards near your saved places and updates to your reports will show here." />
            ) : items.map((n) => {
              const { i: I, c } = ICON[n.type] || ICON.system!;
              return (
                <button key={n.id} onClick={() => { if (!n.isRead) markRead(n.id); setOpen(false); if (n.incidentId) onOpenIncident(n.incidentId); else if (n.type === 'system') nav('/profile'); }}
                  className={cx('flex w-full gap-3 border-b border-ink-700/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-ink-750', !n.isRead && 'bg-ink-750/60')}>
                  <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-lg', c)}><I className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={cx('text-[13px] leading-snug', n.isRead ? 'text-ink-200' : 'font-medium text-ink-50')}>{n.title}</span>
                      {!n.isRead && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-400" />}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-ink-300">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-ink-400">{ago(n.createdAt)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
