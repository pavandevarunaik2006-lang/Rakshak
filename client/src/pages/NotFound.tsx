import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/layout/Logo';
import { Button } from '../components/ui';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col bg-ink-900 px-6 py-8">
      <Logo />
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="mb-6 flex size-16 items-center justify-center rounded-2xl border border-ink-600 bg-ink-850 text-brand-400"><Compass className="size-8" /></div>
        <p className="font-mono text-sm text-brand-400">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-50">This road doesn't go anywhere</h1>
        <p className="mt-2 max-w-sm text-sm text-ink-300">The page you were looking for doesn't exist or has moved.</p>
        <div className="mt-6 flex gap-2">
          <Link to={user ? '/dashboard' : '/'}><Button>{user ? 'Go to dashboard' : 'Go home'}</Button></Link>
          <Link to={user ? '/map' : '/login'}><Button variant="secondary">{user ? 'Open the map' : 'Sign in'}</Button></Link>
        </div>
      </div>
    </div>
  );
}
