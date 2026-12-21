import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, errMsg } from '../lib/api';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Field, Input, cx } from '../components/ui';

export const passwordRules = (p: string) => [
  { ok: p.length >= 8, label: 'At least 8 characters' },
  { ok: /[A-Za-z]/.test(p), label: 'A letter' },
  { ok: /[0-9]/.test(p), label: 'A number' },
];

export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {passwordRules(value).map((r) => (
        <li key={r.label} className={cx('flex items-center gap-1 text-xs', r.ok ? 'text-risk-low' : 'text-ink-400')}><Check className="size-3" />{r.label}</li>
      ))}
    </ul>
  );
}

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const f: Record<string, string> = {};
    if (form.name.trim().length < 2) f.name = 'Enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) f.email = 'Enter a valid email address';
    if (!passwordRules(form.password).every((r) => r.ok)) f.password = 'Password does not meet the requirements';
    if (form.confirm !== form.password) f.confirm = 'Passwords do not match';
    setFields(f);
    if (Object.keys(f).length) return;
    setLoading(true);
    setError(null);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      toast('success', 'Account created', 'Welcome to Rakshak.');
      nav('/dashboard', { replace: true });
    } catch (err) {
      setError(errMsg(err));
      if (err instanceof ApiError && err.fields) setFields(err.fields);
    } finally { setLoading(false); }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Report hazards in your area and get warnings for the roads you use."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-brand-400 hover:text-brand-300">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <div role="alert" className="rounded-lg border border-risk-critical/30 bg-risk-critical/8 px-3.5 py-2.5 text-[13px] text-red-200">{error}</div>}
        <Field label="Full name" htmlFor="name" error={fields.name}>
          <Input id="name" autoComplete="name" autoFocus value={form.name} onChange={set('name')} invalid={!!fields.name} />
        </Field>
        <Field label="Email" htmlFor="email" error={fields.email}>
          <Input id="email" type="email" autoComplete="email" value={form.email} onChange={set('email')} invalid={!!fields.email} placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="password" error={fields.password}>
          <div className="relative">
            <Input id="password" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} invalid={!!fields.password} className="pr-10" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-100" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <PasswordChecklist value={form.password} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" error={fields.confirm}>
          <Input id="confirm" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} invalid={!!fields.confirm} />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={loading}>Create account</Button>
        <p className="text-center text-xs text-ink-400">New accounts are citizen accounts. Administrators are assigned by an existing admin.</p>
      </form>
    </AuthLayout>
  );
}
