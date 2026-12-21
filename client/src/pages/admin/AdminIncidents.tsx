import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, ClipboardList, ImageOff, RotateCcw, Search } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import type { Category, Incident, Severity, Status } from '../../lib/types';
import { CATEGORIES, CATEGORY_KEYS, SEVERITIES, SEVERITY_KEYS, STATUSES, STATUS_KEYS } from '../../lib/constants';
import { ago, dateTime } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { Button, Card, CategoryChip, DemoBadge, EmptyState, ErrorState, Input, PageHeader, Select, SeverityBadge, Skeleton, StatusBadge } from '../../components/ui';
import { IncidentDetailModal } from '../../components/IncidentDetail';

const PAGE = 15;

export default function AdminIncidents() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [debounced, setDebounced] = useState(q);
  const status = (params.get('status') ?? '') as Status | '';
  const category = (params.get('category') ?? '') as Category | '';
  const severity = (params.get('severity') ?? '') as Severity | '';
  const source = params.get('source') ?? '';
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(0), [debounced, status, category, severity, source]);

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  const qs = useMemo(() => {
    const p = new URLSearchParams({ limit: '1000', status: status || STATUS_KEYS.join(',') });
    if (category) p.set('category', category);
    if (severity) p.set('severity', severity);
    if (debounced) p.set('q', debounced);
    return p.toString();
  }, [status, category, severity, debounced]);
  const { data, error, loading, reload } = useAsync(() => api<{ incidents: Incident[] }>(`/incidents?${qs}`), [qs]);
  const all = (data?.incidents ?? []).filter((i) => (source === 'demo' ? i.isDemo : source === 'real' ? !i.isDemo : true));
  const rows = all.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const filtered = Boolean(status || category || severity || debounced || source);

  const verify = async (i: Incident) => {
    setBusy(i.id);
    try {
      const d = await api<{ alertedUsers: number }>(`/admin/incidents/${i.id}/status`, { method: 'PATCH', body: { status: 'verified' } });
      toast('success', `Verified #${i.id}`, d.alertedUsers ? `${d.alertedUsers} nearby user${d.alertedUsers === 1 ? '' : 's'} alerted.` : undefined);
      reload();
    } catch (e) { toast('error', 'Could not verify', errMsg(e)); } finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader title="Incident management" description="Review, verify and track every report. Rejecting a report requires a reason, which is sent to the reporter." />
      <Card className="mb-4 p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
            <Input className="pl-9" placeholder="Search title, description or location" value={q} onChange={(e) => { setQ(e.target.value); set('q', e.target.value); }} />
          </div>
          <Select value={status} onChange={(e) => set('status', e.target.value)} aria-label="Status"><option value="">All statuses</option>{STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUSES[s].label}</option>)}</Select>
          <Select value={category} onChange={(e) => set('category', e.target.value)} aria-label="Category"><option value="">All categories</option>{CATEGORY_KEYS.map((c) => <option key={c} value={c}>{CATEGORIES[c].label}</option>)}</Select>
          <Select value={severity} onChange={(e) => set('severity', e.target.value)} aria-label="Severity"><option value="">All severities</option>{SEVERITY_KEYS.map((s) => <option key={s} value={s}>{SEVERITIES[s].label}</option>)}</Select>
          <Select value={source} onChange={(e) => set('source', e.target.value)} aria-label="Source"><option value="">Real + demo</option><option value="real">Citizen reports only</option><option value="demo">Demo data only</option></Select>
          <Button variant="ghost" disabled={!filtered} onClick={() => { setQ(''); setParams({}, { replace: true }); }} icon={<RotateCcw className="size-4" />}>Reset</Button>
        </div>
      </Card>

      {error && <ErrorState message={error} onRetry={reload} />}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-3 text-[13px] text-ink-300">
          <span>{loading ? 'Loading…' : `${all.length} incident${all.length === 1 ? '' : 's'}`}</span>
          {pages > 1 && (
            <span className="flex items-center gap-2">
              <button className="rounded-md p-1 hover:bg-ink-700 disabled:opacity-30" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></button>
              <span className="tabular">{page + 1} / {pages}</span>
              <button className="rounded-md p-1 hover:bg-ink-700 disabled:opacity-30" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="size-4" /></button>
            </span>
          )}
        </div>
        {loading ? <div className="space-y-2 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div> : rows.length === 0 ? (
          <EmptyState icon={<ClipboardList className="size-5" />} title={filtered ? 'No incidents match these filters' : 'No incidents yet'} body={filtered ? 'Try clearing a filter.' : 'Reports from citizens will appear here.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-[13px]">
              <thead><tr className="border-b border-ink-700 text-left text-xs text-ink-400">
                <th className="px-5 py-2.5 font-medium">Incident</th><th className="px-3 font-medium">Category</th><th className="px-3 font-medium">Severity</th><th className="px-3 font-medium">Status</th><th className="px-3 font-medium">Reported</th><th className="px-5 text-right font-medium">Actions</th>
              </tr></thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id} className="border-b border-ink-700/60 last:border-0 hover:bg-ink-800/40">
                    <td className="px-5 py-3">
                      <button onClick={() => setOpenId(i.id)} className="flex items-center gap-3 text-left">
                        <span className="size-11 shrink-0 overflow-hidden rounded-lg border border-ink-600 bg-ink-800">
                          {i.imageUrl ? <img src={i.imageUrl} alt="" className="size-full object-cover" loading="lazy" /> : <span className="flex size-full items-center justify-center text-ink-500"><ImageOff className="size-4" /></span>}
                        </span>
                        <span className="min-w-0">
                          <span className="block max-w-[22rem] truncate font-medium text-ink-50 hover:text-brand-300">#{i.id} · {i.title}</span>
                          <span className="block max-w-[22rem] truncate text-xs text-ink-400">{i.address || `${i.latitude.toFixed(4)}, ${i.longitude.toFixed(4)}`}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3"><CategoryChip category={i.category} size="sm" /></td>
                    <td className="px-3"><SeverityBadge severity={i.severity} /></td>
                    <td className="px-3"><div className="flex items-center gap-1"><StatusBadge status={i.status} />{i.isDemo && <DemoBadge />}</div></td>
                    <td className="px-3 whitespace-nowrap"><p className="text-ink-200">{i.reporterName}</p><p className="text-xs text-ink-400" title={dateTime(i.createdAt)}>{ago(i.createdAt)}</p></td>
                    <td className="px-5 text-right">
                      <div className="flex justify-end gap-1.5">
                        {i.status === 'pending' && <Button size="sm" variant="secondary" loading={busy === i.id} icon={<Check className="size-3.5" />} onClick={() => verify(i)}>Verify</Button>}
                        <Button size="sm" variant="ghost" onClick={() => setOpenId(i.id)}>Review</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => reload()} />
    </>
  );
}
