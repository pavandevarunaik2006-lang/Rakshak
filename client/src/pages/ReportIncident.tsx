import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Marker } from 'react-leaflet';
import type L from 'leaflet';
import { Camera, CheckCircle2, Crosshair, ImagePlus, Loader2, MapPin, Move, X } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import type { Category, Incident, Place, Severity } from '../lib/types';
import { CATEGORIES, CATEGORY_KEYS, SEVERITIES, SEVERITY_KEYS } from '../lib/constants';
import { coords, toLocalInput } from '../lib/format';
import { getCurrentPosition, useLocationCtx } from '../context/LocationContext';
import { useToast } from '../context/ToastContext';
import { BaseMap, FlyTo, InvalidateOnResize, MapClick } from '../components/map/BaseMap';
import { pointIcon } from '../components/map/icons';
import { LocationSearch } from '../components/map/LocationSearch';
import { Button, Card, CardHeader, Field, Input, PageHeader, Textarea, cx } from '../components/ui';

const SEVERITY_HINT: Record<Severity, string> = {
  low: 'Minor inconvenience, passable with care',
  moderate: 'Slows traffic, risky for two-wheelers',
  high: 'Dangerous, lanes blocked or deep water',
  critical: 'Road impassable or life-threatening',
};
const MAX_PHOTOS = 3;
const MAX_BYTES = 5 * 1024 * 1024;

