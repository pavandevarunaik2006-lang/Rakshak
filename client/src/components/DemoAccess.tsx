import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Copy, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMsg } from '../lib/api';
import { useAppConfig, type DemoAccount } from '../hooks/useAppConfig';
import { Button, cx } from './ui';

export function useDemoSignIn() {
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const signIn = async (a: DemoAccount, to = '/dashboard') => {
    setBusy(a.key);
    try {
      // login() replaces the session in place, so switching accounts never passes through the login page.
      await login(a.email, a.password);
      nav(to, { replace: true });
    } catch (e) { toast('error', 'Demo sign-in failed', errMsg(e)); } finally { setBusy(null); }
  };
  return { signIn, busy };
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1400); }); }}
      className="group flex w-full items-center justify-between gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-ink-700/60" aria-label={`Copy ${label.toLowerCase()} ${value}`}>
      <span className="w-16 shrink-0 text-[11.5px] text-ink-400">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink-100">{value}</span>
      {done ? <Check className="size-3.5 text-risk-low" /> : <Copy className="size-3.5 text-ink-500 transition-colors group-hover:text-ink-200" />}
    </button>
  );
}

/** Demo account panels with visible credentials and one-click sign-in. Renders nothing when demo mode is off. */
export function DemoAccess({ compact, className }: { compact?: boolean; className?: string }) {
  const config = useAppConfig();
  const { signIn, busy } = useDemoSignIn();
  if (!config?.demoMode || !config.demoAccounts.length) return null;
  return (
    <div className={cx('grid gap-3', compact ? 'grid-cols-1' : 'sm:grid-cols-2', className)}>
      {config.demoAccounts.map((a) => {
        const Icon = a.role === 'admin' ? ShieldCheck : UserRound;
        return (
          <div key={a.key} className="rounded-xl border border-ink-600/80 bg-ink-850 p-4">
            <div className="flex items-start gap-3">
              <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-lg', a.role === 'admin' ? 'bg-violet-400/12 text-violet-300' : 'bg-brand-500/12 text-brand-300')}><Icon className="size-4" /></span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-ink-50">{a.role === 'admin' ? 'Administrator' : 'Citizen'} <span className="font-normal text-ink-400">· {a.name}</span></p>
                {!compact && <p className="mt-0.5 text-xs leading-relaxed text-ink-300">{a.description}</p>}
              </div>
            </div>
            <div className="mt-3 space-y-0.5 rounded-lg bg-ink-900/70 p-1">
              <CopyField label="Email" value={a.email} />
              <CopyField label="Password" value={a.password} />
            </div>
            <Button type="button" variant={a.role === 'admin' ? 'secondary' : 'primary'} size="sm" className="mt-3 w-full" loading={busy === a.key} onClick={() => signIn(a)}>
              Sign in as {a.role === 'admin' ? 'administrator' : 'citizen'} <ArrowRight className="size-3.5" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

export function DemoBanner() {
  const { user } = useAuth();
  const config = useAppConfig();
  const { signIn, busy } = useDemoSignIn();
  if (!user?.isDemo || !config?.demoMode) return null;
  const other = config.demoAccounts.find((a) => a.role !== user.role);
  return (
    <div className="flex shrink-0 items-center justify-center gap-x-3 gap-y-1 border-b border-ink-700/80 bg-ink-850 px-4 py-1.5 text-[12px] text-ink-300 max-sm:flex-wrap">
      <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-risk-moderate" />Demo mode — you're signed in as the shared <span className="text-ink-100">{user.role === 'admin' ? 'administrator' : 'citizen'}</span> account. Data is sample data.</span>
      {other && (
        <button onClick={() => signIn(other, user.role === 'admin' ? '/dashboard' : '/admin')} disabled={!!busy} className="font-medium text-brand-300 underline-offset-2 hover:underline disabled:opacity-50">
          {busy ? 'Switching…' : `Switch to ${other.role === 'admin' ? 'administrator' : 'citizen'} view`}
        </button>
      )}
    </div>
  );
}
