import { useEffect, useId, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import type { GeoResult, Place } from '../../lib/types';
import { getCurrentPosition } from '../../context/LocationContext';
import { cx } from '../ui';

interface Props {
  value: Place | null;
  onSelect: (p: Place | null) => void;
  placeholder?: string;
  allowCurrent?: boolean;
  bias?: { lat: number; lng: number };
  leading?: React.ReactNode;
  className?: string;
  autoFocus?: boolean;
  inputClassName?: string;
}

export function LocationSearch({ value, onSelect, placeholder = 'Search a place, road or area', allowCurrent = true, bias, leading, className, autoFocus, inputClassName }: Props) {
  const [text, setText] = useState(value?.name ?? '');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [gps, setGps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const ctrl = useRef<AbortController | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => { setText(value?.name ?? ''); }, [value?.name, value?.lat, value?.lng]);

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2 || q === value?.name) { setResults([]); setLoading(false); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      try {
        const params = new URLSearchParams({ q });
        if (bias) { params.set('lat', String(bias.lat)); params.set('lng', String(bias.lng)); }
        const d = await api<{ results: GeoResult[] }>(`/geo/search?${params}`, { signal: ctrl.current.signal });
        setResults(d.results);
        setError(d.results.length ? null : 'No places found. Try a different spelling or a nearby landmark.');
        setActive(-1);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') { setResults([]); setError(errMsg(e)); }
      } finally {
        setLoading(false);
      }
    }, 320);
    return () => clearTimeout(t);
  }, [text, open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const choose = (p: Place) => { onSelect(p); setText(p.name); setOpen(false); setResults([]); setError(null); };

  const useGps = async () => {
    setGps(true);
    setError(null);
    try {
      const pos = await getCurrentPosition();
      choose({ name: 'Current location', detail: `GPS ±${Math.round(pos.accuracy)} m`, lat: pos.lat, lng: pos.lng });
    } catch (e) {
      setError(errMsg(e));
      setOpen(true);
    } finally {
      setGps(false);
    }
  };

  const showCurrent = allowCurrent && open && text.trim().length < 2;
  const items = results;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const pick = items[active] ?? items[0];
      if (pick) choose(pick);
    } else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={box} className={cx('relative', className)}>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-300">
          {leading ?? <Search className="size-4" />}
        </span>
        <input
          role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoFocus={autoFocus}
          className={cx('input pr-[4.5rem] pl-9', inputClassName)} placeholder={placeholder} value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); if (value) onSelect(null); }}
          onFocus={() => setOpen(true)} onKeyDown={onKey}
        />
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {loading && <Loader2 className="size-4 animate-spin text-ink-300" />}
          {text && (
            <button type="button" aria-label="Clear" onClick={() => { setText(''); onSelect(null); setResults([]); setOpen(true); }} className="rounded-md p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100"><X className="size-3.5" /></button>
          )}
          {allowCurrent && (
            <button type="button" aria-label="Use my current location" title="Use my current location" onClick={useGps} disabled={gps} className="rounded-md p-1.5 text-brand-400 hover:bg-ink-700 disabled:opacity-50">
              {gps ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}
            </button>
          )}
        </div>
      </div>
      {open && (showCurrent || items.length > 0 || error) && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-[1200] mt-1.5 max-h-80 animate-fade-in overflow-y-auto rounded-xl border border-ink-600 bg-ink-800 p-1 shadow-2xl shadow-black/50">
          {showCurrent && (
            <li>
              <button type="button" onClick={useGps} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-ink-700">
                <span className="flex size-7 items-center justify-center rounded-md bg-brand-500/15 text-brand-400"><Crosshair className="size-3.5" /></span>
                <span className="text-sm text-ink-50">Use my current location</span>
              </button>
            </li>
          )}
          {items.map((r, i) => (
            <li key={`${r.id}-${i}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => choose(r)}
                className={cx('flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left', i === active ? 'bg-ink-700' : 'hover:bg-ink-700')}>
                <MapPin className="mt-0.5 size-4 shrink-0 text-ink-300" />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink-50">{r.name}</span>
                  {r.detail && <span className="block truncate text-xs text-ink-300">{r.detail}</span>}
                </span>
              </button>
            </li>
          ))}
          {error && !items.length && <li className="px-3 py-2.5 text-[13px] text-ink-300">{error}</li>}
          {items.length > 0 && <li className="px-3 pt-1.5 pb-1 text-[10.5px] text-ink-400">Search by Photon · © OpenStreetMap contributors</li>}
        </ul>
      )}
    </div>
  );
}