export default function ReportIncident() {
  const [params] = useSearchParams();
  const { place } = useLocationCtx();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [occurredAt, setOccurredAt] = useState(() => toLocalInput(new Date()));
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [source, setSource] = useState<'gps' | 'map' | 'search' | 'link' | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [addrLoading, setAddrLoading] = useState(false);
  const [gpsState, setGpsState] = useState<'idle' | 'locating' | 'error'>('idle');
  const [gpsError, setGpsError] = useState('');
  const [fly, setFly] = useState<[number, number] | null>(null);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<Incident | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const addrSeq = useRef(0);

  const setLocation = (lat: number, lng: number, src: typeof source, acc: number | null = null) => {
    setPoint({ lat, lng });
    setSource(src);
    setAccuracy(acc);
    setErrors((e) => ({ ...e, location: '' }));
    const id = ++addrSeq.current;
    setAddrLoading(true);
    api<{ address: string }>(`/geo/reverse?lat=${lat}&lng=${lng}`)
      .then((d) => { if (id === addrSeq.current) setAddress(d.address); })
      .catch(() => { /* address stays editable */ })
      .finally(() => { if (id === addrSeq.current) setAddrLoading(false); });
  };

  const detect = async () => {
    setGpsState('locating');
    try {
      const p = await getCurrentPosition();
      setLocation(p.lat, p.lng, 'gps', p.accuracy);
      setFly([p.lat, p.lng]);
      setGpsState('idle');
    } catch (e) {
      setGpsState('error');
      setGpsError(errMsg(e));
    }
  };

  // Use a location passed from the map, otherwise try GPS automatically.
  useEffect(() => {
    const lat = Number(params.get('lat')), lng = Number(params.get('lng'));
    if (params.get('lat') && Number.isFinite(lat) && Number.isFinite(lng)) { setLocation(lat, lng, 'link'); setFly([lat, lng]); }
    else detect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const f of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) { toast('info', `Up to ${MAX_PHOTOS} photos per report`); break; }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { toast('error', `${f.name} isn't supported`, 'Use JPEG, PNG or WebP images.'); continue; }
      if (f.size > MAX_BYTES) { toast('error', `${f.name} is too large`, 'Each photo must be 5 MB or smaller.'); continue; }
      next.push({ file: f, url: URL.createObjectURL(f) });
    }
    setPhotos(next);
    setErrors((e) => ({ ...e, photos: '' }));
    if (fileRef.current) fileRef.current.value = '';
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (title.trim().length < 5) e.title = 'Give the report a short title (at least 5 characters)';
    if (!category) e.category = 'Choose what kind of hazard this is';
    if (description.trim().length < 10) e.description = 'Describe what you saw (at least 10 characters)';
    if (!severity) e.severity = 'Choose how severe it is';
    if (!point) e.location = 'Set the location using GPS, search, or by clicking the map';
    const when = new Date(occurredAt);
    if (!occurredAt || Number.isNaN(when.getTime())) e.occurredAt = 'Enter when it happened';
    else if (when.getTime() > Date.now() + 5 * 60000) e.occurredAt = 'The time cannot be in the future';
    else if (when.getTime() < Date.now() - 30 * 86400000) e.occurredAt = 'Only hazards from the last 30 days can be reported';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate()) { toast('error', 'Please fix the highlighted fields'); document.querySelector('[aria-invalid="true"], [data-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const fd = new FormData();
    fd.set('title', title.trim());
    fd.set('category', category);
    fd.set('description', description.trim());
    fd.set('severity', severity);
    fd.set('latitude', String(point!.lat));
    fd.set('longitude', String(point!.lng));
    if (address.trim()) fd.set('address', address.trim());
    fd.set('occurredAt', new Date(occurredAt).toISOString());
    photos.forEach((p) => fd.append('photos', p.file));
    setSubmitting(true);
    try {
      const d = await api<{ incident: Incident }>('/incidents', { body: fd });
      setDone(d.incident);
      toast('success', 'Report submitted', 'It is now on the map as pending verification.');
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast('error', 'Could not submit report', errMsg(e));
    } finally { setSubmitting(false); }
  };

  const resetForm = () => {
    setDone(null); setTitle(''); setCategory(''); setDescription(''); setSeverity(''); setPhotos([]); setErrors({}); setOccurredAt(toLocalInput(new Date()));
  };

  if (done) {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-risk-low/12 text-risk-low"><CheckCircle2 className="size-7" /></div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink-50">Thanks — your report is live</h1>
        <p className="mt-2 text-sm text-ink-300">Report <span className="font-mono text-ink-100">#{done.id}</span> “{done.title}” is on the hazard map as <span className="text-amber-300">pending verification</span>. You'll get a notification when an administrator reviews it.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/my-reports"><Button>Track my reports</Button></Link>
          <Link to="/map"><Button variant="secondary">View on map</Button></Link>
          <Button variant="ghost" onClick={resetForm}>Report another</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="Report an incident" description="Tell your neighbours about a hazard on the road. Reports appear on the map straight away and are reviewed by administrators." />
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="What's happening?" />
            <div className="space-y-5 p-5">
              <div data-invalid={!!errors.category || undefined}>
                <p className="label">Hazard category<span className="ml-0.5 text-risk-critical">*</span></p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CATEGORY_KEYS.map((k) => {
                    const c = CATEGORIES[k];
                    const I = c.icon;
                    const on = category === k;
                    return (
                      <button type="button" key={k} onClick={() => { setCategory(k); setErrors((e) => ({ ...e, category: '' })); }} aria-pressed={on}
                        className={cx('flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all', on ? 'border-transparent' : 'border-ink-600 bg-ink-800/60 hover:border-ink-500')}
                        style={on ? { background: `${c.color}1c`, boxShadow: `inset 0 0 0 1.5px ${c.color}` } : undefined} title={c.hint}>
                        <I className="size-5" style={{ color: c.color }} />
                        <span className="text-[12.5px] leading-tight font-medium text-ink-100">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.category && <p className="mt-1.5 text-xs text-risk-critical">{errors.category}</p>}
              </div>
              <Field label="Title" htmlFor="title" required error={errors.title}>
                <Input id="title" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} invalid={!!errors.title} placeholder="e.g. Waterlogging under the railway bridge" />
              </Field>
              <Field label="Description" htmlFor="desc" required error={errors.description} hint={`${description.length}/2000 · What exactly is the problem, which lanes are affected, is it getting worse?`}>
                <Textarea id="desc" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} invalid={!!errors.description} />
              </Field>
              <div data-invalid={!!errors.severity || undefined}>
                <p className="label">Severity<span className="ml-0.5 text-risk-critical">*</span></p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SEVERITY_KEYS.map((k) => {
                    const s = SEVERITIES[k];
                    const on = severity === k;
                    return (
                      <button type="button" key={k} onClick={() => { setSeverity(k); setErrors((e) => ({ ...e, severity: '' })); }} aria-pressed={on}
                        className={cx('rounded-xl border p-3 text-left transition-all', on ? 'border-transparent' : 'border-ink-600 bg-ink-800/60 hover:border-ink-500')}
                        style={on ? { background: `${s.color}1a`, boxShadow: `inset 0 0 0 1.5px ${s.color}` } : undefined}>
                        <span className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: s.color }}><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                        <span className="mt-1 block text-[11.5px] leading-snug text-ink-300">{SEVERITY_HINT[k]}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.severity && <p className="mt-1.5 text-xs text-risk-critical">{errors.severity}</p>}
              </div>
              <Field label="When did it happen?" htmlFor="when" required error={errors.occurredAt}>
                <Input id="when" type="datetime-local" value={occurredAt} max={toLocalInput(new Date())} onChange={(e) => setOccurredAt(e.target.value)} invalid={!!errors.occurredAt} className="sm:max-w-xs" />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Photographs" subtitle="Optional, up to 3 · JPEG, PNG or WebP · 5 MB each" icon={<Camera className="size-4" />} />
            <div className="p-5">
              <div className="grid grid-cols-3 gap-3">
                {photos.map((p, i) => (
                  <div key={p.url} className="group relative aspect-square overflow-hidden rounded-xl border border-ink-600">
                    <img src={p.url} alt={`Photo ${i + 1}`} className="size-full object-cover" />
                    <button type="button" onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((x) => x !== p)); }} aria-label={`Remove photo ${i + 1}`}
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1 text-white hover:bg-black"><X className="size-3.5" /></button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <button type="button" onClick={() => fileRef.current?.click()}
                    className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-500 text-ink-300 transition-colors hover:border-brand-400 hover:text-brand-300">
                    <ImagePlus className="size-5" /><span className="text-xs">Add photo</span>
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Location" icon={<MapPin className="size-4" />} subtitle="Click the map or drag the pin to the exact spot" />
            <div className="space-y-3 p-5">
              <div className="flex gap-2">
                <LocationSearch className="flex-1" value={null} allowCurrent={false} bias={point ?? place} placeholder="Search to move the pin"
                  onSelect={(p: Place | null) => { if (p) { setLocation(p.lat, p.lng, 'search'); setFly([p.lat, p.lng]); } }} />
                <Button type="button" variant="secondary" onClick={detect} loading={gpsState === 'locating'} icon={<Crosshair className="size-4" />}>GPS</Button>
              </div>
              {gpsState === 'locating' && <p className="flex items-center gap-1.5 text-xs text-ink-300"><Loader2 className="size-3.5 animate-spin" /> Detecting your location…</p>}
              {gpsState === 'error' && !point && <p className="text-xs text-risk-moderate">{gpsError}</p>}
              <div data-invalid={!!errors.location || undefined} className={cx('overflow-hidden rounded-xl border', errors.location ? 'border-risk-critical/70' : 'border-ink-600')}>
                <BaseMap center={point ? [point.lat, point.lng] : [place.lat, place.lng]} zoom={point ? 16 : 12} className="h-80">
                  <InvalidateOnResize />
                  <FlyTo center={fly} zoom={17} />
                  <MapClick onClick={(lat, lng) => setLocation(lat, lng, 'map')} />
                  {point && (
                    <Marker position={[point.lat, point.lng]} icon={pointIcon('pick')} draggable
                      eventHandlers={{ dragend: (e) => { const ll = (e.target as L.Marker).getLatLng(); setLocation(ll.lat, ll.lng, 'map'); } }} />
                  )}
                </BaseMap>
              </div>
              {errors.location && <p className="text-xs text-risk-critical">{errors.location}</p>}
              {point && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-300">
                  <Move className="size-3.5" />
                  <span className="font-mono text-ink-100">{coords(point.lat, point.lng)}</span>
                  <span>· {source === 'gps' ? `from GPS${accuracy ? ` (±${Math.round(accuracy)} m)` : ''}` : source === 'search' ? 'from search' : source === 'link' ? 'from the map' : 'set on the map'}</span>
                </p>
              )}
              <Field label="Address or landmark" htmlFor="addr" hint={addrLoading ? 'Looking up address…' : 'Filled in automatically — edit it if it is not quite right'}>
                <Input id="addr" maxLength={255} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. Near the bus stop, MG Road" />
              </Field>
            </div>
          </Card>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" size="lg" className="sm:flex-1" loading={submitting}>Submit report</Button>
            <Link to="/dashboard" className="sm:flex-none"><Button type="button" size="lg" variant="ghost" className="w-full">Cancel</Button></Link>
          </div>
          <p className="text-xs leading-relaxed text-ink-400">False or abusive reports may be rejected and can lead to your account being deactivated. If someone is in danger, call 112 first.</p>
        </div>
      </div>
    </form>
  );
}
