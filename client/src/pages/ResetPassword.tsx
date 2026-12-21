import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { PasswordChecklist, passwordRules } from './Register';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const nav = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordRules(pw).every((r) => r.ok)) return setError('Password does not meet the requirements');
    if (pw !== confirm) return setError('Passwords do not match');
    setLoading(true);
    setError(null);
    try {
      await api('/auth/reset-password', { body: { token, password: pw } });
      toast('success', 'Password updated', 'Sign in with your new password.');
      nav('/login', { replace: true });
    } catch (err) { setError(errMsg(err)); } finally { setLoading(false); }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Your reset link is valid for 30 minutes." footer={<Link to="/login" className="font-medium text-brand-400">Back to sign in</Link>}>
      {!token ? <p className="text-sm text-ink-300">This link is missing its reset token. <Link to="/forgot-password" className="text-brand-400">Request a new link.</Link></p> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <div role="alert" className="rounded-lg border border-risk-critical/30 bg-risk-critical/8 px-3.5 py-2.5 text-[13px] text-red-200">{error}</div>}
          <Field label="New password" htmlFor="pw"><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /><PasswordChecklist value={pw} /></Field>
          <Field label="Confirm password" htmlFor="confirm"><Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          <Button type="submit" className="w-full" size="lg" loading={loading}>Update password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
