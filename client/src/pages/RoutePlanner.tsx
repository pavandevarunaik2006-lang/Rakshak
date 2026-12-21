import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import type L from 'leaflet';
import { Marker, Polyline, Popup, Tooltip } from 'react-leaflet';
import {
  AlertTriangle, ArrowDownUp, ChevronDown, Clock, CornerUpRight, Flag, History, Info, Loader2, Navigation, PanelLeftClose, PanelLeftOpen, RotateCcw, Route as RouteIcon, ShieldAlert, Trash2,
} from 'lucide-react';
import { api, errMsg } from '../lib/api';
import type { Place, PlannedRoute, RouteHazard } from '../lib/types';
import { CATEGORIES, RISK, SEVERITIES } from '../lib/constants';
import { ago, duration, km } from '../lib/format';
import { useLocationCtx } from '../context/LocationContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';

/** A polyline that draws itself along the road once, when a route first appears. */
function DrawnLine(props: ComponentProps<typeof Polyline>) {
  const ref = useRef<L.Polyline>(null);
  useEffect(() => {
    const el = ref.current?.getElement() as SVGPathElement | undefined;
    if (!el) return;
    el.setAttribute('pathLength', '1');
    el.classList.add('rk-draw');
    const done = () => { el.classList.remove('rk-draw'); el.removeAttribute('pathLength'); };
    el.addEventListener('animationend', done, { once: true });
    return () => el.removeEventListener('animationend', done);
  }, []);
  return <Polyline ref={ref} {...props} />;
}
import { useAsync } from '../hooks/useAsync';
import { BaseMap, FitBounds, InvalidateOnResize } from '../components/map/BaseMap';
import { hazardIcon, pointIcon } from '../components/map/icons';
import { IncidentPopup } from '../components/map/IncidentPopup';
import { LocationSearch } from '../components/map/LocationSearch';
import { IncidentDetailModal } from '../components/IncidentDetail';
import { RiskFactors, RiskGauge, MethodNote } from '../components/RiskCard';
import { Badge, Button, DemoBadge, EmptyState, IconButton, RiskPill, SeverityBadge, StatusBadge, cx } from '../components/ui';

interface PlanResponse {
  origin: Place & { label: string }; destination: Place & { label: string };
  routes: PlannedRoute[]; alternativesAvailable: boolean; provider: string; disclaimer: string;
  weather: { rainPast24h: number; rainNext24h: number; condition: string; temperature: number } | null;
}
interface HistoryItem { id: number; originLabel: string; originLat: number; originLng: number; destLabel: string; destLat: number; destLng: number; distanceM: number; durationS: number; riskScore: number; hazardCount: number; routeCount: number; createdAt: string }

const label = (p: Place) => (p.detail && p.name !== 'Current location' ? `${p.name}, ${p.detail}` : p.name);
const riskCat = (s: number) => (s >= 75 ? 'critical' : s >= 50 ? 'high' : s >= 25 ? 'moderate' : 'low') as keyof typeof RISK;

