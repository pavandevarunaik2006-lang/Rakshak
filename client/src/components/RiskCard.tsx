import { AlertTriangle, Info } from 'lucide-react';
import type { RiskResult } from '../lib/types';
import { RISK } from '../lib/constants';
import { ago } from '../lib/format';
import { cx } from './ui';
import { useCountUp } from '../hooks/useCountUp';

export function RiskGauge({ score, category, size = 120 }: { score: number; category: RiskResult['category']; size?: number }) {
  const r = 42, c = 2 * Math.PI * r, arc = c * 0.75;
  const color = RISK[category].color;
  // The number and the arc are driven by one value, so they arrive together.
  const shown = useCountUp(score, { duration: 1000 });
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-[225deg]">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-ink-700)" strokeWidth="8" strokeDasharray={`${arc} ${c}`} strokeLinecap="round" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8" strokeDasharray={`${(arc * shown) / 100} ${c}`} strokeLinecap="round" opacity={shown === 0 && score > 0 ? 0 : 1} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] leading-none font-semibold tracking-tight text-ink-50 tabular" style={{ fontSize: size * 0.24 }}>{shown}</span>
        <span className="mt-1 text-[11px] font-semibold tracking-wide uppercase" style={{ color }}>{RISK[category].label}</span>
      </div>
    </div>
  );
}

export function RiskFactors({ risk, compact }: { risk: RiskResult; compact?: boolean }) {
  return (
    <ul className="space-y-3">
      {risk.factors.map((f) => (
        <li key={f.key}>
          <div className="flex items-center justify-between gap-3 text-[13px]">
            <span className={cx('flex items-center gap-1.5', f.unavailable ? 'text-ink-300' : 'text-ink-100')}>
              {f.unavailable && <AlertTriangle className="size-3.5 text-risk-moderate" />}{f.label}
            </span>
            <span className="font-mono text-xs text-ink-200 tabular">{f.points} <span className="text-ink-400">/ {f.max}</span></span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700">
            <div className="rk-bar h-full rounded-full bg-brand-400 transition-[width] duration-500" style={{ width: `${(f.points / f.max) * 100}%` }} />
          </div>
          {!compact && <p className="mt-1.5 text-xs leading-relaxed text-ink-300">{f.detail}</p>}
        </li>
      ))}
    </ul>
  );
}

export function MethodNote({ risk }: { risk: RiskResult }) {
  return (
    <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-400">
      <Info className="mt-px size-3.5 shrink-0" />
      <span>{risk.method.label} — a transparent points system, not a machine-learning prediction. Updated {ago(risk.updatedAt)}.</span>
    </p>
  );
}
