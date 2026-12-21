import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, errMsg } from '../lib/api';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { DemoAccess } from '../components/DemoAccess';
import { useAppConfig } from '../hooks/useAppConfig';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const config = useAppConfig();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const f: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) f.email = 'Enter a valid email address';
    if (!password) f.password = 'Enter your password';
    setFields(f);
    if (Object.keys(f).length) return;
    setLoading(true);
    setError(null);
    try {
      await login(email.trim(), password);
      nav((loc.state as { from?: string })?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(errMsg(err));
      if (err instanceof ApiError && err.fields) setFields(err.fields);
    } finally { setLoading(false); }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to see hazards, plan routes and track your reports."
      footer={<>New to Rakshak? <Link to="/register" className="font-medium text-brand-400 hover:text-brand-300">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <div role="alert" className="rounded-lg border border-risk-critical/30 bg-risk-critical/8 px-3.5 py-2.5 text-[13px] text-red-200">{error}</div>}
        <Field label="Email" htmlFor="email" error={fields.email}>
          <Input id="email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!fields.email} placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="password" error={fields.password}>
          <div className="relative">
            <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!fields.password} className="pr-10" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-100" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-[13px] text-ink-300 hover:text-ink-100">Forgot password?</Link></div>
        <Button type="submit" className="w-full" size="lg" loading={loading}>Sign in</Button>
      </form>
      {config?.demoMode && (
        <div id="demo" className="mt-8">
          <div className="mb-4 flex items-center gap-3 text-xs text-ink-400"><span className="hairline flex-1" />Or explore with a demo account<span className="hairline flex-1" /></div>
          <DemoAccess compact />
        </div>
      )}
    </AuthLayout>
  );
}
