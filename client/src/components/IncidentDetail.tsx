import { useCallback, useEffect, useState } from 'react';
import { Marker } from 'react-leaflet';
import { CalendarClock, Check, Clock, ExternalLink, MapPin, Trash2, User as UserIcon } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import type { Incident, Status } from '../lib/types';
import { STATUSES, STATUS_KEYS } from '../lib/constants';
import { coords, dateTime, ago } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, CategoryChip, DemoBadge, ErrorState, Field, Modal, Select, SeverityBadge, Skeleton, StatusBadge, Textarea, cx } from './ui';
import { BaseMap } from './map/BaseMap';
import { hazardIcon } from './map/icons';

const NEXT: Record<Status, Status[]> = {
  pending: ['verified', 'rejected', 'in_progress', 'resolved'],
  verified: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['resolved', 'verified'],
  resolved: ['in_progress', 'verified'],
  rejected: ['pending', 'verified'],
};

export function IncidentDetailModal({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged?: (i: Incident | null) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [inc, setInc] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [next, setNext] = useState<Status | ''>('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (id == null) return;
    setError(null);
    setInc(null);
    try {
      const d = await api<{ incident: Incident }>(`/incidents/${id}`);
      setInc(d.incident);
      setPhoto(0);
      setNext('');
      setNote('');
    } catch (e) { setError(errMsg(e)); }
  }, [id]);
  useEffect(() => { load(); setConfirmDelete(false); }, [load]);

  const isAdmin = user?.role === 'admin';
  const isOwner = inc && user && inc.reporterId === user.id;

  const saveStatus = async () => {
    if (!inc || !next) return;
    setSaving(true);
    try {
      const d = await api<{ incident: Incident; alertedUsers: number }>(`/admin/incidents/${inc.id}/status`, { method: 'PATCH', body: { status: next, note: note.trim() || undefined } });
      setInc(d.incident);
      setNext('');
      setNote('');
      toast('success', `Marked as ${STATUSES[d.incident.status].label.toLowerCase()}`, d.alertedUsers ? `${d.alertedUsers} nearby user${d.alertedUsers === 1 ? '' : 's'} alerted.` : 'The reporter has been notified.');
      onChanged?.(d.incident);
    } catch (e) { toast('error', 'Could not update status', errMsg(e)); } finally { setSaving(false); }
  };

  const withdraw = async () => {
    if (!inc) return;
    setSaving(true);
    try {
      await api(`/incidents/${inc.id}`, { method: 'DELETE' });
      toast('success', 'Report withdrawn');
      onChanged?.(null);
      onClose();
    } catch (e) { toast('error', 'Could not withdraw report', errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <Modal open={id != null} onClose={onClose} wide title={inc ? `Incident #${inc.id}` : 'Incident details'}>
      {error && <ErrorState message={error} onRetry={load} />}
      {!inc && !error && <div className="space-y-3"><Skeleton className="h-48" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-16" /></div>}
      {inc && (
        <div className="grid gap-5 md:grid-cols-[1.15fr_1fr]">
          <div className="space-y-4">
            {inc.images && inc.images.length > 0 ? (
              <div>
                <a href={inc.images[photo]!.url} target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-xl border border-ink-600">
                  <img src={inc.images[photo]!.url} alt={inc.title} className="max-h-72 w-full bg-ink-950 object-contain" />
                  <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100"><ExternalLink className="size-3" /> Full size</span>
                </a>
                {inc.images.length > 1 && (
                  <div className="mt-2 flex gap-2">
                    {inc.images.map((im, i) => (
                      <button key={im.id} onClick={() => setPhoto(i)} className={cx('size-14 overflow-hidden rounded-lg border-2', i === photo ? 'border-brand-400' : 'border-transparent opacity-70 hover:opacity-100')}>
                        <img src={im.url} alt="" className="size-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-ink-600 text-sm text-ink-400">No photographs were attached</div>
            )}
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <SeverityBadge severity={inc.severity} />
                <StatusBadge status={inc.status} />
                {inc.isDemo && <DemoBadge />}
              </div>
              <h3 className="text-lg leading-snug font-semibold text-ink-50">{inc.title}</h3>
              <div className="mt-2"><CategoryChip category={inc.category} /></div>
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink-200">{inc.description}</p>
            </div>
            <dl className="grid grid-cols-1 gap-2.5 rounded-xl border border-ink-600/70 bg-ink-800/50 p-3.5 text-[13px] sm:grid-cols-2">
              <div className="flex gap-2"><MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-400" /><div><dt className="text-ink-400">Location</dt><dd className="text-ink-100">{inc.address || 'Address not provided'}</dd><dd className="text-xs text-ink-300 tabular">{coords(inc.latitude, inc.longitude)}</dd></div></div>
              <div className="flex gap-2"><CalendarClock className="mt-0.5 size-3.5 shrink-0 text-ink-400" /><div><dt className="text-ink-400">Occurred</dt><dd className="text-ink-100">{dateTime(inc.occurredAt)}</dd><dd className="text-xs text-ink-300">Reported {ago(inc.createdAt)}</dd></div></div>
              <div className="flex gap-2"><UserIcon className="mt-0.5 size-3.5 shrink-0 text-ink-400" /><div><dt className="text-ink-400">Reported by</dt><dd className="text-ink-100">{inc.reporterName}</dd></div></div>
              <div className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-ink-400" /><div><dt className="text-ink-400">Verification</dt><dd className="text-ink-100">{inc.verifiedAt ? `Verified ${ago(inc.verifiedAt)}` : inc.status === 'rejected' ? 'Rejected' : 'Not yet verified by an administrator'}</dd></div></div>
            </dl>
          </div>
          <div className="space-y-4">
            <BaseMap center={[inc.latitude, inc.longitude]} zoom={15} className="h-44 rounded-xl border border-ink-600" layerControl={false}>
              <Marker position={[inc.latitude, inc.longitude]} icon={hazardIcon(inc.category, inc.severity, inc.status, true)} />
            </BaseMap>
            <div>
              <h4 className="mb-2.5 text-xs font-semibold tracking-wide text-ink-300 uppercase">Status history</h4>
              <ol className="relative space-y-3 border-l border-ink-600 pl-4">
                {inc.updates?.map((u) => (
                  <li key={u.id} className="relative">
                    <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-ink-850 bg-brand-400" />
                    <p className="text-[13px] text-ink-100"><span className="font-medium">{STATUSES[u.newStatus].label}</span>{u.by && <span className="text-ink-300"> · {u.by}{u.byRole === 'admin' ? ' (admin)' : ''}</span>}</p>
                    {u.note && <p className="mt-0.5 text-xs text-ink-300">“{u.note}”</p>}
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-400"><Clock className="size-3" />{dateTime(u.createdAt)}</p>
                  </li>
                ))}
              </ol>
            </div>
            {isAdmin && (
              <div className="space-y-3 rounded-xl border border-brand-500/25 bg-brand-500/5 p-3.5">
                <h4 className="text-xs font-semibold tracking-wide text-brand-300 uppercase">Administrator action</h4>
                <Field label="Change status to">
                  <Select value={next} onChange={(e) => setNext(e.target.value as Status)}>
                    <option value="">Choose a status…</option>
                    {STATUS_KEYS.filter((s) => NEXT[inc.status].includes(s)).map((s) => <option key={s} value={s}>{STATUSES[s].label}</option>)}
                  </Select>
                </Field>
                <Field label={next === 'rejected' ? 'Reason (required)' : 'Note to reporter (optional)'}>
                  <Textarea className="min-h-16" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={next === 'rejected' ? 'e.g. Duplicate of report #12' : 'e.g. Crew dispatched'} />
                </Field>
                <Button className="w-full" onClick={saveStatus} loading={saving} disabled={!next || (next === 'rejected' && !note.trim())}>Update status</Button>
              </div>
            )}
            {!isAdmin && isOwner && inc.status === 'pending' && (
              confirmDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-risk-critical/30 bg-risk-critical/5 p-3">
                  <span className="text-[13px] text-ink-100">Withdraw this report permanently?</span>
                  <div className="flex gap-1.5"><Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button><Button size="sm" variant="danger" loading={saving} onClick={withdraw}>Withdraw</Button></div>
                </div>
              ) : (
                <Button variant="outline" className="w-full" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>Withdraw report</Button>
              )
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
