import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2, X } from 'lucide-react';
import { CATEGORIES, RISK, SEVERITIES, STATUSES } from '../../lib/constants';
import type { Category, RiskCategory, Severity, Status } from '../../lib/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
const variants: Record<Variant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-400 shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(0_0_0/0.4),0_4px_14px_-4px_rgb(14_165_233/0.45)] disabled:hover:bg-brand-500',
  secondary: 'bg-ink-700 text-ink-50 hover:bg-ink-600 border border-ink-600',
  outline: 'border border-ink-500 text-ink-100 hover:bg-ink-750 hover:border-ink-400',
  ghost: 'text-ink-200 hover:bg-ink-750 hover:text-ink-50',
  danger: 'bg-risk-critical/90 text-white hover:bg-risk-critical',
};
const sizes = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-11 px-5 text-[15px] gap-2' };

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: keyof typeof sizes; loading?: boolean; icon?: ReactNode }
export const Button = forwardRef<HTMLButtonElement, BtnProps>(({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) => (
  <button ref={ref} disabled={disabled || loading}
    className={cx('inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50', variants[variant], sizes[size], className)}
    {...rest}>
    {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
    {children}
  </button>
));

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>(({ label, className, children, ...rest }, ref) => (
  <button ref={ref} aria-label={label} title={label}
    className={cx('inline-flex size-9 items-center justify-center rounded-lg text-ink-300 transition-colors hover:bg-ink-750 hover:text-ink-50 disabled:opacity-40', className)} {...rest}>
    {children}
  </button>
));

// ---------- Card ----------
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('card', className)} {...rest}>{children}</div>;
}
export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ink-600/60 px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="text-ink-300">{icon}</span>}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink-50">{title}</h3>
          {subtitle && <p className="mt-0.5 truncate text-xs text-ink-300">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// ---------- Form fields ----------
export function Field({ label, error, hint, children, htmlFor, required }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; htmlFor?: string; required?: boolean }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">{label}{required && <span className="ml-0.5 text-risk-critical">*</span>}</label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-risk-critical" role="alert">{error}</p> : hint ? <p className="mt-1.5 text-xs text-ink-300">{hint}</p> : null}
    </div>
  );
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(({ className, invalid, ...rest }, ref) => (
  <input ref={ref} aria-invalid={invalid || undefined} className={cx('input', invalid && 'input-error', className)} {...rest} />
));
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(({ className, invalid, ...rest }, ref) => (
  <textarea ref={ref} aria-invalid={invalid || undefined} className={cx('input h-auto min-h-24 py-2.5 leading-relaxed', invalid && 'input-error', className)} {...rest} />
));
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(({ className, invalid, children, ...rest }, ref) => (
  <select ref={ref} aria-invalid={invalid || undefined}
    className={cx('input appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2716%27%20height=%2716%27%20fill=%27none%27%20stroke=%27%237d8ba5%27%20stroke-width=%272%27%3E%3Cpath%20d=%27M4%206l4%204%204-4%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9', invalid && 'input-error', className)} {...rest}>
    {children}
  </select>
));

// ---------- Badges ----------
const tones = {
  amber: 'bg-amber-400/10 text-amber-300 ring-amber-400/25',
  blue: 'bg-sky-400/10 text-sky-300 ring-sky-400/25',
  violet: 'bg-violet-400/10 text-violet-300 ring-violet-400/25',
  green: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25',
  gray: 'bg-ink-400/15 text-ink-200 ring-ink-400/30',
  red: 'bg-red-500/10 text-red-300 ring-red-400/30',
};
export function Badge({ tone = 'gray', children, className, dot }: { tone?: keyof typeof tones; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
export const StatusBadge = ({ status }: { status: Status }) => <Badge tone={STATUSES[status].tone} dot>{STATUSES[status].label}</Badge>;
export function SeverityBadge({ severity, label }: { severity: Severity | RiskCategory; label?: string }) {
  const s = SEVERITIES[severity];
  return <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset', s.bg, s.text, s.ring)}>{label ?? s.label}</span>;
}
export const DemoBadge = () => <Badge tone="gray" className="!text-[10.5px] uppercase tracking-wide">Demo</Badge>;
export function CategoryChip({ category, size = 'md' }: { category: Category; size?: 'sm' | 'md' }) {
  const c = CATEGORIES[category];
  const I = c.icon;
  return (
    <span className="inline-flex items-center gap-1.5 text-ink-200" style={{ fontSize: size === 'sm' ? 12 : 13 }}>
      <span className="inline-flex items-center justify-center rounded-md" style={{ background: `${c.color}22`, color: c.color, width: size === 'sm' ? 20 : 24, height: size === 'sm' ? 20 : 24 }}>
        <I className={size === 'sm' ? 'size-3' : 'size-3.5'} />
      </span>
      {c.label}
    </span>
  );
}
export function RiskPill({ score, category }: { score: number; category: RiskCategory }) {
  const s = RISK[category];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset tabular', s.bg, s.text, s.ring)}>
      <span className="size-1.5 rounded-full" style={{ background: s.color }} />{score} · {s.label}
    </span>
  );
}

// ---------- Feedback ----------
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cx('animate-spin text-ink-300', className || 'size-5')} />;
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-ink-700/70', className)} />;
}
export function EmptyState({ icon, title, body, action, className }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 text-ink-300">{icon}</div>
      <p className="text-sm font-medium text-ink-50">{title}</p>
      {body && <p className="mt-1 max-w-sm text-[13px] text-ink-300">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-risk-critical/25 bg-risk-critical/5 px-5 py-6 text-center">
      <p className="text-sm text-ink-100">{message}</p>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1500] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[3px] animate-fade-in sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={cx('flex max-h-[92vh] w-full animate-dialog-in flex-col overflow-hidden rounded-t-2xl border border-ink-600 bg-ink-850 shadow-2xl sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between gap-4 border-b border-ink-600/70 px-5 py-4">
          <h2 className="min-w-0 truncate text-[15px] font-semibold text-ink-50">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X className="size-4.5" /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-ink-600/70 bg-ink-850 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Segmented control ----------
export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-lg border border-ink-600 bg-ink-800 p-0.5" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cx('rounded-md font-medium transition-colors', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
            value === o.value ? 'bg-ink-600 text-ink-50 shadow-sm' : 'text-ink-300 hover:text-ink-100')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-ink-50">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-300">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
