import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, BellOff, BellRing, Crosshair, KeyRound, ListChecks, LogOut, MapPin, Plus, Route, Trash2, UserCircle2 } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import type { Place, SavedLocation, User } from '../lib/types';
import { dateShort, initials } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLocationCtx } from '../context/LocationContext';
import { useNotifications } from '../context/NotificationContext';
import { LocationSearch } from '../components/map/LocationSearch';
import { Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Skeleton } from '../components/ui';
import { PasswordChecklist, passwordRules } from './Register';

interface MeResponse { user: User; stats: { total: number; pending: number; active: number; resolved: number; rejected: number; routeSearches: number } }

export default function Profile() {
  const { setUser, logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const { setPlace } = useLocationCtx();
  const { browserPermission, enableBrowser } = useNotifications();
  const me = useAsync(() => api<MeResponse>('/users/me'), []);
  const locs = useAsync(() => api<{ locations: SavedLocation[] }>('/users/me/locations'), []);

  const [form, setForm] = useState({ name: '', phone: '', city: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState<Record<string, string>>({});
  useEffect(() => { if (me.data) setForm({ name: me.data.user.name, phone: me.data.user.phone ?? '', city: me.data.user.city ?? '' }); }, [me.data]);

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwErr, setPwErr] = useState<Record<string, string>>({});
  const [savingPw, setSavingPw] = useState(false);

  const [newPlace, setNewPlace] = useState<Place | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [addingLoc, setAddingLoc] = useState(false);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setProfileErr({ name: 'Enter your full name' });
    setSavingProfile(true);
    setProfileErr({});
    try {
      const d = await api<{ user: User }>('/users/me', { method: 'PATCH', body: { name: form.name.trim(), phone: form.phone.trim() || null, city: form.city.trim() || null } });
      setUser(d.user);
      toast('success', 'Profile updated');
    } catch (err) {
      if (err instanceof ApiError && err.fields) setProfileErr(err.fields);
      toast('error', 'Could not save profile', errMsg(err));
    } finally { setSavingProfile(false); }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!pw.current) er.current = 'Enter your current password';
    if (!passwordRules(pw.next).every((r) => r.ok)) er.next = 'New password does not meet the requirements';
    if (pw.next !== pw.confirm) er.confirm = 'Passwords do not match';
    setPwErr(er);
    if (Object.keys(er).length) return;
    setSavingPw(true);
    try {
      await api('/users/me/password', { body: { currentPassword: pw.current, newPassword: pw.next } });
      setPw({ current: '', next: '', confirm: '' });
      toast('success', 'Password changed');
    } catch (err) {
      if (err instanceof ApiError && (err.message.includes('Current password'))) setPwErr({ current: err.message });
      else toast('error', 'Could not change password', errMsg(err));
    } finally { setSavingPw(false); }
  };

  const addLocation = async () => {
    if (!newPlace) return;
    const label = newLabel.trim() || newPlace.name;
    setAddingLoc(true);
    try {
      await api('/users/me/locations', { body: { label: label.slice(0, 60), address: [newPlace.name, newPlace.detail].filter(Boolean).join(', ').slice(0, 255), latitude: newPlace.lat, longitude: newPlace.lng } });
      setNewPlace(null);
      setNewLabel('');
      locs.reload();
      toast('success', `Saved “${label}”`, "You'll be alerted when a hazard is verified within 5 km.");
    } catch (err) { toast('error', 'Could not save location', errMsg(err)); } finally { setAddingLoc(false); }
  };

  const removeLocation = async (l: SavedLocation) => {
    try {
      await api(`/users/me/locations/${l.id}`, { method: 'DELETE' });
      locs.setData((d) => (d ? { locations: d.locations.filter((x) => x.id !== l.id) } : d));
      toast('success', `Removed “${l.label}”`);
    } catch (err) { toast('error', 'Could not remove location', errMsg(err)); }
  };

  const u = me.data?.user;
  const s = me.data?.stats;

  return (
    <>
      <PageHeader title="Profile & settings" />
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          <Card className="p-5">
            {!u ? <Skeleton className="h-32" /> : (
              <>
                <div className="flex items-center gap-4">
                  <span className="flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-sky-700 text-lg font-semibold text-white">{initials(u.name)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-ink-50">{u.name}</p>
                    <p className="truncate text-[13px] text-ink-300">{u.email}</p>
                    <p className="mt-1 text-xs text-ink-400">{u.role === 'admin' ? 'Administrator' : 'Citizen'} · joined {dateShort(u.createdAt)}</p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                  {[{ k: 'Reports', v: s?.total }, { k: 'Resolved', v: s?.resolved }, { k: 'Routes', v: s?.routeSearches }].map((x) => (
                    <div key={x.k} className="rounded-lg bg-ink-800 py-2.5"><p className="text-lg font-semibold text-ink-50 tabular">{x.v ?? 0}</p><p className="text-[11px] text-ink-400">{x.k}</p></div>
                  ))}
                </div>
              </>
            )}
          </Card>
          <Card className="divide-y divide-ink-700/70">
            <Link to="/my-reports" className="flex items-center gap-3 px-5 py-3.5 text-[13.5px] text-ink-100 hover:bg-ink-800/50"><ListChecks className="size-4 text-ink-400" /> Report history</Link>
            <Link to="/route" className="flex items-center gap-3 px-5 py-3.5 text-[13.5px] text-ink-100 hover:bg-ink-800/50"><Route className="size-4 text-ink-400" /> Route searches</Link>
            <button onClick={() => { logout(); nav('/login', { replace: true }); }} className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-[13.5px] text-risk-critical hover:bg-ink-800/50"><LogOut className="size-4" /> Sign out</button>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Profile details" icon={<UserCircle2 className="size-4" />} />
            <form onSubmit={saveProfile} className="grid gap-4 p-5 sm:grid-cols-2" noValidate>
              <Field label="Full name" htmlFor="pname" error={profileErr.name}><Input id="pname" value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} invalid={!!profileErr.name} /></Field>
              <Field label="Email" htmlFor="pemail" hint="Contact an administrator to change your email."><Input id="pemail" value={u?.email ?? ''} disabled /></Field>
              <Field label="Phone" htmlFor="pphone" error={profileErr.phone}><Input id="pphone" type="tel" value={form.phone} maxLength={20} onChange={(e) => setForm({ ...form, phone: e.target.value })} invalid={!!profileErr.phone} placeholder="+91 …" /></Field>
              <Field label="City" htmlFor="pcity"><Input id="pcity" value={form.city} maxLength={100} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Button type="submit" loading={savingProfile} disabled={!u}>Save changes</Button></div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Saved locations" icon={<MapPin className="size-4" />} subtitle="Get alerts when a hazard is verified within 5 km of these places" />
            <div className="space-y-4 p-5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <LocationSearch className="flex-1" value={newPlace} onSelect={setNewPlace} placeholder="Search for home, work, school…" />
                <Input className="sm:w-40" placeholder="Label (e.g. Home)" maxLength={60} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
                <Button onClick={addLocation} disabled={!newPlace} loading={addingLoc} icon={<Plus className="size-4" />}>Save</Button>
              </div>
              {locs.loading ? <Skeleton className="h-16" /> : locs.data?.locations.length === 0 ? (
                <EmptyState className="py-6" icon={<MapPin className="size-5" />} title="No saved places yet" body="Save the places you go often to hear about verified hazards near them." />
              ) : (
                <ul className="divide-y divide-ink-700 rounded-xl border border-ink-600">
                  {locs.data?.locations.map((l) => (
                    <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                      <MapPin className="size-4 shrink-0 text-brand-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-ink-50">{l.label}</p>
                        <p className="truncate text-xs text-ink-400">{l.address || `${Number(l.latitude).toFixed(4)}, ${Number(l.longitude).toFixed(4)}`}</p>
                      </div>
                      <Button size="sm" variant="ghost" icon={<Crosshair className="size-3.5" />} onClick={() => { setPlace({ name: l.label, detail: l.address ?? undefined, lat: Number(l.latitude), lng: Number(l.longitude) }); toast('success', `Now showing ${l.label}`, 'Dashboard, weather and risk follow this place.'); }}>Use as area</Button>
                      <button onClick={() => removeLocation(l)} className="rounded-md p-2 text-ink-400 hover:bg-ink-700 hover:text-risk-critical" aria-label={`Remove ${l.label}`}><Trash2 className="size-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Notifications" icon={<Bell className="size-4" />} />
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-[13px]">
                <p className="text-ink-100">Desktop alerts</p>
                <p className="mt-0.5 text-ink-300">
                  {browserPermission === 'granted' ? 'Enabled — you will get a desktop alert for critical hazards and report updates while Rakshak is open in the background.'
                    : browserPermission === 'denied' ? 'Blocked in your browser settings. In-app notifications still work.'
                    : browserPermission === 'unsupported' ? 'This browser does not support desktop notifications. In-app notifications still work.'
                    : 'In-app notifications are on. Allow desktop alerts to hear about critical hazards when this tab is in the background.'}
                </p>
              </div>
              {browserPermission === 'default' && <Button variant="secondary" icon={<BellRing className="size-4" />} onClick={enableBrowser}>Allow desktop alerts</Button>}
              {browserPermission === 'granted' && <span className="flex items-center gap-1.5 text-[13px] text-risk-low"><BellRing className="size-4" /> On</span>}
              {browserPermission === 'denied' && <span className="flex items-center gap-1.5 text-[13px] text-ink-400"><BellOff className="size-4" /> Blocked</span>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Change password" icon={<KeyRound className="size-4" />} />
            {u?.isDemo ? (
              <p className="p-5 text-[13px] text-ink-300">This is a shared demo account, so its password stays fixed for everyone. Create your own account to set a password.</p>
            ) : (
            <form onSubmit={changePassword} className="grid gap-4 p-5 sm:grid-cols-3" noValidate>
              <Field label="Current password" htmlFor="cur" error={pwErr.current}><Input id="cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} invalid={!!pwErr.current} /></Field>
              <Field label="New password" htmlFor="new" error={pwErr.next}><Input id="new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} invalid={!!pwErr.next} /></Field>
              <Field label="Confirm new password" htmlFor="conf" error={pwErr.confirm}><Input id="conf" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} invalid={!!pwErr.confirm} /></Field>
              <div className="sm:col-span-3"><PasswordChecklist value={pw.next} /><Button type="submit" className="mt-4" variant="secondary" loading={savingPw}>Update password</Button></div>
            </form>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
