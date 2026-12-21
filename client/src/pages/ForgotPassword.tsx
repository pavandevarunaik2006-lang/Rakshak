import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, MailX } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Field, Input, Spinner } from '../components/ui';

export default function ForgotPassword() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ passwordResetEnabled: boolean }>('/auth/config').then((c) => setEnabled(c.passwordResetEnabled)).catch(() => setEnabled(false));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter a valid email address'); return; }
    setLoading(true);
    setError(null);
    try {
      await api('/auth/forgot-password', { body: { email: email.trim(), resetUrlBase: window.location.origin } });
      setSent(true);
    } catch (err) { setError(errMsg(err)); } finally { setLoading(false); }
  };

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to choose a new password."
      footer={<Link to="/login" className="font-medium text-brand-400 hover:text-brand-300">Back to sign in</Link>}>
      {enabled === null ? <Spinner /> : !enabled ? (
        <div className="rounded-xl border border-ink-600 bg-ink-850 p-5">
          <MailX className="mb-3 size-6 text-ink-300" />
          <p className="text-sm font-medium text-ink-50">Email reset isn't set up on this server</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-300">
            Ask an administrator to reset your password. To enable this flow, set <code className="kbd">SMTP_HOST</code>, <code className="kbd">SMTP_PORT</code>, <code className="kbd">SMTP_USER</code>, <code className="kbd">SMTP_PASS</code> and <code className="kbd">SMTP_FROM</code> in <code className="kbd">server/.env</code> and restart the server.
          </p>
        </div>
      ) : sent ? (
        <div className="rounded-xl border border-risk-low/25 bg-risk-low/5 p-5">
          <MailCheck className="mb-3 size-6 text-risk-low" />
          <p className="text-sm font-medium text-ink-50">Check your inbox</p>
          <p className="mt-1.5 text-[13px] text-ink-300">If an account exists for {email}, a reset link is on its way. It expires in 30 minutes.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email" error={error ?? undefined}>
            <Input id="email" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!error} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}
