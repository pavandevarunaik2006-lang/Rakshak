import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { Notification } from '../lib/types';
import { useAuth } from './AuthContext';

interface NState {
  items: Notification[]; unread: number; loading: boolean;
  refresh: () => Promise<void>; markRead: (id: number) => Promise<void>; markAll: () => Promise<void>; clearRead: () => Promise<void>;
  browserPermission: NotificationPermission | 'unsupported';
  enableBrowser: () => Promise<void>;
}
const Ctx = createContext<NState | null>(null);
const POLL_MS = 30_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const seen = useRef<Set<number> | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => ('Notification' in window ? Notification.permission : 'unsupported'));

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const d = await api<{ notifications: Notification[]; unread: number }>('/notifications');
      // Show a desktop notification for important unread items that arrived since the last poll.
      if (seen.current && 'Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        for (const n of d.notifications) {
          if (!seen.current.has(n.id) && !n.isRead && ['nearby_critical', 'status_change', 'route_warning', 'newly_verified'].includes(n.type)) {
            new Notification(n.title, { body: n.message, icon: '/favicon.svg', tag: `rk-${n.id}` });
          }
        }
      }
      seen.current = new Set(d.notifications.map((n) => n.id));
      setItems(d.notifications);
      setUnread(d.unread);
    } catch { /* keep last state */ } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) { setItems([]); setUnread(0); seen.current = null; return; }
    refresh();
    const t = setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [user, refresh]);

  const markRead = async (id: number) => {
    setItems((x) => x.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnread((u) => Math.max(0, u - (items.find((n) => n.id === id && !n.isRead) ? 1 : 0)));
    await api(`/notifications/${id}/read`, { method: 'POST' });
  };
  const markAll = async () => {
    await api('/notifications/read-all', { method: 'POST' });
    setItems((x) => x.map((n) => ({ ...n, isRead: true })));
    setUnread(0);
  };
  const clearRead = async () => {
    await api('/notifications', { method: 'DELETE' });
    setItems((x) => x.filter((n) => !n.isRead));
  };
  const enableBrowser = async () => {
    if (!('Notification' in window)) return;
    setPerm(await Notification.requestPermission());
  };

  return <Ctx.Provider value={{ items, unread, loading, refresh, markRead, markAll, clearRead, browserPermission: perm, enableBrowser }}>{children}</Ctx.Provider>;
}

export function useNotifications() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNotifications outside provider');
  return c;
}
