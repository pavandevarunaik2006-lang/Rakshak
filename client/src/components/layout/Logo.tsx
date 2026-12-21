import { Link } from 'react-router-dom';

export function LogoMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0e1a2e" />
      <path d="M16 5l9 3.5v6.6c0 5.6-3.8 10.2-9 11.9-5.2-1.7-9-6.3-9-11.9V8.5L16 5z" fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M11.5 18.5c2-1.2 3-3.6 4.5-3.6s2.5 2.4 4.5 3.6" fill="none" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="16" cy="12.2" r="1.7" fill="#38bdf8" />
    </svg>
  );
}

export function Logo({ to = '/', compact }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-lg" aria-label="Rakshak home">
      <LogoMark />
      {!compact && <span className="text-[15px] font-semibold tracking-tight text-ink-50">Rakshak</span>}
    </Link>
  );
}
