import { useState } from 'react';
import { Circle, CircleMarker, Marker, Tooltip } from 'react-leaflet';
import { Activity, BookOpen, Crosshair, Flame, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import type { Category, Incident, RiskCategory, RiskFactor, RiskResult } from '../lib/types';
import { CATEGORIES, RISK } from '../lib/constants';
import { ago } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { useLocationCtx } from '../context/LocationContext';
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, RiskPill, Segmented, Skeleton } from '../components/ui';
import { BaseMap, FitBounds, InvalidateOnResize } from '../components/map/BaseMap';
import { hazardIcon, pointIcon } from '../components/map/icons';
import { PlaceBar } from '../components/PlaceBar';
import { MethodNote, RiskFactors, RiskGauge } from '../components/RiskCard';

interface Hotspot { key: string; label: string; lat: number; lng: number; activeCount: number; historicalCount: number; categories: Category[]; score: number; category: RiskCategory; factors: RiskFactor[]; updatedAt: string }
interface Method { bands: { category: RiskCategory; min: number; max: number }[]; factors: { key: string; max: number; rule: string }[]; method: { label: string } }

export default function RiskAnalytics() {
  const { place, setPlace } = useLocationCtx();
  const [radius, setRadius] = useState<'1000' | '2000' | '5000'>('2000');
  const area = useAsync(() => api<{ risk: RiskResult & { incidents: Incident[]; location: { lat: number; lng: number; radiusM: number } } }>(`/risk/area?lat=${place.lat}&lng=${place.lng}&radius=${radius}`), [place.lat, place.lng, radius]);
  const hot = useAsync(() => api<{ hotspots: Hotspot[]; weatherIncluded: boolean }>(`/risk/hotspots?lat=${place.lat}&lng=${place.lng}&radius=40000`), [place.lat, place.lng]);
  const method = useAsync(() => api<Method>('/risk/method'), []);
  const r = area.data?.risk;

  return (
    <>
      <PageHeader title="Risk analytics" description="Explainable risk scores for your area and the hotspots around it." />
      <div className="space-y-5">
        <PlaceBar />
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <Card>
            <CardHeader title="Area risk assessment" subtitle={r ? `Updated ${ago(r.updatedAt)}` : 'Calculating…'}
              action={<Segmented size="sm" value={radius} onChange={setRadius} options={[{ value: '1000', label: '1 km' }, { value: '2000', label: '2 km' }, { value: '5000', label: '5 km' }]} />} />
            <div className="p-5">
              {area.error ? <ErrorState message={area.error} onRetry={area.reload} /> : !r ? <Skeleton className="h-80" /> : (
                <div className="space-y-5">
                  <div className="flex items-center gap-5">
                    <RiskGauge score={r.score} category={r.category} size={128} />
                    <div className="min-w-0 space-y-1.5 text-[13px]">
                      <p className="flex items-start gap-1.5 text-ink-100"><MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-400" />{place.name} · {Number(radius) / 1000} km radius</p>
                      <p className="text-ink-300">{r.incidents.length} active hazard{r.incidents.length === 1 ? '' : 's'} — {r.verifiedCount} verified, {r.unverifiedCount} unverified</p>
                      <p className="text-ink-300">Score bands: 0–24 low · 25–49 moderate · 50–74 high · 75–100 critical</p>
                    </div>
                  </div>
                  <div>
                    <p className="mb-3 text-xs font-semibold tracking-wide text-ink-300 uppercase">Contributing factors</p>
                    <RiskFactors risk={r} />
                  </div>
                  <MethodNote risk={r} />
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Assessed area" subtitle="Active hazards inside the selected radius" />
            <BaseMap center={[place.lat, place.lng]} zoom={13} className="h-[460px]">
              <InvalidateOnResize />
              <FitBounds points={[[place.lat, place.lng]]} deps={`${place.lat},${place.lng}`} />
              <Marker position={[place.lat, place.lng]} icon={pointIcon('me')} />
              <Circle center={[place.lat, place.lng]} radius={Number(radius)} pathOptions={{ color: r ? RISK[r.category].color : '#38bdf8', weight: 1.5, fillOpacity: 0.06 }} />
              {r?.incidents.map((i) => (
                <Marker key={i.id} position={[i.latitude, i.longitude]} icon={hazardIcon(i.category, i.severity, i.status)}>
                  <Tooltip className="rk-tip">{i.title}</Tooltip>
                </Marker>
              ))}
            </BaseMap>
          </Card>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Risk hotspots" icon={<Flame className="size-4" />} subtitle={hot.data ? `${hot.data.hotspots.length} areas (~1 km cells) with active hazards within 40 km${hot.data.weatherIncluded ? '' : ' · rainfall unavailable'}` : 'Loading…'} />
            {hot.error ? <div className="p-5"><ErrorState message={hot.error} onRetry={hot.reload} /></div> : (
              <>
                <BaseMap center={[place.lat, place.lng]} zoom={11} className="h-72 border-b border-ink-700">
                  <InvalidateOnResize />
                  {hot.data && hot.data.hotspots.length > 0 && <FitBounds points={hot.data.hotspots.map((h) => [h.lat, h.lng] as [number, number])} deps={hot.data.hotspots.length} />}
                  {hot.data?.hotspots.map((h) => (
                    <CircleMarker key={h.key} center={[h.lat, h.lng]} radius={8 + h.score / 6} pathOptions={{ color: RISK[h.category].color, fillColor: RISK[h.category].color, fillOpacity: 0.35, weight: 1.5 }}
                      eventHandlers={{ click: () => setPlace({ name: h.label, detail: 'Hotspot', lat: h.lat, lng: h.lng }) }}>
                      <Tooltip className="rk-tip">{h.label} · risk {h.score}</Tooltip>
                    </CircleMarker>
                  ))}
                </BaseMap>
                {hot.loading ? <div className="p-5"><Skeleton className="h-40" /></div> : hot.data?.hotspots.length === 0 ? (
                  <EmptyState icon={<Activity className="size-5" />} title="No active hotspots" body="There are no active hazard reports in this region right now." />
                ) : (
                  <div className="max-h-96 overflow-y-auto">
                    <table className="w-full text-[13px]">
                      <thead className="sticky top-0 bg-ink-850"><tr className="border-b border-ink-700 text-left text-xs text-ink-400"><th className="px-5 py-2.5 font-medium">Location</th><th className="px-3 font-medium">Active</th><th className="hidden px-3 font-medium sm:table-cell">12-mo history</th><th className="px-3 font-medium">Risk</th><th className="px-5" /></tr></thead>
                      <tbody>
                        {hot.data?.hotspots.map((h) => (
                          <tr key={h.key} className="border-b border-ink-700/60 last:border-0 hover:bg-ink-800/40">
                            <td className="px-5 py-3">
                              <p className="max-w-[16rem] truncate text-ink-100">{h.label}</p>
                              <p className="mt-0.5 flex gap-1">{h.categories.map((c) => { const I = CATEGORIES[c].icon; return <I key={c} className="size-3.5" style={{ color: CATEGORIES[c].color }} aria-label={CATEGORIES[c].label} />; })}</p>
                            </td>
                            <td className="px-3 text-ink-100 tabular">{h.activeCount}</td>
                            <td className="hidden px-3 text-ink-300 tabular sm:table-cell">{h.historicalCount}</td>
                            <td className="px-3"><RiskPill score={h.score} category={h.category} /></td>
                            <td className="px-5 text-right">
                              <button onClick={() => setPlace({ name: h.label, detail: 'Hotspot', lat: h.lat, lng: h.lng })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-brand-400 hover:bg-ink-700"><Crosshair className="size-3.5" /> Analyse</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="How scores are calculated" icon={<BookOpen className="size-4" />} subtitle={method.data?.method.label} />
            <div className="space-y-4 p-5 text-[13px]">
              <p className="leading-relaxed text-ink-300">Rakshak uses a transparent, rule-based points system. It is <span className="text-ink-100">not</span> machine learning: every point can be traced to a specific report, rainfall reading or past incident. The engine is built so a trained model can be added and compared later.</p>
              <ul className="space-y-3">
                {method.data?.factors.map((f) => (
                  <li key={f.key} className="rounded-lg border border-ink-600/70 bg-ink-800/40 p-3">
                    <p className="flex justify-between font-medium text-ink-100"><span className="capitalize">{f.key === 'hazards' ? 'Active hazards' : f.key}</span><span className="font-mono text-xs text-ink-300">max {f.max}</span></p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-300">{f.rule}</p>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-4 overflow-hidden rounded-lg text-center text-[11px] font-medium">
                {method.data?.bands.map((b) => <div key={b.category} className="py-2" style={{ color: RISK[b.category].color, background: `${RISK[b.category].color}16` }}>{RISK[b.category].label}<br />{b.min}–{b.max}</div>)}
              </div>
              <p className="text-xs text-ink-400">A low score only means few problems have been reported. It is never a guarantee that a road is safe.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
