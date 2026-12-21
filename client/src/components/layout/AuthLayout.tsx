import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Logo } from './Logo';

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-ink-900 lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-50">{title}</h1>
          <p className="mt-1.5 mb-8 text-sm text-ink-300">{subtitle}</p>
          {children}
          {footer && <div className="mt-8 text-center text-sm text-ink-300">{footer}</div>}
        </div>
        <p className="text-xs text-ink-400">© {new Date().getFullYear()} Rakshak · <Link to="/" className="hover:text-ink-200">Home</Link></p>
      </div>
      <div className="relative hidden overflow-hidden border-l border-ink-700 bg-ink-950 lg:block">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e2a4122_1px,transparent_1px),linear-gradient(to_bottom,#1e2a4122_1px,transparent_1px)] bg-[size:44px_44px]" />
        <svg className="absolute inset-0 size-full" viewBox="0 0 600 700" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <path d="M-20 520 C 120 480, 160 360, 300 340 S 520 250, 640 120" stroke="#1e2a41" strokeWidth="18" fill="none" strokeLinecap="round" />
          <path d="M-20 520 C 120 480, 160 360, 300 340 S 520 250, 640 120" stroke="#38bdf8" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="1 0" opacity=".85" />
          <path d="M80 -20 C 140 160, 200 260, 300 340 S 420 560, 380 760" stroke="#1e2a41" strokeWidth="12" fill="none" />
          {[[300, 340, '#ef4444'], [170, 430, '#f97316'], [470, 230, '#eab308'], [360, 520, '#22c55e']].map(([x, y, c], i) => (
            <g key={i}>
              <circle cx={x as number} cy={y as number} r="22" fill={c as string} opacity=".12" />
              <circle cx={x as number} cy={y as number} r="7" fill={c as string} stroke="#05080f" strokeWidth="3" />
            </g>
          ))}
        </svg>
        <div className="absolute inset-x-10 bottom-10 rounded-2xl border border-ink-600/70 bg-ink-850/85 p-6 backdrop-blur">
          <p className="text-[15px] font-medium text-ink-50">Know the risk before you leave.</p>
          <ul className="mt-4 space-y-2.5 text-[13px] text-ink-200">
            {['Live map of citizen-reported road hazards', 'Routes scored against reports and rainfall', 'Verified by administrators, never guessed'].map((t) => (
              <li key={t} className="flex items-center gap-2.5"><CheckCircle2 className="size-4 text-brand-400" />{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
