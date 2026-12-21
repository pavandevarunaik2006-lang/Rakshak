import { Link } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CloudOff, CloudRain, Droplets, Gauge, Info, RefreshCw, Thermometer, Umbrella, Wind } from 'lucide-react';
import { api } from '../lib/api';
import type { RiskResult, Weather } from '../lib/types';
import { RISK } from '../lib/constants';
import { ago } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { useLocationCtx } from '../context/LocationContext';
import { Button, Card, CardHeader, EmptyState, PageHeader, RiskPill, Skeleton } from '../components/ui';
import { PlaceBar } from '../components/PlaceBar';
import { WeatherIcon } from '../components/WeatherIcon';

const tooltipStyle = { background: '#0d1422', border: '1px solid #1e2a41', borderRadius: 10, fontSize: 12, color: '#d5dce8' };

function Metric({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-ink-600/70 bg-ink-800/50 p-4">
      <p className="flex items-center gap-1.5 text-xs text-ink-300">{icon}{label}</p>
      <p className="mt-2 text-xl font-semibold text-ink-50 tabular">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-400">{sub}</p>}
    </div>
  );
}

export default function WeatherPage() {
  const { place } = useLocationCtx();
  const { data, error, loading, reload } = useAsync(() => api<{ weather: Weather }>(`/weather?lat=${place.lat}&lng=${place.lng}`), [place.lat, place.lng]);
  const risk = useAsync(() => api<{ risk: RiskResult }>(`/risk/area?lat=${place.lat}&lng=${place.lng}&radius=3000`), [place.lat, place.lng]);
  const w = data?.weather;
  const rainFactor = risk.data?.risk.factors.find((f) => f.key === 'rainfall');

  return (
    <>
      <PageHeader title="Weather intelligence" description="Live conditions and rainfall forecast from Open-Meteo, connected to road-risk scoring."
        actions={<Button variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => { reload(); risk.reload(); }} loading={loading}>Refresh</Button>} />
      <div className="space-y-5">
        <PlaceBar />
        {error ? (
          <Card>
            <EmptyState icon={<CloudOff className="size-5" />} title="Live weather is unavailable"
              body={<>{error} Rakshak never shows estimated or made-up weather — risk scores are calculated without rainfall until the service is reachable again.</>}
              action={<Button variant="secondary" onClick={reload}>Try again</Button>} />
          </Card>
        ) : loading || !w ? (
          <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-64 lg:col-span-2" /><Skeleton className="h-64" /></div>
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-3">
              <Card className="p-6 lg:col-span-2">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-5">
                    <WeatherIcon code={w.current.weatherCode} isDay={w.current.isDay} className="size-16 text-brand-300" strokeWidth={1.3} />
                    <div>
                      <p className="text-5xl font-semibold tracking-tight text-ink-50 tabular">{Math.round(w.current.temperature)}°</p>
                      <p className="mt-1 text-sm text-ink-200">{w.current.condition}</p>
                      <p className="text-xs text-ink-400">Feels like {Math.round(w.current.apparentTemperature)}° · observed {ago(w.observedAt)}</p>
                    </div>
                  </div>
                  <div className="text-right text-xs text-ink-400">
                    <p>{w.location.timezone}</p>
                    <p className="tabular">{w.location.lat.toFixed(3)}, {w.location.lng.toFixed(3)}</p>
                    <p>Fetched {ago(w.fetchedAt)}</p>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Metric icon={<CloudRain className="size-3.5" />} label="Rain, past 24 h" value={`${w.rainPast24h} mm`} sub={w.rainPast24hCategory} />
                  <Metric icon={<Umbrella className="size-3.5" />} label="Rain, next 24 h" value={`${w.rainNext24h} mm`} sub={w.rainNext24hCategory} />
                  <Metric icon={<Droplets className="size-3.5" />} label="Humidity" value={`${w.current.humidity}%`} sub={`Now: ${w.current.precipitation} mm/h`} />
                  <Metric icon={<Wind className="size-3.5" />} label="Wind" value={`${Math.round(w.current.windSpeed)} km/h`} sub={`Gusts ${Math.round(w.current.windGusts)} km/h`} />
                </div>
              </Card>

              <Card>
                <CardHeader title="Weather warnings" icon={<AlertTriangle className="size-4" />} />
                <div className="space-y-3 p-5">
                  {w.advisories.length === 0 ? (
                    <p className="text-[13px] text-ink-300">No rainfall, wind or heat thresholds are crossed in the current forecast.</p>
                  ) : w.advisories.map((a) => (
                    <div key={a.title} className="rounded-xl border p-3" style={{ borderColor: `${RISK[a.level].color}55`, background: `${RISK[a.level].color}0f` }}>
                      <p className="text-[13px] font-medium" style={{ color: RISK[a.level].color }}>{a.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-200">{a.detail}</p>
                    </div>
                  ))}
                  <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-400"><Info className="mt-px size-3.5 shrink-0" />{w.advisoryNote} For official alerts, follow IMD and your state disaster management authority.</p>
                </div>
              </Card>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader title="Precipitation forecast — next 24 hours" subtitle="Bars: rainfall (mm). Line: chance of precipitation (%)." />
                <div className="h-72 p-3 pr-5">
                  <ResponsiveContainer>
                    <ComposedChart data={w.hourly} margin={{ top: 8, left: -14, right: 0, bottom: 0 }}>
                      <CartesianGrid stroke="#1e2a41" vertical={false} />
                      <XAxis dataKey="time" tickFormatter={(t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric' })} tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} interval={2} />
                      <YAxis yAxisId="mm" tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals />
                      <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={(t) => new Date(Number(t)).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} />
                      <Bar yAxisId="mm" dataKey="precipitation" name="Rain (mm)" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                      <Line yAxisId="pct" type="monotone" dataKey="probability" name="Chance (%)" stroke="#a78bfa" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card>
                <CardHeader title="Effect on road risk" icon={<Gauge className="size-4" />} subtitle="Within 3 km of this area" />
                <div className="space-y-3 p-5 text-[13px]">
                  {risk.loading ? <Skeleton className="h-28" /> : risk.data && (
                    <>
                      <div className="flex items-center justify-between"><span className="text-ink-300">Area risk score</span><RiskPill score={risk.data.risk.score} category={risk.data.risk.category} /></div>
                      <div className="flex items-center justify-between"><span className="text-ink-300">Rainfall contribution</span><span className="font-mono text-ink-50">{rainFactor?.points ?? 0} / {rainFactor?.max ?? 20}</span></div>
                      <p className="text-xs leading-relaxed text-ink-300">{rainFactor?.detail}</p>
                      <Link to="/risk" className="inline-block text-xs text-brand-400 hover:text-brand-300">See the full breakdown →</Link>
                    </>
                  )}
                </div>
              </Card>
            </div>

            <Card>
              <CardHeader title="7-day forecast" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-[13px]">
                  <thead><tr className="border-b border-ink-700 text-left text-xs text-ink-400"><th className="px-5 py-2.5 font-medium">Day</th><th className="px-3 font-medium">Conditions</th><th className="px-3 font-medium">Temp</th><th className="px-3 font-medium">Rain</th><th className="px-3 font-medium">Chance</th><th className="px-5 font-medium">Wind</th></tr></thead>
                  <tbody>
                    {w.daily.map((d) => (
                      <tr key={d.date} className="border-b border-ink-700/60 last:border-0">
                        <td className="px-5 py-3 text-ink-100">{new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                        <td className="px-3"><span className="flex items-center gap-2 text-ink-200"><WeatherIcon code={d.weatherCode} className="size-4 text-brand-300" />{d.condition}</span></td>
                        <td className="px-3 text-ink-100 tabular"><Thermometer className="mr-1 inline size-3.5 text-ink-400" />{Math.round(d.tempMin)}° / {Math.round(d.tempMax)}°</td>
                        <td className="px-3 tabular"><span className={d.precipitation >= 64.5 ? 'text-risk-high' : d.precipitation >= 15.6 ? 'text-risk-moderate' : 'text-ink-200'}>{d.precipitation.toFixed(1)} mm</span></td>
                        <td className="px-3">
                          <div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-sky-400" style={{ width: `${d.probability ?? 0}%` }} /></div><span className="text-xs text-ink-300 tabular">{d.probability ?? 0}%</span></div>
                        </td>
                        <td className="px-5 text-ink-200 tabular">{Math.round(d.windMax)} km/h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-ink-700 px-5 py-3 text-[11.5px] text-ink-400">Weather data by Open-Meteo.com (CC BY 4.0). Rainfall categories follow IMD 24-hour thresholds.</p>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
