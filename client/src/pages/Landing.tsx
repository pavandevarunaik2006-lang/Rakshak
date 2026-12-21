import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, Tooltip } from 'react-leaflet';
import {
  ArrowRight, Camera, CloudRain, Gauge, MapPinned, Route, ShieldCheck, Siren, Bell, Search, CheckCircle2, Info, Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationCtx } from '../context/LocationContext';
import { Logo } from '../components/layout/Logo';
import { BaseMap } from '../components/map/BaseMap';
import { Button, Skeleton, cx } from '../components/ui';
import { CATEGORIES, SEVERITIES, STATUSES } from '../lib/constants';
import type { Category, Severity, Status } from '../lib/types';

interface PublicStats {
  totals: { total: number; active: number; verifiedActive: number; pending: number; critical: number; resolved: number; demo: number; users: number };
  preview: { id: number; category: Category; severity: Severity; status: Status; lat: number; lng: number; isDemo: boolean }[];
}

function Stat({ label, value, tone }: { label: string; value: number | undefined; tone?: string }) {
  return (
    <div className="px-5 py-4">
      {value === undefined ? <Skeleton className="h-7 w-14" /> : <p className={cx('text-2xl font-semibold tracking-tight tabular', tone || 'text-ink-50')}>{value.toLocaleString('en-IN')}</p>}
      <p className="mt-0.5 text-[12.5px] text-ink-300">{label}</p>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { place } = useLocationCtx();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    fetch('/api/stats/public')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setStats)
      .catch(() => setStatsError(true));
  }, []);

  const t = stats?.totals;
  const cta = user ? '/dashboard' : '/register';

  return (
    <div className="min-h-dvh bg-ink-900 text-ink-100">
      {/* Nav */}
      <header className="sticky top-0 z-[1100] border-b border-ink-700/60 bg-ink-900/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-[13.5px] text-ink-300 md:flex">
            <a href="#how" className="hover:text-ink-50">How it works</a>
            <a href="#features" className="hover:text-ink-50">Features</a>
            <a href="#navigation" className="hover:text-ink-50">Smart navigation</a>
            <a href="#reporting" className="hover:text-ink-50">Reporting</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to="/dashboard"><Button size="sm">Open dashboard</Button></Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:block"><Button size="sm" variant="ghost">Sign in</Button></Link>
                <Link to="/register"><Button size="sm">Get started</Button></Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_0%,rgba(14,165,233,0.10),transparent_70%)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pt-16 pb-20 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:pt-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-ink-600 bg-ink-850 px-3 py-1 text-xs text-ink-200">
              <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-risk-low/60" /><span className="relative size-2 rounded-full bg-risk-low" /></span>
              Citizen-reported · Admin-verified · Weather-aware
            </p>
            <h1 className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight text-ink-50 sm:text-5xl">
              Know the Risk.<br />Choose the Safer Road.
            </h1>
            <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-ink-300">
              Rakshak maps floods, waterlogging, landslides, potholes and blocked roads reported by people in your city, then checks your route against them and the rainfall forecast before you leave.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/map"><Button size="lg" icon={<MapPinned className="size-4.5" />}>Explore map</Button></Link>
              <Link to="/report"><Button size="lg" variant="secondary" icon={<Siren className="size-4.5" />}>Report a hazard</Button></Link>
              <Link to={cta}><Button size="lg" variant="ghost">{user ? 'Dashboard' : 'Get started'} <ArrowRight className="size-4" /></Button></Link>
            </div>
          </div>

          {/* Map preview */}
          <div className="relative">
            <div className="overflow-hidden rounded-2xl border border-ink-600/80 bg-ink-850 shadow-2xl shadow-black/40">
              <div className="flex items-center justify-between border-b border-ink-600/70 px-4 py-2.5">
                <div className="flex items-center gap-2 text-[13px] font-medium text-ink-100"><Layers className="size-4 text-brand-400" /> Live hazard map</div>
                <span className="text-[11.5px] text-ink-300">{stats ? `${stats.preview.length} active report${stats.preview.length === 1 ? '' : 's'}` : 'Loading…'}</span>
              </div>
              <BaseMap center={[place.lat, place.lng]} zoom={11} className="h-[340px] sm:h-[400px]" layerControl={false}>
                {stats?.preview.map((p) => (
                  <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={p.severity === 'critical' ? 9 : p.severity === 'high' ? 7.5 : 6}
                    pathOptions={{ color: SEVERITIES[p.severity].color, weight: 2, fillColor: CATEGORIES[p.category].color, fillOpacity: 0.85, dashArray: p.status === 'pending' ? '3 3' : undefined }}>
                    <Tooltip className="rk-tip" direction="top" offset={[0, -6]}>
                      {CATEGORIES[p.category].label} · {SEVERITIES[p.severity].label} · {STATUSES[p.status].label}{p.isDemo ? ' · Demo' : ''}
                    </Tooltip>
                  </CircleMarker>
                ))}
              </BaseMap>
              <div className="grid grid-cols-2 divide-x divide-ink-600/70 border-t border-ink-600/70 sm:grid-cols-4">
                <Stat label="Active hazards" value={t?.active} />
                <Stat label="Critical now" value={t?.critical} tone="text-risk-critical" />
                <Stat label="Verified active" value={t?.verifiedActive} tone="text-sky-300" />
                <Stat label="Resolved" value={t?.resolved} tone="text-risk-low" />
              </div>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-400">
              <Info className="mt-px size-3.5 shrink-0" />
              {statsError ? 'Live statistics are unavailable because the server could not be reached.'
                : t && t.demo > 0 ? `Figures come from the Rakshak database. ${t.demo} of ${t.total} records are labelled demonstration data.`
                : 'Figures come straight from the Rakshak database.'}
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-ink-700/60 bg-ink-950/40">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <p className="text-sm font-medium text-brand-400">How it works</p>
          <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight text-ink-50">From one citizen's photo to a safer route for everyone</h2>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink-600/70 bg-ink-600/70 md:grid-cols-4">
            {[
              { n: '01', icon: Camera, t: 'Report', d: 'Anyone signed in can drop a pin, pick a category and severity, and attach photos of the hazard.' },
              { n: '02', icon: ShieldCheck, t: 'Verify', d: 'Administrators review each report and mark it verified, in progress, resolved or rejected.' },
              { n: '03', icon: CloudRain, t: 'Combine', d: 'Reports are combined with live rainfall from Open-Meteo and the incident history of each place.' },
              { n: '04', icon: Route, t: 'Route', d: 'Your route and its alternatives are scored and explained, so you can choose with your eyes open.' },
            ].map(({ n, icon: I, t: title, d }) => (
              <div key={n} className="bg-ink-850 p-6">
                <div className="flex items-center justify-between"><I className="size-5 text-brand-400" /><span className="font-mono text-xs text-ink-400">{n}</span></div>
                <p className="mt-6 text-[15px] font-semibold text-ink-50">{title}</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-ink-700/60">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <p className="text-sm font-medium text-brand-400">Features</p>
          <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight text-ink-50">Everything you need to read the road ahead</h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: MapPinned, t: 'Live hazard map', d: 'Eight hazard types with distinct markers. Unverified reports are drawn dashed so you always know what has been checked.' },
              { icon: Route, t: 'Destination routing', d: 'Real road routes from OSRM with distance, time and turn-by-turn directions, plus alternatives when the router offers them.' },
              { icon: Gauge, t: 'Explainable risk score', d: 'A transparent 0–100 rule-based score. Every point is traced back to a report, the rainfall or the place\'s history.' },
              { icon: CloudRain, t: 'Weather intelligence', d: 'Current conditions, 24-hour rainfall and a 7-day forecast for any place, mapped to IMD rainfall categories.' },
              { icon: Bell, t: 'Alerts that matter', d: 'Hear when your report changes status, when a hazard is verified near a saved place, or when your route crosses one.' },
              { icon: ShieldCheck, t: 'Admin verification', d: 'A review queue, photo evidence, status history and user management for the people who keep the map honest.' },
            ].map(({ icon: I, t: title, d }) => (
              <div key={title} className="card p-6 transition-colors hover:border-ink-500">
                <div className="flex size-9 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400"><I className="size-4.5" /></div>
                <p className="mt-5 text-[15px] font-semibold text-ink-50">{title}</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Smart navigation */}
      <section id="navigation" className="border-t border-ink-700/60 bg-ink-950/40">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-medium text-brand-400">Smart navigation</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-50">See what's on the road before you're on it</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-300">Enter where you're starting and where you're going. Rakshak draws the real road route, finds every reported hazard within 300 m of it, and tells you which road segments are affected.</p>
            <ul className="mt-6 space-y-3 text-[14px] text-ink-200">
              {[
                'Hazards on the route count fully; those nearby count half',
                'Unverified reports are weighed lower and labelled clearly',
                'Alternatives are compared by time, distance and hazards',
                'No reports never means "safe" — we say so on every route',
              ].map((x) => <li key={x} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-400" />{x}</li>)}
            </ul>
            <Link to="/route" className="mt-8 inline-block"><Button icon={<Route className="size-4" />}>Plan a route</Button></Link>
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-ink-600/70 px-5 py-3 text-[13px] font-medium text-ink-100">How a route is scored</div>
            <div className="divide-y divide-ink-600/60">
              {[
                { k: 'Active hazards', v: 'up to 55', d: 'Low 3 · Moderate 6 · High 12 · Critical 20 points each' },
                { k: 'Report concentration', v: 'up to 10', d: '3+ reports on the route add 5, 6+ add 10' },
                { k: 'Rainfall', v: 'up to 20', d: 'Past and next 24 h rainfall, IMD categories' },
                { k: 'History', v: 'up to 15', d: 'Incidents along the route in the past 12 months' },
              ].map((r) => (
                <div key={r.k} className="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div><p className="text-[13.5px] text-ink-50">{r.k}</p><p className="mt-0.5 text-xs text-ink-300">{r.d}</p></div>
                  <span className="shrink-0 font-mono text-xs text-ink-200">{r.v}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 border-t border-ink-600/70 text-center text-[11.5px] font-medium">
              {(['low', 'moderate', 'high', 'critical'] as const).map((k, i) => (
                <div key={k} className="py-2.5" style={{ color: SEVERITIES[k].color, background: `${SEVERITIES[k].color}14` }}>{SEVERITIES[k].label} {['0–24', '25–49', '50–74', '75–100'][i]}</div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Reporting */}
      <section id="reporting" className="border-t border-ink-700/60">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center">
          <div className="order-2 grid grid-cols-2 gap-3 lg:order-1">
            {(Object.keys(CATEGORIES) as Category[]).map((k) => {
              const c = CATEGORIES[k];
              const I = c.icon;
              return (
                <div key={k} className="card flex items-center gap-3 p-3.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${c.color}1f`, color: c.color }}><I className="size-4.5" /></span>
                  <div className="min-w-0"><p className="truncate text-[13.5px] font-medium text-ink-50">{c.label}</p><p className="truncate text-[11.5px] text-ink-400">{c.hint}</p></div>
                </div>
              );
            })}
          </div>
          <div className="order-1 lg:order-2">
            <p className="text-sm font-medium text-brand-400">Citizen reporting</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-50">Thirty seconds to warn your whole neighbourhood</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-300">Use your phone's GPS or drag the pin to the exact spot, choose what you see and how bad it is, and add up to three photos. Your report appears on the map immediately as unverified, and you'll be notified as administrators verify and resolve it.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {(['pending', 'verified', 'in_progress', 'resolved'] as Status[]).map((s, i) => (
                <span key={s} className="flex items-center gap-2 text-[12.5px] text-ink-200">
                  <span className="rounded-md border border-ink-600 bg-ink-850 px-2.5 py-1">{STATUSES[s].label}</span>
                  {i < 3 && <ArrowRight className="size-3.5 text-ink-400" />}
                </span>
              ))}
            </div>
            <Link to="/report" className="mt-8 inline-block"><Button variant="secondary" icon={<Camera className="size-4" />}>Report a hazard</Button></Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-ink-700/60">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <div className="relative overflow-hidden rounded-2xl border border-ink-600/80 bg-ink-850 px-8 py-12 sm:px-12">
            <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-brand-500/10 blur-3xl" />
            <h2 className="max-w-lg text-3xl font-semibold tracking-tight text-ink-50">Your next trip deserves a second look.</h2>
            <p className="mt-3 max-w-lg text-[15px] text-ink-300">Create a free account to plan routes, report hazards and get alerts for the places you care about.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={cta}><Button size="lg">{user ? 'Open dashboard' : 'Get started — it\'s free'}</Button></Link>
              <Link to="/map"><Button size="lg" variant="outline" icon={<Search className="size-4" />}>Explore the map</Button></Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-ink-700/60">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-ink-400">Local disaster and road-risk intelligence, built on reports from the people who use the roads.</p>
          </div>
          <div>
            <p className="text-[13px] font-medium text-ink-100">Product</p>
            <ul className="mt-3 space-y-2 text-[13px] text-ink-400">
              <li><Link to="/map" className="hover:text-ink-100">Hazard map</Link></li>
              <li><Link to="/route" className="hover:text-ink-100">Route planner</Link></li>
              <li><Link to="/weather" className="hover:text-ink-100">Weather</Link></li>
              <li><Link to="/risk" className="hover:text-ink-100">Risk analytics</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-[13px] font-medium text-ink-100">Account</p>
            <ul className="mt-3 space-y-2 text-[13px] text-ink-400">
              <li><Link to="/register" className="hover:text-ink-100">Create account</Link></li>
              <li><Link to="/login" className="hover:text-ink-100">Sign in</Link></li>
              <li><Link to="/report" className="hover:text-ink-100">Report a hazard</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-[13px] font-medium text-ink-100">Data sources</p>
            <ul className="mt-3 space-y-2 text-[13px] text-ink-400">
              <li><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:text-ink-100">OpenStreetMap</a></li>
              <li><a href="https://project-osrm.org" target="_blank" rel="noreferrer" className="hover:text-ink-100">OSRM routing</a></li>
              <li><a href="https://open-meteo.com" target="_blank" rel="noreferrer" className="hover:text-ink-100">Open-Meteo weather</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-ink-700/60">
          <p className="mx-auto max-w-7xl px-5 py-5 text-xs text-ink-400 sm:px-8">© {new Date().getFullYear()} Rakshak. Risk scores are guidance based on reports and weather, not a guarantee of safety. In an emergency, call 112.</p>
        </div>
      </footer>
    </div>
  );
}
