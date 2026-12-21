import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, setUnauthorizedHandler, tokenStore } from '../lib/api';
import type { User } from '../lib/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    // Retry briefly so a server restart or network blip doesn't sign the user out;
    // only an explicit 401 (expired/invalid token) clears the session.
    let cancelled = false;
    const check = async (attempt: number): Promise<void> => {
      try {
        const d = await api<{ user: User }>('/auth/me');
        if (!cancelled) setUser(d.user);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) tokenStore.clear();
        else if (attempt < 4 && !cancelled) { await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); return check(attempt + 1); }
      }
    };
    check(0).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const d = await api<{ token: string; user: User }>('/auth/login', { body: { email, password } });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const d = await api<{ token: string; user: User }>('/auth/register', { body: { name, email, password } });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, setUser }), [user, loading, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
