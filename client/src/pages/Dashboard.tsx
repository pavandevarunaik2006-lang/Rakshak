import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Circle, Marker, Popup } from 'react-leaflet';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, AlertOctagon, ArrowUpRight, CheckCircle2, CloudRain, Droplets, FileText, Maximize2, Siren, Wind } from 'lucide-react';
import { api } from '../lib/api';
import type { Incident, RiskResult, Severity, Status, Category, Weather } from '../lib/types';
import { CATEGORIES, SEVERITIES, STATUSES } from '../lib/constants';
import { ago, km } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { useLocationCtx } from '../context/LocationContext';
import { useAuth } from '../context/AuthContext';
import { Card, CardHeader, DemoBadge, EmptyState, ErrorState, PageHeader, SeverityBadge, Skeleton, StatusBadge, Button } from '../components/ui';
import { BaseMap, FlyTo, InvalidateOnResize } from '../components/map/BaseMap';
import { hazardIcon, pointIcon } from '../components/map/icons';
import { IncidentPopup } from '../components/map/IncidentPopup';
import { IncidentDetailModal } from '../components/IncidentDetail';
import { RiskFactors, RiskGauge, MethodNote } from '../components/RiskCard';
import { WeatherIcon } from '../components/WeatherIcon';
import { PlaceBar } from '../components/PlaceBar';
import { useCountUp } from '../hooks/useCountUp';

interface DashStats {
  totals: { total: number; active: number; verifiedActive: number; pending: number; critical: number; resolved: number; demo: number };
  byCategory: { category: Category; count: number }[];
  bySeverity: { severity: Severity; count: number }[];
  byStatus: { status: Status; count: number }[];
  trend: { day: string; reported: number; resolved: number }[];
  recent: Incident[];
  activity: { id: number; oldStatus: Status | null; newStatus: Status; note: string | null; createdAt: string; incidentId: number; title: string; category: Category; severity: Severity; isDemo: boolean; actor: string | null; actorRole: string | null }[];
}

const tooltipStyle = { background: '#0d1422', border: '1px solid #1e2a41', borderRadius: 10, fontSize: 12, color: '#d5dce8' };

function Counted({ value }: { value: number }) {
  return <>{useCountUp(value, { duration: 800 }).toLocaleString('en-IN')}</>;
}