function HazardRow({ h, onOpen }: { h: RouteHazard; onOpen: (id: number) => void }) {
  const C = CATEGORIES[h.category];
  const I = C.icon;
  return (
    <button onClick={() => onOpen(h.id)} className="flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-ink-800">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${C.color}1f`, color: C.color }}><I className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] text-ink-50">{h.title}</span>
        <span className="block text-[11.5px] text-ink-400">
          {km(h.alongRouteM)} into the trip · {h.road} · {h.proximity === 'on' ? 'on the route' : `${h.distanceFromRouteM} m off route`}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1">
          <SeverityBadge severity={h.severity} />
          {h.status === 'pending' ? <Badge tone="amber">Unverified report</Badge> : <StatusBadge status={h.status} />}
          {h.isDemo && <DemoBadge />}
        </span>
      </span>
    </button>
  );
}

export default function RoutePlanner() {
  const { place } = useLocationCtx();
  const toast = useToast();
  const { refresh: refreshNotifications } = useNotifications();
  const [panel, setPanel] = useState(true);
  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [tab, setTab] = useState<'risk' | 'hazards' | 'directions'>('risk');
  const history = useAsync(() => api<{ history: HistoryItem[] }>('/routes/history'), []);

  const findRoutes = async (o = origin, d = dest) => {
    if (!o || !d) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api<PlanResponse>('/routes/plan', { body: { origin: { lat: o.lat, lng: o.lng, label: label(o) }, destination: { lat: d.lat, lng: d.lng, label: label(d) } } });
      setPlan(res);
      setSelected(res.routes.findIndex((r) => r.isRecommended));
      setTab('risk');
      history.reload();
      refreshNotifications();
      if (window.innerWidth < 1024) setPanel(true);
    } catch (e) {
      setPlan(null);
      setError(errMsg(e));
    } finally { setLoading(false); }
  };

  // Plan automatically as soon as both ends are chosen.
  useEffect(() => { if (origin && dest) findRoutes(origin, dest); else setPlan(null); }, [origin?.lat, origin?.lng, dest?.lat, dest?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setOrigin(null); setDest(null); setPlan(null); setError(null); };
  const swap = () => { const o = origin; setOrigin(dest); setDest(o); };
  const route = plan?.routes[selected];
  const fitPoints = useMemo<[number, number][]>(() => {
    if (route) return route.geometry.filter((_, i) => i % 5 === 0).map(([lng, lat]) => [lat, lng] as [number, number]);
    return [origin, dest].filter(Boolean).map((p) => [p!.lat, p!.lng] as [number, number]);
  }, [route, origin, dest]);

  return (
    <div className="relative flex h-full">
      <aside className={cx('absolute inset-y-0 left-0 z-[1000] flex w-full max-w-[420px] flex-col border-r border-ink-700 bg-ink-900/98 backdrop-blur transition-transform duration-300 sm:w-[420px] lg:relative',
        panel ? 'translate-x-0' : '-translate-x-full lg:absolute')}>
        {/* Inputs */}
        <div className="border-b border-ink-700 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h1 className="flex items-center gap-2 text-[15px] font-semibold text-ink-50"><RouteIcon className="size-4.5 text-brand-400" /> Smart route planner</h1>
            <IconButton label="Hide panel" onClick={() => setPanel(false)}><PanelLeftClose className="size-4.5" /></IconButton>
          </div>
          <div className="flex gap-2">
            <div className="flex flex-col items-center pt-3.5">
              <span className="size-2.5 rounded-full border-2 border-risk-low" />
              <span className="my-1 h-8 w-px border-l border-dashed border-ink-500" />
              <Flag className="size-3.5 text-risk-critical" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <LocationSearch value={origin} onSelect={setOrigin} bias={place} placeholder="Starting point — or use current location" leading={<span className="text-[11px] font-bold text-risk-low">A</span>} />
              <LocationSearch value={dest} onSelect={setDest} bias={origin ?? place} allowCurrent={false} placeholder="Where to?" leading={<span className="text-[11px] font-bold text-risk-critical">B</span>} />
            </div>
            <div className="flex flex-col justify-center">
              <IconButton label="Swap start and destination" onClick={swap} disabled={!origin && !dest}><ArrowDownUp className="size-4" /></IconButton>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" onClick={() => findRoutes()} disabled={!origin || !dest} loading={loading} icon={<Navigation className="size-4" />}>
              {plan ? 'Recalculate' : 'Find routes'}
            </Button>
            <Button variant="secondary" onClick={reset} disabled={!origin && !dest && !plan} icon={<RotateCcw className="size-4" />}>Clear</Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && (
            <div className="m-4 flex gap-2.5 rounded-xl border border-risk-critical/30 bg-risk-critical/6 p-3.5 text-[13px] text-ink-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-critical" /><div><p>{error}</p><button onClick={() => findRoutes()} className="mt-1.5 text-xs text-brand-400">Try again</button></div>
            </div>
          )}
          {loading && !plan && (
            <div className="flex flex-col items-center gap-3 py-14 text-[13px] text-ink-300"><Loader2 className="size-6 animate-spin text-brand-400" /> Calculating road routes and checking hazards…</div>
          )}

          {!plan && !loading && !error && (
            <div className="p-4">
              {(!origin || !dest) && (
                <p className="mb-4 rounded-xl border border-ink-600/70 bg-ink-850 p-3.5 text-[13px] leading-relaxed text-ink-300">
                  Choose a start and destination. Rakshak calculates the real road route with OSRM, finds reported hazards within 300 m, and scores each route from 0 to 100.
                </p>
              )}
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-300 uppercase"><History className="size-3.5" /> Recent searches</p>
                {!!history.data?.history.length && (
                  <button onClick={async () => { await api('/routes/history', { method: 'DELETE' }); history.reload(); toast('success', 'Search history cleared'); }} className="flex items-center gap-1 text-xs text-ink-400 hover:text-ink-100"><Trash2 className="size-3" /> Clear</button>
                )}
              </div>
              {history.data?.history.length === 0 && <p className="py-4 text-[13px] text-ink-400">Your route searches will appear here.</p>}
              <ul className="space-y-1">
                {history.data?.history.map((h) => (
                  <li key={h.id}>
                    <button onClick={() => { setOrigin({ name: h.originLabel.split(',')[0]!, detail: h.originLabel.split(',').slice(1).join(',').trim(), lat: h.originLat, lng: h.originLng }); setDest({ name: h.destLabel.split(',')[0]!, detail: h.destLabel.split(',').slice(1).join(',').trim(), lat: h.destLat, lng: h.destLng }); }}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-ink-800">
                      <RouteIcon className="size-4 shrink-0 text-ink-400" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-ink-100">{h.originLabel.split(',')[0]} → {h.destLabel.split(',')[0]}</span>
                        <span className="block text-[11.5px] text-ink-400">{km(h.distanceM)} · {duration(h.durationS)} · {h.hazardCount} hazard{h.hazardCount === 1 ? '' : 's'} · {ago(h.createdAt)}</span>
                      </span>
                      <RiskPill score={h.riskScore} category={riskCat(h.riskScore)} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {plan && route && (
            <div className={cx('space-y-4 p-4', loading && 'opacity-60')}>
              {/* Comparison */}
              <div>
                <p className="mb-2 text-xs font-semibold tracking-wide text-ink-300 uppercase">{plan.routes.length > 1 ? `${plan.routes.length} routes compared` : 'Route'}</p>
                <div className="space-y-2">
                  {plan.routes.map((r, i) => (
                    <button key={r.index} onClick={() => setSelected(i)}
                      className={cx('w-full rounded-xl border p-3 text-left transition-colors', i === selected ? 'border-brand-500/60 bg-brand-500/8' : 'border-ink-600 bg-ink-850 hover:border-ink-500')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium text-ink-50">via {r.summary || `route ${i + 1}`}</p>
                          <p className="mt-0.5 text-[12.5px] text-ink-300 tabular">{duration(r.durationS)} · {km(r.distanceM)}</p>
                        </div>
                        <RiskPill score={r.risk.score} category={r.risk.category} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        {r.isRecommended && <Badge tone="green">Lowest risk</Badge>}
                        {r.isFastest && <Badge tone="blue">Fastest</Badge>}
                        <span className="text-ink-300">{r.counts.total} hazard{r.counts.total === 1 ? '' : 's'}{r.counts.total ? ` (${r.counts.verified} verified, ${r.counts.unverified} unverified)` : ''}</span>
                      </div>
                    </button>
                  ))}
                </div>
                {!plan.alternativesAvailable && (
                  <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-ink-400"><Info className="mt-px size-3.5 shrink-0" /> The routing service returned no alternative routes for this trip, so only one route is shown.</p>
                )}
              </div>

              {/* Tabs */}
              <div className="flex rounded-lg border border-ink-600 bg-ink-850 p-0.5 text-[13px]">
                {(['risk', 'hazards', 'directions'] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)} className={cx('flex-1 rounded-md py-1.5 font-medium capitalize', tab === t ? 'bg-ink-700 text-ink-50' : 'text-ink-300 hover:text-ink-100')}>
                    {t === 'hazards' ? `Hazards (${route.counts.total})` : t === 'risk' ? 'Risk' : 'Directions'}
                  </button>
                ))}
              </div>

              {tab === 'risk' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 rounded-xl border border-ink-600 bg-ink-850 p-4">
                    <RiskGauge score={route.risk.score} category={route.risk.category} size={96} />
                    <div className="min-w-0 text-[13px] text-ink-300">
                      <p className="font-medium text-ink-50">{RISK[route.risk.category].label} risk route</p>
                      <p className="mt-1">{route.counts.onRoute} hazard{route.counts.onRoute === 1 ? '' : 's'} on the road, {route.counts.total - route.counts.onRoute} nearby.</p>
                      {plan.weather ? <p className="mt-1">{plan.weather.condition}, {plan.weather.rainPast24h} mm rain in 24 h.</p> : <p className="mt-1 text-risk-moderate">Weather unavailable — not included.</p>}
                    </div>
                  </div>
                  <div>
                    <p className="mb-3 text-xs font-semibold tracking-wide text-ink-300 uppercase">Why this score</p>
                    <RiskFactors risk={route.risk} />
                  </div>
                  {route.affectedSegments.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-semibold tracking-wide text-ink-300 uppercase">Affected road segments</p>
                      <ul className="divide-y divide-ink-700 rounded-xl border border-ink-600">
                        {route.affectedSegments.map((s) => (
                          <li key={s.road} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
                            <span className="min-w-0"><span className="block truncate text-ink-100">{s.road}</span><span className="text-[11.5px] text-ink-400">{s.fromM === s.toM ? `at ${km(s.fromM)}` : `${km(s.fromM)} – ${km(s.toM)}`} · {s.hazards} hazard{s.hazards === 1 ? '' : 's'}</span></span>
                            <SeverityBadge severity={s.worst} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="rounded-xl border border-risk-moderate/25 bg-risk-moderate/6 p-3 text-[12.5px] leading-relaxed text-amber-100/90">
                    <p className="flex items-center gap-1.5 font-medium"><ShieldAlert className="size-4" /> Read this before you go</p>
                    <p className="mt-1 text-amber-100/75">{plan.disclaimer} Unverified reports have not been checked by an administrator.</p>
                  </div>
                  <MethodNote risk={route.risk} />
                </div>
              )}

              {tab === 'hazards' && (
                route.hazards.length === 0 ? (
                  <EmptyState icon={<ShieldAlert className="size-5" />} title="No hazards reported along this route" body="No one has reported a problem within 300 m of this route. That is not a guarantee that the road is clear." />
                ) : (
                  <div className="-mx-2">{route.hazards.map((h) => <HazardRow key={h.id} h={h} onOpen={setOpenId} />)}</div>
                )
              )}

              {tab === 'directions' && (
                <ol className="space-y-0.5">
                  {route.steps.map((s, i) => (
                    <li key={i} className="flex gap-3 rounded-lg px-1.5 py-2 text-[13px]">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-ink-750 text-ink-300">
                        {s.type === 'arrive' ? <Flag className="size-3.5 text-risk-critical" /> : s.type === 'depart' ? <Navigation className="size-3.5 text-risk-low" /> : <CornerUpRight className="size-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-ink-100">{s.instruction}</span>
                        {s.distanceM > 0 && <span className="text-[11.5px] text-ink-400 tabular">{km(s.distanceM)} · {duration(Math.max(60, s.durationS))}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-[11px] text-ink-400">Routing by {plan.provider}. Times are estimates without live traffic.</p>
            </div>
          )}
        </div>
      </aside>

      {/* Map */}
      <div className="relative flex-1">
        <BaseMap center={[place.lat, place.lng]} zoom={12} className="h-full">
          <InvalidateOnResize />
          <FitBounds points={fitPoints} deps={`${route?.index}-${plan?.origin.lat}-${plan?.destination.lat}-${origin?.lat}-${dest?.lat}`} padding={60} />
          {plan?.routes.map((r, i) => i !== selected && (
            <Polyline key={`alt-${r.index}`} positions={r.geometry.map(([lng, lat]) => [lat, lng])} eventHandlers={{ click: () => setSelected(i) }}
              pathOptions={{ color: '#4a5a78', weight: 6, opacity: 0.8 }}>
              <Tooltip sticky className="rk-tip">{duration(r.durationS)} · risk {r.risk.score} — click to select</Tooltip>
            </Polyline>
          ))}
          {route && (
            <>
              <DrawnLine key={`casing-${route.geometry.length}-${route.geometry[0]?.join()}-${selected}`} positions={route.geometry.map(([lng, lat]) => [lat, lng])} pathOptions={{ color: '#05080f', weight: 10, opacity: 0.6 }} />
              <DrawnLine key={`line-${route.geometry.length}-${route.geometry[0]?.join()}-${selected}`} positions={route.geometry.map(([lng, lat]) => [lat, lng])} pathOptions={{ color: RISK[route.risk.category].color === '#22c55e' ? '#38bdf8' : RISK[route.risk.category].color, weight: 6 }} />
              {route.hazards.map((h) => (
                <Marker key={h.id} position={[h.latitude, h.longitude]} icon={hazardIcon(h.category, h.severity, h.status)}>
                  <Popup><IncidentPopup incident={h} onOpen={setOpenId} /></Popup>
                </Marker>
              ))}
            </>
          )}
          {origin && <Marker position={[origin.lat, origin.lng]} icon={pointIcon('origin')}><Tooltip className="rk-tip">{origin.name}</Tooltip></Marker>}
          {dest && <Marker position={[dest.lat, dest.lng]} icon={pointIcon('destination')}><Tooltip className="rk-tip">{dest.name}</Tooltip></Marker>}
        </BaseMap>
        {!panel && (
          <Button variant="secondary" size="sm" className="absolute top-3 left-3 z-[500] shadow-lg" icon={<PanelLeftOpen className="size-4" />} onClick={() => setPanel(true)}>Route panel</Button>
        )}
        {route && (
          <div className="absolute inset-x-3 bottom-8 z-[500] mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-ink-600 bg-ink-850/95 px-4 py-3 shadow-2xl backdrop-blur sm:hidden">
            <div className="text-[13px]"><p className="font-medium text-ink-50 tabular">{duration(route.durationS)} · {km(route.distanceM)}</p><p className="text-ink-300">{route.counts.total} hazards on route</p></div>
            <button onClick={() => setPanel(true)} className="flex items-center gap-1"><RiskPill score={route.risk.score} category={route.risk.category} /><ChevronDown className="size-4 rotate-180 text-ink-300" /></button>
          </div>
        )}
        {route && (
          <div className="absolute top-3 right-3 z-[500] hidden items-center gap-3 rounded-xl border border-ink-600 bg-ink-850/95 px-3.5 py-2 text-[12.5px] shadow-lg backdrop-blur sm:flex">
            <span className="flex items-center gap-1.5 text-ink-100 tabular"><Clock className="size-3.5 text-ink-400" />{duration(route.durationS)}</span>
            <span className="text-ink-100 tabular">{km(route.distanceM)}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: SEVERITIES[route.risk.category].color }} /><span className="text-ink-100">Risk {route.risk.score}</span></span>
          </div>
        )}
      </div>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
