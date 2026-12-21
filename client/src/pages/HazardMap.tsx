import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Marker, Popup, useMap } from 'react-leaflet';
import type L from 'leaflet';
import { Crosshair, Filter, ListFilter, Loader2, MapPin, PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, SearchX, X } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import type { Category, Incident, Place, Severity, Status } from '../lib/types';
import { CATEGORIES, CATEGORY_KEYS, SEVERITIES, SEVERITY_KEYS, STATUSES } from '../lib/constants';
import { ago } from '../lib/format';
import { useLocationCtx, getCurrentPosition } from '../context/LocationContext';
import { useToast } from '../context/ToastContext';
import { BaseMap, BoundsWatcher, FlyTo, InvalidateOnResize } from '../components/map/BaseMap';
import { hazardIcon, pointIcon } from '../components/map/icons';
import { IncidentPopup } from '../components/map/IncidentPopup';
import { LocationSearch } from '../components/map/LocationSearch';
import { IncidentDetailModal } from '../components/IncidentDetail';
import { Button, DemoBadge, EmptyState, IconButton, SeverityBadge, Select, StatusBadge, cx } from '../components/ui';

type Bounds = { minLat: number; maxLat: number; minLng: number; maxLng: number };
const VIEW_STATUSES: Status[] = ['pending', 'verified', 'in_progress', 'resolved'];

