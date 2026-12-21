import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from the previous value to `target` with an expo ease-out. Jumps straight there under reduced motion. */
export function useCountUp(target: number | undefined, { duration = 900, delay = 0 } = {}) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (target === undefined) return;
    if (reduced()) { setValue(target); from.current = target; return; }
    const start = from.current;
    let raf = 0;
    let t0 = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(2, -10 * p);
      setValue(Math.round(start + (target - start) * (p === 1 ? 1 : eased)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    const timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, duration, delay]);
  return value;
}
