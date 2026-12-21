import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Marker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { ArrowRight, ArrowUpRight, Camera, CloudRain, Route, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationCtx } from '../context/LocationContext';
import { useAppConfig } from '../hooks/useAppConfig';
import { useCountUp } from '../hooks/useCountUp';
import { Logo } from '../components/layout/Logo';
import { BaseMap } from '../components/map/BaseMap';
import { DemoAccess, useDemoSignIn } from '../components/DemoAccess';
import { Button, cx } from '../components/ui';
import { CATEGORIES, SEVERITIES, STATUSES } from '../lib/constants';
import type { Category, Severity, Status } from '../lib/types';

interface PublicStats {
  totals: { total: number; active: number; verifiedActive: number; pending: number; critical: number; resolved: number; demo: number; users: number };
  preview: { id: number; category: Category; severity: Severity; status: Status; lat: number; lng: number; isDemo: boolean }[];
}

const SCAN_MS = 1800;

/** Hazard dots that appear as the scan line passes over them (delay = horizontal position). */
function ScanReveal({ points }: { points: PublicStats['preview'] }) {
  const map = useMap();
  const [width, setWidth] = useState(() => map.getSize().x);
  useEffect(() => { const f = () => setWidth(map.getSize().x); map.on('resize', f); return () => { map.off('resize', f); }; }, [map]);
  return (
    <>
      {points.map((p) => {
        const x = map.latLngToContainerPoint([p.lat, p.lng]).x;
        const delay = 150 + Math.max(0, Math.min(1, x / width)) * SCAN_MS * 0.9;
        const sev = SEVERITIES[p.severity].color;
        const size = p.severity === 'critical' ? 14 : p.severity === 'high' ? 12 : 10;
        const icon = L.divIcon({
          className: 'rk-marker',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<span class="rk-dot" style="--d:${Math.round(delay)}ms;display:block;width:${size}px;height:${size}px;border-radius:9999px;background:${CATEGORIES[p.category].color};box-shadow:0 0 0 2px ${sev}${p.status === 'pending' ? '99' : ''},0 2px 8px rgb(0 0 0/.6)"></span>`,
        });
        return (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={icon} keyboard={false}>
            <Tooltip className="rk-tip" direction="top" offset={[0, -8]}>
              {CATEGORIES[p.category].label} · {SEVERITIES[p.severity].label} · {STATUSES[p.status].label}{p.isDemo ? ' · sample' : ''}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}

function Count({ value, delay, className }: { value: number | undefined; delay: number; className?: string }) {
  const n = useCountUp(value, { delay, duration: 1100 });
  return <span className={cx('tabular', className)}>{value === undefined ? '—' : n.toLocaleString('en-IN')}</span>;
}

function Pin({ color, ring, children }: { color: string; ring: string; children: React.ReactNode }) {
  return (
    <span className="relative inline-block h-[30px] w-[26px] shrink-0">
      <svg viewBox="0 0 34 40" className="absolute inset-0 size-full drop-shadow-[0_2px_4px_rgb(0_0_0/0.5)]">
        <path d="M17 39s13-12.1 13-22A13 13 0 1 0 4 17c0 9.9 13 22 13 22z" fill={color} stroke={ring} strokeWidth="2.6" />
      </svg>
      <span className="absolute inset-x-0 top-[5px] flex justify-center text-white">{children}</span>
    </span>
  );
}

const FLOW = [
  { icon: Camera, title: 'A citizen reports it', body: 'Pin on the map, category, severity and up to three photos. It shows up on the map at once, marked unverified.', status: 'pending' as Status },
  { icon: ShieldCheck, title: 'An administrator checks it', body: 'Reports are verified, worked on, resolved or rejected with a reason. The reporter hears about every change.', status: 'verified' as Status },
  { icon: CloudRain, title: 'Rainfall is folded in', body: 'Live Open-Meteo rainfall for the past and next 24 hours raises the risk where water is already a problem.', status: 'in_progress' as Status },
  { icon: Route, title: 'Your route is scored', body: 'Every hazard within 300 m of the road you will take, weighed and explained before you leave.', status: 'resolved' as Status },
];

export default function Landing() {
  const { user } = useAuth();
  const { place } = useLocationCtx();
  const config = useAppConfig();
  const { signIn, busy } = useDemoSignIn();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    fetch('/api/stats/public')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setStats)
      .catch(() => setStatsError(true));
  }, []);

  const t = stats?.totals;
  const citizenDemo = config?.demoMode ? config.demoAccounts.find((a) => a.role === 'citizen') : undefined;
  const clock = useMemo(() => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }), []);

  return (
    <div className="min-h-dvh bg-ink-900 text-ink-100">
      <header className="sticky top-0 z-[1100] border-b border-ink-700/50 bg-ink-900/80 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-8 text-[13.5px] text-ink-300 md:flex">
            <a href="#flow" className="transition-colors hover:text-ink-50">How it works</a>
            <a href="#scoring" className="transition-colors hover:text-ink-50">Route scoring</a>
            <a href="#hazards" className="transition-colors hover:text-ink-50">Hazards</a>
            {config?.demoMode && <a href="#demo" className="transition-colors hover:text-ink-50">Demo</a>}
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to="/dashboard"><Button size="sm">Open dashboard</Button></Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:block"><Button size="sm" variant="ghost">Sign in</Button></Link>
                <Link to="/register"><Button size="sm" variant="secondary">Create account</Button></Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-7xl gap-14 px-5 pt-16 pb-24 sm:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:pt-24">
        <div className="animate-rise">
          <h1 className="text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] text-ink-50 sm:text-6xl">
            Know the risk.<br /><span className="text-ink-300">Choose the safer road.</span>
          </h1>
          <p className="mt-6 max-w-md text-[16.5px] leading-relaxed text-ink-300">
            Floods, waterlogging, landslides, potholes and blocked roads — reported by the people who drive them, checked by administrators, and weighed against tonight's rainfall before you leave.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            {user ? (
              <Link to="/route"><Button size="lg" icon={<Route className="size-4.5" />}>Plan a route</Button></Link>
            ) : citizenDemo ? (
              <Button size="lg" loading={busy === 'citizen'} onClick={() => signIn(citizenDemo)}>Try the live demo <ArrowRight className="size-4" /></Button>
            ) : (
              <Link to="/register"><Button size="lg">Get started <ArrowRight className="size-4" /></Button></Link>
            )}
            <Link to="/report"><Button size="lg" variant="secondary" icon={<Camera className="size-4.5" />}>Report a hazard</Button></Link>
          </div>
          <p className="mt-5 text-[13px] text-ink-400">
            {citizenDemo && !user ? 'No sign-up needed — the demo opens a shared account with sample data around Bengaluru.' : <Link to="/map" className="inline-flex items-center gap-1 text-ink-300 hover:text-ink-50">Explore the live map <ArrowUpRight className="size-3.5" /></Link>}
          </p>
        </div>

        {/* Live map console — the scan reveals each reported hazard as it passes */}
        <div className="relative animate-rise [animation-delay:80ms]">
          <div className="overflow-hidden rounded-2xl border border-ink-600/70 bg-ink-850 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.02)]">
            <div className="flex items-center justify-between border-b border-ink-700/80 px-4 py-2.5 text-[12px]">
              <span className="flex items-center gap-2 text-ink-200">
                <span className="relative flex size-1.5"><span className="absolute inset-0 animate-ping rounded-full bg-risk-low/70" /><span className="relative size-1.5 rounded-full bg-risk-low" /></span>
                {place.name} · live reports
              </span>
              <span className="font-mono text-[11px] text-ink-400">{clock} IST</span>
            </div>
            <div className="relative">
              <BaseMap center={[place.lat, place.lng]} zoom={11} className="h-[340px] sm:h-[420px]" layerControl={false} interactive={false}>
                {stats && <ScanReveal points={stats.preview} />}
              </BaseMap>
              {stats && (
                <div className="rk-scan pointer-events-none absolute inset-y-0 left-0 z-[450] w-full" aria-hidden>
                  <div className="absolute inset-y-0 left-0 w-px bg-brand-300/80 shadow-[0_0_24px_4px_rgb(56_189_248/0.35)]" />
                  <div className="absolute inset-y-0 right-full w-40 bg-gradient-to-r from-transparent to-brand-400/10" />
                </div>
              )}
            </div>
            <dl className="grid grid-cols-2 border-t border-ink-700/80 sm:grid-cols-4">
              {[
                { k: 'Active hazards', v: t?.active, c: 'text-ink-50', dot: '#a9b4c8' },
                { k: 'Critical now', v: t?.critical, c: 'text-ink-50', dot: SEVERITIES.critical.color },
                { k: 'Verified', v: t?.verifiedActive, c: 'text-ink-50', dot: '#38bdf8' },
                { k: 'Resolved', v: t?.resolved, c: 'text-ink-50', dot: SEVERITIES.low.color },
              ].map((s, i) => (
                <div key={s.k} className={cx('px-4 py-3.5', i > 0 && 'sm:border-l sm:border-ink-700/80', i % 2 === 1 && 'border-l border-ink-700/80', i >= 2 && 'max-sm:border-t max-sm:border-ink-700/80')}>
                  <dt className="flex items-center gap-1.5 text-[11.5px] text-ink-400"><span className="size-1.5 rounded-full" style={{ background: s.dot }} />{s.k}</dt>
                  <dd className="mt-1 text-[22px] leading-none font-semibold tracking-tight"><Count value={s.v} delay={SCAN_MS} className={s.c} /></dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-3 text-xs text-ink-400">
            {statsError ? 'Live figures are unavailable because the server could not be reached.'
              : t && t.demo > 0 ? `Straight from the Rakshak database · ${t.demo} of ${t.total} records are labelled sample data.`
              : 'Straight from the Rakshak database.'}
          </p>
        </div>
      </section>

      {/* Flow */}
      <section id="flow" className="border-t border-ink-700/50">
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <h2 className="max-w-2xl text-3xl leading-tight font-semibold tracking-[-0.025em] text-ink-50 sm:text-[40px]">From one photo to a warning on everyone's route.</h2>
          <ol className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-6">
            <span className="absolute top-[18px] right-[12%] left-[4%] hidden h-px bg-gradient-to-r from-ink-600 via-ink-500 to-ink-600 md:block" aria-hidden />
            {FLOW.map(({ icon: I, title, body, status }) => (
              <li key={title} className="relative">
                <span className="relative flex size-9 items-center justify-center rounded-full border border-ink-500 bg-ink-900 text-ink-100"><I className="size-4" /></span>
                <h3 className="mt-6 text-[16px] font-semibold text-ink-50">{title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-300">{body}</p>
                <p className="mt-4 text-[12px] text-ink-400">Status: <span className="text-ink-200">{STATUSES[status].label}</span></p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Scoring */}
      <section id="scoring" className="border-t border-ink-700/50 bg-ink-950/50">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <h2 className="text-3xl leading-tight font-semibold tracking-[-0.025em] text-ink-50 sm:text-[40px]">A score you can argue with.</h2>
            <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-ink-300">
              Every route gets a number from 0 to 100, and every point in it is traced back to a report, the rainfall, or the road's history. It is a transparent rule set — not a black box, and not machine learning dressed up as one.
            </p>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-ink-300">
              No reports never means "safe". Rakshak says so on every route.
            </p>
            <Link to="/route" className="mt-8 inline-flex items-center gap-1.5 text-[14px] font-medium text-brand-300 hover:text-brand-200">Plan a route <ArrowRight className="size-4" /></Link>
          </div>
          <div className="overflow-hidden rounded-2xl border border-ink-600/70 bg-ink-850">
            <div className="flex items-center justify-between border-b border-ink-700/80 px-5 py-3 text-[13px]">
              <span className="font-medium text-ink-100">Route risk, rule-based v1</span>
              <span className="font-mono text-[11px] text-ink-400">max 100</span>
            </div>
            <div className="divide-y divide-ink-700/70">
              {[
                { k: 'Active hazards', v: 55, d: 'Low 3 · Moderate 6 · High 12 · Critical 20 each. Unverified count half; 75–300 m off the road count half again.' },
                { k: 'Rainfall', v: 20, d: 'Past and next 24 h, by IMD categories. Missing weather is shown as missing, never guessed.' },
                { k: 'History', v: 15, d: 'Incidents within 300 m of the route in the past 12 months.' },
                { k: 'Concentration', v: 10, d: 'Three or more reports clustered on one route.' },
              ].map((r) => (
                <div key={r.k} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 px-5 py-4">
                  <p className="text-[14px] text-ink-50">{r.k}</p>
                  <span className="font-mono text-xs text-ink-300 tabular">{r.v}</span>
                  <div className="col-span-2 h-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-brand-400/80" style={{ width: `${r.v}%` }} /></div>
                  <p className="col-span-2 text-[12.5px] leading-relaxed text-ink-400">{r.d}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 text-center text-[11.5px] font-medium">
              {(['low', 'moderate', 'high', 'critical'] as const).map((k, i) => (
                <div key={k} className="py-2.5" style={{ color: SEVERITIES[k].color, background: `${SEVERITIES[k].color}12` }}>{SEVERITIES[k].label} <span className="font-mono opacity-70">{['0–24', '25–49', '50–74', '75–100'][i]}</span></div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Hazard legend */}
      <section id="hazards" className="border-t border-ink-700/50">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className="text-3xl leading-tight font-semibold tracking-[-0.025em] text-ink-50 sm:text-[40px]">Read the map at a glance.</h2>
            <p className="mt-5 max-w-sm text-[15.5px] leading-relaxed text-ink-300">The pin's fill is the hazard. Its outline is the severity. A dashed outline means no one has checked it yet; a faded pin has been cleared.</p>
            <div className="mt-8 flex flex-wrap items-end gap-5 text-[12px] text-ink-300">
              {(['low', 'moderate', 'high', 'critical'] as const).map((k) => (
                <span key={k} className="flex flex-col items-center gap-1.5"><Pin color="#3b4a66" ring={SEVERITIES[k].color}><span className="size-1.5 rounded-full bg-white/80" /></Pin>{SEVERITIES[k].label}</span>
              ))}
            </div>
          </div>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {(Object.keys(CATEGORIES) as Category[]).map((k) => {
              const c = CATEGORIES[k];
              const I = c.icon;
              return (
                <li key={k} className="flex items-start gap-4 border-b border-ink-700/60 py-4">
                  <Pin color={c.color} ring="#0a101c"><I className="size-3" strokeWidth={2.4} /></Pin>
                  <div>
                    <p className="text-[14.5px] font-medium text-ink-50">{c.label}</p>
                    <p className="mt-0.5 text-[13px] text-ink-400">{c.hint}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Demo */}
      {config?.demoMode && (
        <section id="demo" className="border-t border-ink-700/50 bg-ink-950/50">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <h2 className="text-3xl leading-tight font-semibold tracking-[-0.025em] text-ink-50 sm:text-[40px]">Walk through it with sample data.</h2>
              <p className="mt-5 max-w-sm text-[15.5px] leading-relaxed text-ink-300">Two shared accounts, already populated: a citizen with a report history and saved places, and an administrator with a review queue. Sign in with one click, or copy the credentials.</p>
            </div>
            <DemoAccess />
          </div>
        </section>
      )}

      <footer className="border-t border-ink-700/50">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-12 sm:px-8 md:flex-row md:justify-between">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-3 text-[13px] leading-relaxed text-ink-400">Local disaster and road-risk intelligence, built on reports from the people who use the roads.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-2 text-[13px] text-ink-400 sm:grid-cols-3">
            <Link to="/map" className="hover:text-ink-100">Hazard map</Link>
            <Link to="/route" className="hover:text-ink-100">Route planner</Link>
            <Link to="/report" className="hover:text-ink-100">Report a hazard</Link>
            <Link to="/weather" className="hover:text-ink-100">Weather</Link>
            <Link to="/register" className="hover:text-ink-100">Create account</Link>
            <Link to="/login" className="hover:text-ink-100">Sign in</Link>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:text-ink-100">© OpenStreetMap</a>
            <a href="https://project-osrm.org" target="_blank" rel="noreferrer" className="hover:text-ink-100">OSRM routing</a>
            <a href="https://open-meteo.com" target="_blank" rel="noreferrer" className="hover:text-ink-100">Open-Meteo</a>
          </div>
        </div>
        <p className="mx-auto max-w-7xl border-t border-ink-700/50 px-5 py-5 text-xs text-ink-500 sm:px-8">© {new Date().getFullYear()} Rakshak. Risk scores are guidance from reports and weather, not a guarantee of safety. In an emergency, call 112.</p>
      </footer>
    </div>
  );
}