function OpenPopup({ id, markers }: { id: number | null; markers: Map<number, L.Marker> }) {
  const map = useMap();
  useEffect(() => {
    if (id == null) return;
    const m = markers.get(id);
    if (m) { map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 15), { duration: 0.6 }); setTimeout(() => m.openPopup(), 650); }
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function HazardMap() {
  const { place, setPlace } = useLocationCtx();
  const toast = useToast();
  const nav = useNavigate();
  const [panel, setPanel] = useState(() => window.innerWidth >= 1024);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number }>({ lat: place.lat, lng: place.lng });
  const [fly, setFly] = useState<[number, number] | null>(null);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [search, setSearch] = useState<Place | null>(null);
  const [cats, setCats] = useState<Set<Category>>(new Set());
  const [sevs, setSevs] = useState<Set<Severity>>(new Set());
  const [statuses, setStatuses] = useState<Set<Status>>(new Set(['pending', 'verified', 'in_progress']));
  const [days, setDays] = useState('');
  const [items, setItems] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const markers = useMemo(() => new Map<number, L.Marker>(), []);

  const query = useMemo(() => {
    if (!bounds) return null;
    const p = new URLSearchParams({
      minLat: bounds.minLat.toFixed(5), maxLat: bounds.maxLat.toFixed(5), minLng: bounds.minLng.toFixed(5), maxLng: bounds.maxLng.toFixed(5), limit: '800',
    });
    if (statuses.size) p.set('status', [...statuses].join(','));
    if (cats.size) p.set('category', [...cats].join(','));
    if (sevs.size) p.set('severity', [...sevs].join(','));
    if (days) p.set('days', days);
    return p.toString();
  }, [bounds, cats, sevs, statuses, days]);

  useEffect(() => {
    if (!query) return;
    if (statuses.size === 0) { setItems([]); setLoading(false); return; }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      api<{ incidents: Incident[] }>(`/incidents?${query}`, { signal: ctrl.signal })
        .then((d) => { setItems(d.incidents); setError(null); })
        .catch((e) => { if (e.name !== 'AbortError') setError(errMsg(e)); })
        .finally(() => setLoading(false));
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, statuses.size]);

  const toggle = <T,>(set: Set<T>, v: T, fn: (s: Set<T>) => void) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); fn(n); };
  const filtersActive = cats.size > 0 || sevs.size > 0 || days !== '' || statuses.size !== 3 || !['pending', 'verified', 'in_progress'].every((s) => statuses.has(s as Status));
  const reset = () => { setCats(new Set()); setSevs(new Set()); setDays(''); setStatuses(new Set(['pending', 'verified', 'in_progress'])); };

  const gps = async () => {
    setLocating(true);
    try {
      const p = await getCurrentPosition();
      setMe([p.lat, p.lng]);
      setFly([p.lat, p.lng]);
      setPlace({ name: 'Current location', detail: `±${Math.round(p.accuracy)} m`, lat: p.lat, lng: p.lng });
    } catch (e) { toast('error', 'Location unavailable', errMsg(e)); } finally { setLocating(false); }
  };

  const sorted = useMemo(() => [...items].sort((a, b) => SEVERITY_KEYS.indexOf(b.severity) - SEVERITY_KEYS.indexOf(a.severity) || +new Date(b.createdAt) - +new Date(a.createdAt)), [items]);

  return (
    <div className="relative flex h-full">
      {/* Side panel */}
      <aside className={cx('absolute inset-y-0 left-0 z-[1000] flex w-full max-w-[380px] flex-col border-r border-ink-700 bg-ink-900/98 backdrop-blur transition-transform duration-300 sm:w-[380px] lg:relative',
        panel ? 'translate-x-0' : '-translate-x-full lg:absolute')}>
        <div className="space-y-3 border-b border-ink-700 p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-[15px] font-semibold text-ink-50">Live hazard map</h1>
            <IconButton label="Hide panel" onClick={() => setPanel(false)}><PanelLeftClose className="size-4.5" /></IconButton>
          </div>
          <LocationSearch value={search} bias={center} placeholder="Search any place, road or city"
            onSelect={(p) => { setSearch(p); if (p) { setFly([p.lat, p.lng]); if (p.name === 'Current location') setMe([p.lat, p.lng]); } }} />
        </div>

        <div className="space-y-4 border-b border-ink-700 p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-300 uppercase"><Filter className="size-3.5" /> Filters</p>
            {filtersActive && <button onClick={reset} className="flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300"><RotateCcw className="size-3" /> Reset</button>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_KEYS.map((k) => {
              const c = CATEGORIES[k];
              const I = c.icon;
              const on = cats.has(k);
              return (
                <button key={k} onClick={() => toggle(cats, k, setCats)} aria-pressed={on}
                  className={cx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors', on ? 'border-transparent text-ink-50' : 'border-ink-600 text-ink-300 hover:border-ink-500 hover:text-ink-100')}
                  style={on ? { background: `${c.color}2a`, boxShadow: `inset 0 0 0 1px ${c.color}80` } : undefined}>
                  <I className="size-3.5" style={{ color: c.color }} />{c.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SEVERITY_KEYS.map((k) => (
              <button key={k} onClick={() => toggle(sevs, k, setSevs)} aria-pressed={sevs.has(k)}
                className={cx('flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs', sevs.has(k) ? 'border-transparent bg-ink-700 text-ink-50' : 'border-ink-600 text-ink-300 hover:text-ink-100')}>
                <span className="size-2 rounded-full" style={{ background: SEVERITIES[k].color }} />{SEVERITIES[k].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={days} onChange={(e) => setDays(e.target.value)} className="h-9 text-[13px]" aria-label="Time window">
              <option value="">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
            </Select>
            <Select className="h-9 text-[13px]" aria-label="Statuses shown" value={statuses.has('resolved') ? 'all' : 'active'}
              onChange={(e) => setStatuses(new Set(e.target.value === 'all' ? VIEW_STATUSES : ['pending', 'verified', 'in_progress']))}>
              <option value="active">Active only</option><option value="all">Include resolved</option>
            </Select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VIEW_STATUSES.map((s) => (
              <button key={s} onClick={() => toggle(statuses, s, setStatuses)} aria-pressed={statuses.has(s)} className={cx('rounded-md border px-2 py-0.5 text-[11.5px]', statuses.has(s) ? 'border-ink-500 bg-ink-700 text-ink-50' : 'border-ink-700 text-ink-400 line-through')}>{STATUSES[s].label}</button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between px-4 pt-3 pb-2 text-xs text-ink-300">
          <span className="flex items-center gap-1.5"><ListFilter className="size-3.5" />{loading ? 'Loading…' : `${items.length} in view`}</span>
          {loading && <Loader2 className="size-3.5 animate-spin" />}
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {error && <p className="mx-2 rounded-lg border border-risk-critical/30 bg-risk-critical/5 p-3 text-[13px] text-ink-100">{error}</p>}
          {!loading && !error && items.length === 0 && (
            <EmptyState icon={<SearchX className="size-5" />} title="No hazards in this view" body="No one has reported a matching hazard here. That doesn't guarantee the roads are clear — zoom out or change the filters." />
          )}
          {sorted.map((i) => {
            const C = CATEGORIES[i.category];
            const I = C.icon;
            return (
              <button key={i.id} onClick={() => { setFocusId(null); setTimeout(() => setFocusId(i.id), 0); if (window.innerWidth < 1024) setPanel(false); }}
                className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-ink-800">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${C.color}1f`, color: C.color }}><I className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] text-ink-50">{i.title}</span>
                  <span className="block truncate text-xs text-ink-400">{i.address || C.label} · {ago(i.occurredAt)}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1"><SeverityBadge severity={i.severity} /><StatusBadge status={i.status} />{i.isDemo && <DemoBadge />}</span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Map */}
      <div className="relative flex-1">
        <BaseMap center={[place.lat, place.lng]} zoom={12} className="h-full">
          <InvalidateOnResize />
          <FlyTo center={fly} zoom={15} />
          <BoundsWatcher onChange={(b) => { setBounds({ minLat: b.getSouth(), maxLat: b.getNorth(), minLng: b.getWest(), maxLng: b.getEast() }); const c = b.getCenter(); setCenter({ lat: c.lat, lng: c.lng }); }} />
          <OpenPopup id={focusId} markers={markers} />
          {me && <Marker position={me} icon={pointIcon('me')} />}
          {search && search.name !== 'Current location' && <Marker position={[search.lat, search.lng]} icon={pointIcon('pick')} />}
          {items.map((i) => (
            <Marker key={i.id} position={[i.latitude, i.longitude]} icon={hazardIcon(i.category, i.severity, i.status)}
              ref={(m) => { if (m) markers.set(i.id, m); else markers.delete(i.id); }}>
              <Popup><IncidentPopup incident={i} onOpen={setOpenId} /></Popup>
            </Marker>
          ))}
        </BaseMap>

        {!panel && (
          <Button variant="secondary" size="sm" className="absolute top-3 left-3 z-[500] shadow-lg" icon={<PanelLeftOpen className="size-4" />} onClick={() => setPanel(true)}>
            Search & filters{filtersActive ? ' •' : ''}
          </Button>
        )}
        <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
          <button onClick={gps} disabled={locating} aria-label="Show my location" title="Show my location"
            className="flex size-10 items-center justify-center rounded-xl border border-ink-600 bg-ink-800/95 text-brand-400 shadow-lg backdrop-blur hover:bg-ink-700 disabled:opacity-60">
            {locating ? <Loader2 className="size-4.5 animate-spin" /> : <Crosshair className="size-4.5" />}
          </button>
          <button onClick={() => nav(`/report?lat=${center.lat.toFixed(6)}&lng=${center.lng.toFixed(6)}`)} aria-label="Report a hazard at the map centre" title="Report a hazard at the map centre"
            className="flex size-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30 hover:bg-brand-400">
            <Plus className="size-5" />
          </button>
        </div>

        {/* Legend */}
        <div className="absolute bottom-8 left-3 z-[500] hidden rounded-xl border border-ink-600 bg-ink-850/95 p-3 text-[11.5px] shadow-lg backdrop-blur sm:block">
          <p className="mb-2 font-medium text-ink-200">Pin outline = severity</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {SEVERITY_KEYS.map((k) => <span key={k} className="flex items-center gap-1.5 text-ink-300"><span className="size-2.5 rounded-full border-2" style={{ borderColor: SEVERITIES[k].color }} />{SEVERITIES[k].label}</span>)}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-ink-400"><span className="inline-block h-0 w-4 border-t-2 border-dashed border-ink-300" /> Dashed = unverified</p>
          <p className="mt-1 flex items-center gap-1.5 text-ink-400"><MapPin className="size-3" /> Faded = resolved</p>
        </div>
        {search && (
          <div className="absolute top-3 left-1/2 z-[500] hidden -translate-x-1/2 items-center gap-2 rounded-full border border-ink-600 bg-ink-850/95 py-1 pr-1 pl-3 text-xs text-ink-100 shadow-lg backdrop-blur md:flex">
            <MapPin className="size-3.5 text-brand-400" /> {search.name}
            <button onClick={() => setSearch(null)} className="rounded-full p-1 text-ink-400 hover:bg-ink-700 hover:text-ink-100" aria-label="Clear searched place"><X className="size-3" /></button>
          </div>
        )}
      </div>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => setBounds((b) => (b ? { ...b } : b))} />
    </div>
  );
}
