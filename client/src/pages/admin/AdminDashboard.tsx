import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Marker, Popup } from 'react-leaflet';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Clock, Inbox, ShieldCheck, Timer, Users } from 'lucide-react';
import { api } from '../../lib/api';
import type { Category, Incident } from '../../lib/types';
import { CATEGORIES } from '../../lib/constants';
import { ago } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { useLocationCtx } from '../../context/LocationContext';
import { Button, Card, CardHeader, DemoBadge, EmptyState, ErrorState, PageHeader, SeverityBadge, Skeleton } from '../../components/ui';
import { BaseMap, FitBounds, InvalidateOnResize } from '../../components/map/BaseMap';
import { hazardIcon } from '../../components/map/icons';
import { IncidentPopup } from '../../components/map/IncidentPopup';
import { IncidentDetailModal } from '../../components/IncidentDetail';
import { useCountUp } from '../../hooks/useCountUp';

function Counted({ value }: { value: number }) {
  return <>{useCountUp(value, { duration: 800 })}</>;
}

interface AdminStats {
  monthly: { month: string; reported: number; resolved: number; rejected: number }[];
  resolution: { avgHours: number | null; resolvedCount: number };
  verification: { avgHours: number | null };
  byCategory: { category: Category; open: number; resolved: number }[];
  queue: { pending: number; urgent: number };
  users: { total: number; admins: number; newLast30d: number };
  topReporters: { id: number; name: string; reports: number; confirmed: number }[];
}
const tooltipStyle = { background: '#0d1422', border: '1px solid #1e2a41', borderRadius: 10, fontSize: 12, color: '#d5dce8' };
const hrs = (h: number | null) => (h == null ? '—' : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} d`);

export default function AdminDashboard() {
  const { place } = useLocationCtx();
  const [openId, setOpenId] = useState<number | null>(null);
  const stats = useAsync(() => api<AdminStats>('/admin/stats'), []);
  const queue = useAsync(() => api<{ incidents: Incident[] }>('/incidents?status=pending&order=severity&limit=8'), []);
  const active = useAsync(() => api<{ incidents: Incident[] }>('/incidents?status=pending,verified,in_progress&limit=500'), []);
  const s = stats.data;
  const reload = () => { stats.reload(); queue.reload(); active.reload(); };

  return (
    <>
      <PageHeader title="Admin overview" description="Verification queue, resolution performance and platform activity."
        actions={<Link to="/admin/incidents"><Button icon={<ShieldCheck className="size-4" />}>Review incidents</Button></Link>} />
      {stats.error && <ErrorState message={stats.error} onRetry={reload} />}
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
          {[
            { k: 'Awaiting review', v: s?.queue.pending, icon: Inbox, tone: 'bg-amber-400/12 text-amber-300' },
            { k: 'Urgent (high/critical)', v: s?.queue.urgent, icon: AlertTriangle, tone: 'bg-risk-critical/12 text-risk-critical' },
            { k: 'Avg. time to verify', v: hrs(s?.verification.avgHours ?? null), icon: Clock, tone: 'bg-sky-400/12 text-sky-300', note: 'Real reports only' },
            { k: 'Avg. time to resolve', v: hrs(s?.resolution.avgHours ?? null), icon: Timer, tone: 'bg-risk-low/12 text-risk-low', note: s ? `${s.resolution.resolvedCount} resolved` : undefined },
            { k: 'Users', v: s?.users.total, icon: Users, tone: 'bg-violet-400/12 text-violet-300', note: s ? `${s.users.newLast30d} new in 30 days · ${s.users.admins} admins` : undefined },
          ].map(({ k, v, icon: I, tone, note }) => (
            <Card key={k} className="p-4">
              <div className="flex items-center justify-between"><p className="text-[12.5px] text-ink-300">{k}</p><span className={`flex size-7 items-center justify-center rounded-lg ${tone}`}><I className="size-3.5" /></span></div>
              {stats.loading ? <Skeleton className="mt-3 h-7 w-14" /> : <p className="mt-2 text-2xl font-semibold text-ink-50 tabular">{typeof v === "string" ? v : <Counted value={v ?? 0} />}</p>}
              {note && <p className="mt-0.5 text-[11px] text-ink-400">{note}</p>}
            </Card>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Active hazards" subtitle={active.data ? `${active.data.incidents.length} pending, verified or in progress` : 'Loading…'} action={<Link to="/map" className="text-xs text-brand-400">Open map</Link>} />
            <BaseMap center={[place.lat, place.lng]} zoom={11} className="h-[400px]">
              <InvalidateOnResize />
              {active.data && active.data.incidents.length > 0 && <FitBounds points={active.data.incidents.map((i) => [i.latitude, i.longitude] as [number, number])} deps={active.data.incidents.length} />}
              {active.data?.incidents.map((i) => (
                <Marker key={i.id} position={[i.latitude, i.longitude]} icon={hazardIcon(i.category, i.severity, i.status)}>
                  <Popup><IncidentPopup incident={i} onOpen={setOpenId} /></Popup>
                </Marker>
              ))}
            </BaseMap>
          </Card>
          <Card>
            <CardHeader title="Verification queue" subtitle="Most severe first" action={<Link to="/admin/incidents?status=pending" className="text-xs text-brand-400">See all</Link>} />
            {queue.loading ? <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> : queue.data?.incidents.length === 0 ? (
              <EmptyState icon={<ShieldCheck className="size-5" />} title="Queue is clear" body="Every report has been reviewed." />
            ) : (
              <ul className="divide-y divide-ink-700/70">
                {queue.data?.incidents.map((i) => {
                  const C = CATEGORIES[i.category];
                  const I = C.icon;
                  return (
                    <li key={i.id}>
                      <button onClick={() => setOpenId(i.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-ink-800/60">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${C.color}1f`, color: C.color }}><I className="size-4" /></span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] text-ink-50">{i.title}</span><span className="text-[11.5px] text-ink-400">{i.reporterName} · {ago(i.createdAt)}</span></span>
                        <span className="flex shrink-0 gap-1"><SeverityBadge severity={i.severity} />{i.isDemo && <DemoBadge />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title="Incidents per month" subtitle="By month of occurrence, last 12 months" />
            <div className="h-72 p-3 pr-5">
              {stats.loading ? <Skeleton className="h-full" /> : (
                <ResponsiveContainer>
                  <BarChart data={s?.monthly} margin={{ top: 8, left: -18, right: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#1e2a41" vertical={false} />
                    <XAxis dataKey="month" tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(m: string) => new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short' })} />
                    <YAxis allowDecimals={false} tick={{ fill: '#7d8ba5', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: '#162034' }} contentStyle={tooltipStyle} labelFormatter={(m) => new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#a9b4c8' }} />
                    <Bar dataKey="reported" name="Reported" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#22c55e" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="rejected" name="Rejected" fill="#4a5a78" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Open vs resolved by hazard type" />
            <div className="h-72 p-3 pr-5">
              {stats.loading ? <Skeleton className="h-full" /> : (
                <ResponsiveContainer>
                  <BarChart data={s?.byCategory.map((c) => ({ ...c, label: CATEGORIES[c.category].label }))} layout="vertical" margin={{ left: 10 }}>
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis type="category" dataKey="label" width={120} tick={{ fill: '#a9b4c8', fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: '#162034' }} contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="open" name="Open" stackId="a" fill="#f97316" />
                    <Bar dataKey="resolved" name="Resolved" stackId="a" fill="#22c55e" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader title="Most active reporters" action={<Link to="/admin/users" className="text-xs text-brand-400">Manage users</Link>} />
          {s?.topReporters.length === 0 ? <EmptyState icon={<Users className="size-5" />} title="No citizen reports yet" /> : (
            <ul className="divide-y divide-ink-700/70">
              {s?.topReporters.map((r) => (
                <li key={r.id} className="flex items-center justify-between px-5 py-3 text-[13.5px]">
                  <span className="text-ink-100">{r.name}</span>
                  <span className="text-ink-300 tabular">{r.reports} reports · {r.confirmed} confirmed ({r.reports ? Math.round((r.confirmed / r.reports) * 100) : 0}%)</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={reload} />
    </>
  );
}