function StatCard({ label, value, icon, tone, sub, loading }: { label: string; value?: number; icon: React.ReactNode; tone: string; sub?: string; loading?: boolean }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-ink-300">{label}</p>
        <span className={`flex size-8 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
      </div>
      {loading ? <Skeleton className="mt-3 h-8 w-16" /> : <p className="mt-2 text-[28px] leading-tight font-semibold tracking-tight text-ink-50 tabular"><Counted value={value ?? 0} /></p>}
      {sub && <p className="mt-1 text-xs text-ink-400">{sub}</p>}
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { place } = useLocationCtx();
  const [openId, setOpenId] = useState<number | null>(null);

  const stats = useAsync(() => api<DashStats>('/stats/dashboard'), []);
  const nearby = useAsync(() => api<{ incidents: Incident[] }>(`/incidents/nearby?lat=${place.lat}&lng=${place.lng}&radius=10000`), [place.lat, place.lng]);
  const weather = useAsync(() => api<{ weather: Weather }>(`/weather?lat=${place.lat}&lng=${place.lng}`), [place.lat, place.lng]);
  const risk = useAsync(() => api<{ risk: RiskResult & { incidents: Incident[] } }>(`/risk/area?lat=${place.lat}&lng=${place.lng}&radius=3000`), [place.lat, place.lng]);

  const s = stats.data;
  const w = weather.data?.weather;
  const nearbyCritical = nearby.data?.incidents.filter((i) => i.severity === 'critical') ?? [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <PageHeader title={`${greeting}, ${user?.name.split(' ')[0]}`} description="Here's what's happening on the roads around you."
        actions={<><Link to="/route"><Button variant="secondary">Plan a route</Button></Link><Link to="/report"><Button icon={<Siren className="size-4" />}>Report hazard</Button></Link></>} />

      <div className="space-y-5">
        <PlaceBar hint="Map, weather and risk follow this area" />

        {nearbyCritical.length > 0 && (
          <button onClick={() => setOpenId(nearbyCritical[0]!.id)} className="flex w-full items-center gap-3 rounded-xl border border-risk-critical/30 bg-risk-critical/8 px-4 py-3 text-left hover:bg-risk-critical/12">
            <AlertOctagon className="size-5 shrink-0 text-risk-critical" />
            <span className="min-w-0 flex-1 text-sm text-ink-100">
              <span className="font-semibold">{nearbyCritical.length} critical hazard{nearbyCritical.length > 1 ? 's' : ''} within 10 km.</span>{' '}
              <span className="text-ink-200">Nearest: {nearbyCritical[0]!.title} ({km(nearbyCritical[0]!.distanceM ?? 0)} away)</span>
            </span>
            <ArrowUpRight className="size-4 text-ink-300" />
          </button>
        )}

        {stats.error ? <ErrorState message={stats.error} onRetry={stats.reload} /> : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard loading={stats.loading} label="Total reported" value={s?.totals.total} icon={<FileText className="size-4" />} tone="bg-ink-700 text-ink-200" sub={s && s.totals.demo ? `${s.totals.demo} labelled demo` : 'Excluding rejected'} />
            <StatCard loading={stats.loading} label="Active hazards" value={s?.totals.active} icon={<Activity className="size-4" />} tone="bg-risk-high/12 text-risk-high" sub={s ? `${s.totals.verifiedActive} verified · ${s.totals.pending} pending` : undefined} />
            <StatCard loading={stats.loading} label="Critical-risk locations" value={s?.totals.critical} icon={<AlertOctagon className="size-4" />} tone="bg-risk-critical/12 text-risk-critical" sub="Active critical reports" />
            <StatCard loading={stats.loading} label="Resolved" value={s?.totals.resolved} icon={<CheckCircle2 className="size-4" />} tone="bg-risk-low/12 text-risk-low" sub="Cleared by authorities" />
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
          {/* Map */}
          <Card className="overflow-hidden">
            <CardHeader title="Hazards near you" subtitle={nearby.data ? `${nearby.data.incidents.length} active within 10 km of ${place.name}` : 'Loading…'}
              action={<Link to="/map"><Button size="sm" variant="ghost" icon={<Maximize2 className="size-3.5" />}>Full map</Button></Link>} />
            <BaseMap center={[place.lat, place.lng]} zoom={12} className="h-[380px] sm:h-[440px]">
              <InvalidateOnResize />
              <FlyTo center={[place.lat, place.lng]} zoom={12} />
              <Marker position={[place.lat, place.lng]} icon={pointIcon('me')} />
              <Circle center={[place.lat, place.lng]} radius={3000} pathOptions={{ color: '#38bdf8', weight: 1, fillOpacity: 0.04, dashArray: '4 4' }} />
              {nearby.data?.incidents.map((i) => (
                <Marker key={i.id} position={[i.latitude, i.longitude]} icon={hazardIcon(i.category, i.severity, i.status)}>
                  <Popup><IncidentPopup incident={i} onOpen={setOpenId} /></Popup>
                </Marker>
              ))}
            </BaseMap>
          </Card>

          <div className="space-y-5">
            {/* Weather */}
            <Card>
              <CardHeader title="Current weather" subtitle={w ? `Open-Meteo · updated ${ago(w.fetchedAt)}` : place.name} action={<Link to="/weather" className="text-xs text-brand-400 hover:text-brand-300">Details</Link>} />
              <div className="p-5">
                {weather.loading ? <Skeleton className="h-24" /> : weather.error ? (
                  <p className="text-[13px] text-ink-300">Live weather is unavailable right now: {weather.error}</p>
                ) : w && (
                  <>
                    <div className="flex items-center gap-4">
                      <WeatherIcon code={w.current.weatherCode} isDay={w.current.isDay} className="size-11 text-brand-300" strokeWidth={1.5} />
                      <div>
                        <p className="text-3xl font-semibold tracking-tight text-ink-50 tabular">{Math.round(w.current.temperature)}°C</p>
                        <p className="text-[13px] text-ink-300">{w.current.condition} · feels {Math.round(w.current.apparentTemperature)}°</p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-ink-800 px-2 py-2.5"><CloudRain className="mx-auto size-4 text-sky-300" /><p className="mt-1 text-sm font-medium text-ink-50 tabular">{w.rainPast24h} mm</p><p className="text-[11px] text-ink-400">Rain 24 h</p></div>
                      <div className="rounded-lg bg-ink-800 px-2 py-2.5"><Droplets className="mx-auto size-4 text-cyan-300" /><p className="mt-1 text-sm font-medium text-ink-50 tabular">{w.current.humidity}%</p><p className="text-[11px] text-ink-400">Humidity</p></div>
                      <div className="rounded-lg bg-ink-800 px-2 py-2.5"><Wind className="mx-auto size-4 text-ink-200" /><p className="mt-1 text-sm font-medium text-ink-50 tabular">{Math.round(w.current.windSpeed)}</p><p className="text-[11px] text-ink-400">Wind km/h</p></div>
                    </div>
                    {w.advisories[0] && <p className="mt-3 rounded-lg border border-risk-high/25 bg-risk-high/8 px-3 py-2 text-xs text-orange-200">{w.advisories[0].title}: {w.advisories[0].detail}</p>}
                  </>
                )}
              </div>
            </Card>

            {/* Local risk */}
            <Card>
              <CardHeader title="Local risk overview" subtitle={`Within 3 km of ${place.name}`} action={<Link to="/risk" className="text-xs text-brand-400 hover:text-brand-300">Analytics</Link>} />
              <div className="p-5">
                {risk.loading ? <Skeleton className="h-40" /> : risk.error ? <ErrorState message={risk.error} onRetry={risk.reload} /> : risk.data && (
                  <>
                    <div className="flex items-center gap-5">
                      <RiskGauge score={risk.data.risk.score} category={risk.data.risk.category} size={104} />
                      <div className="min-w-0 flex-1 text-[13px] text-ink-300">
                        <p><span className="font-medium text-ink-50">{risk.data.risk.incidents.length}</span> active hazards</p>
                        <p className="mt-0.5">{risk.data.risk.verifiedCount} verified, {risk.data.risk.unverifiedCount} unverified</p>
                      </div>
                    </div>
                    <div className="mt-4"><RiskFactors risk={risk.data.risk} compact /></div>
                    <div className="mt-4"><MethodNote risk={risk.data.risk} /></div>
                  </>
                )}
              </div>
            </Card>
          </div>
        </div>

        {/* Charts */}
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Reports over the last 30 days" subtitle="New reports per day, and how many of them are now resolved" />
            <div className="h-64 p-3 pr-5">
              {stats.loading ? <Skeleton className="h-full" /> : (
                <ResponsiveContainer>
                  <AreaChart data={s?.trend} margin={{ top: 8, left: -18, right: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0} /></linearGradient>
                      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity={0.25} /><stop offset="100%" stopColor="#22c55e" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1e2a41" vertical={false} />
                    <XAxis dataKey="day" tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} interval={6} />
                    <YAxis allowDecimals={false} tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={(d) => new Date(String(d)).toDateString()} />
                    <Area type="monotone" dataKey="reported" name="Reported" stroke="#38bdf8" strokeWidth={2} fill="url(#g1)" />
                    <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#22c55e" strokeWidth={2} fill="url(#g2)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Active hazards by severity" />
            <div className="flex h-64 items-center gap-4 p-5">
              {stats.loading ? <Skeleton className="h-full w-full" /> : !s?.bySeverity.length ? (
                <EmptyState className="w-full" icon={<CheckCircle2 className="size-5" />} title="No active hazards" />
              ) : (
                <>
                  <div className="h-full flex-1">
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={s.bySeverity} dataKey="count" nameKey="severity" innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none">
                          {s.bySeverity.map((x) => <Cell key={x.severity} fill={SEVERITIES[x.severity].color} />)}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [v, SEVERITIES[n as Severity]?.label ?? n]} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2 text-[13px]">
                    {(['critical', 'high', 'moderate', 'low'] as Severity[]).map((k) => (
                      <li key={k} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: SEVERITIES[k].color }} /><span className="text-ink-300">{SEVERITIES[k].label}</span><span className="ml-auto pl-3 font-medium text-ink-50 tabular">{s.bySeverity.find((x) => x.severity === k)?.count ?? 0}</span></li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Card>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card>
            <CardHeader title="Risk distribution by hazard type" subtitle="Active reports" />
            <div className="h-72 p-3 pr-5">
              {stats.loading ? <Skeleton className="h-full" /> : (
                <ResponsiveContainer>
                  <BarChart data={s?.byCategory.map((c) => ({ ...c, label: CATEGORIES[c.category].label }))} layout="vertical" margin={{ left: 10, right: 8 }}>
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis type="category" dataKey="label" width={118} tick={{ fill: '#a9b4c8', fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: '#162034' }} contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Active" radius={[0, 4, 4, 0]} barSize={14}>
                      {s?.byCategory.map((c) => <Cell key={c.category} fill={CATEGORIES[c.category].color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-1">
            <CardHeader title="Recent incident reports" action={<Link to="/map" className="text-xs text-brand-400 hover:text-brand-300">View all</Link>} />
            <ul className="divide-y divide-ink-700/70">
              {stats.loading && [0, 1, 2, 3].map((i) => <li key={i} className="p-4"><Skeleton className="h-10" /></li>)}
              {s?.recent.length === 0 && <EmptyState icon={<FileText className="size-5" />} title="No reports yet" body="Be the first to report a hazard in your area." />}
              {s?.recent.slice(0, 6).map((i) => {
                const C = CATEGORIES[i.category];
                const I = C.icon;
                return (
                  <li key={i.id}>
                    <button onClick={() => setOpenId(i.id)} className="flex w-full items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-ink-800/60">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${C.color}1f`, color: C.color }}><I className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] text-ink-50">{i.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5"><SeverityBadge severity={i.severity} /><StatusBadge status={i.status} />{i.isDemo && <DemoBadge />}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-400">{ago(i.createdAt)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Recent activity" subtitle="Reports and status changes" />
            <ol className="space-y-4 p-5">
              {stats.loading && [0, 1, 2, 3].map((i) => <li key={i}><Skeleton className="h-9" /></li>)}
              {s?.activity.length === 0 && <EmptyState icon={<Activity className="size-5" />} title="No activity yet" />}
              {s?.activity.slice(0, 8).map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: a.newStatus === 'resolved' ? '#22c55e' : a.newStatus === 'verified' ? '#38bdf8' : a.newStatus === 'rejected' ? '#7d8ba5' : a.newStatus === 'in_progress' ? '#a78bfa' : '#eab308' }} />
                  <div className="min-w-0 text-[13px]">
                    <button onClick={() => setOpenId(a.incidentId)} className="block max-w-full truncate text-left text-ink-100 hover:text-brand-300">{a.title}</button>
                    <p className="text-xs text-ink-300">
                      {a.oldStatus ? <>Moved to <span className="text-ink-100">{STATUSES[a.newStatus].label.toLowerCase()}</span></> : 'Reported'}
                      {a.actor ? ` by ${a.actorRole === 'admin' ? 'admin ' : ''}${a.actor}` : a.isDemo ? ' (demo)' : ''} · {ago(a.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => { stats.reload(); nearby.reload(); }} />
    </>
  );
}
