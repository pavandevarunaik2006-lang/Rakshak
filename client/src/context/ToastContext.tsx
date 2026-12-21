import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

type Tone = 'success' | 'error' | 'info';
interface Toast { id: number; tone: Tone; title: string; message?: string }
const Ctx = createContext<(tone: Tone, title: string, message?: string) => void>(() => {});

let seq = 0;
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));
  const push = useCallback((tone: Tone, title: string, message?: string) => {
    const id = ++seq;
    setToasts((t) => [...t.slice(-3), { id, tone, title, message }]);
    setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4500);
  }, []);
  const Icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  const color = { success: 'text-risk-low', error: 'text-risk-critical', info: 'text-brand-400' };
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[2000] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end" aria-live="polite">
        {toasts.map((t) => {
          const I = Icon[t.tone];
          return (
            <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-xl border border-ink-600 bg-ink-800/95 p-3.5 shadow-2xl shadow-black/40 backdrop-blur">
              <I className={`mt-0.5 size-4.5 shrink-0 ${color[t.tone]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink-50">{t.title}</p>
                {t.message && <p className="mt-0.5 text-[13px] text-ink-300">{t.message}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} className="rounded p-0.5 text-ink-400 hover:text-ink-100" aria-label="Dismiss"><X className="size-4" /></button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
export const useToast = () => useContext(Ctx);
