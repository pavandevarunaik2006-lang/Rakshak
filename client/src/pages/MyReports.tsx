import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, ImageOff, MapPin, Plus, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Incident, Status } from '../lib/types';
import { STATUSES } from '../lib/constants';
import { ago, dateTime } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { Button, Card, CategoryChip, EmptyState, ErrorState, PageHeader, Segmented, SeverityBadge, Skeleton, StatusBadge, cx } from '../components/ui';
import { IncidentDetailModal } from '../components/IncidentDetail';

const FLOW: Status[] = ['pending', 'verified', 'in_progress', 'resolved'];

function Tracker({ status }: { status: Status }) {
  if (status === 'rejected') {
    return <p className="flex items-center gap-1.5 text-xs text-ink-300"><span className="flex size-4 items-center justify-center rounded-full bg-ink-600"><X className="size-2.5" /></span> Not accepted by an administrator — open the report to see why.</p>;
  }
  const at = FLOW.indexOf(status);
  return (
    <ol className="flex items-center gap-1" aria-label={`Progress: ${STATUSES[status].label}`}>
      {FLOW.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-1">
          <span className={cx('flex size-4 shrink-0 items-center justify-center rounded-full text-[9px]', i <= at ? 'bg-brand-500 text-white' : 'border border-ink-500 text-transparent')}>
            {i <= at && <Check className="size-2.5" strokeWidth={3} />}
          </span>
          <span className={cx('hidden truncate text-[11px] sm:block', i <= at ? 'text-ink-100' : 'text-ink-400')}>{s === 'pending' ? 'Submitted' : STATUSES[s].label}</span>
          {i < FLOW.length - 1 && <span className={cx('h-px min-w-3 flex-1', i < at ? 'bg-brand-500' : 'bg-ink-600')} />}
        </li>
      ))}
    </ol>
  );
}

export default function MyReports() {
  const { data, error, loading, reload } = useAsync(() => api<{ incidents: Incident[] }>('/incidents/mine'), []);
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved' | 'rejected'>('all');
  const [openId, setOpenId] = useState<number | null>(null);
  const items = data?.incidents ?? [];
  const counts = useMemo(() => ({
    all: items.length,
    open: items.filter((i) => ['pending', 'verified', 'in_progress'].includes(i.status)).length,
    resolved: items.filter((i) => i.status === 'resolved').length,
    rejected: items.filter((i) => i.status === 'rejected').length,
  }), [items]);
  const shown = items.filter((i) => filter === 'all' || (filter === 'open' ? ['pending', 'verified', 'in_progress'].includes(i.status) : i.status === filter));

  return (
    <>
      <PageHeader title="My reports" description="Track every hazard you've reported and see what administrators have done about it."
        actions={<Link to="/report"><Button icon={<Plus className="size-4" />}>New report</Button></Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: 'Total', v: counts.all, c: 'text-ink-50' },
          { k: 'Open', v: counts.open, c: 'text-sky-300' },
          { k: 'Resolved', v: counts.resolved, c: 'text-risk-low' },
          { k: 'Rejected', v: counts.rejected, c: 'text-ink-300' },
        ].map((s) => (
          <Card key={s.k} className="px-4 py-3.5">
            {loading ? <Skeleton className="h-7 w-10" /> : <p className={`text-2xl font-semibold tabular ${s.c}`}>{s.v}</p>}
            <p className="text-xs text-ink-300">{s.k}</p>
          </Card>
        ))}
      </div>
      <div className="mb-4 overflow-x-auto">
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'all', label: `All (${counts.all})` }, { value: 'open', label: `Open (${counts.open})` },
          { value: 'resolved', label: `Resolved (${counts.resolved})` }, { value: 'rejected', label: `Rejected (${counts.rejected})` },
        ]} />
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
      {!loading && !error && shown.length === 0 && (
        <Card>
          <EmptyState icon={<ClipboardList className="size-5" />} title={items.length ? 'Nothing in this view' : "You haven't reported anything yet"}
            body={items.length ? 'Try another filter.' : 'Seen a flooded road, a fallen tree or a dangerous pothole? Report it so others can avoid it.'}
            action={!items.length && <Link to="/report"><Button>Report a hazard</Button></Link>} />
        </Card>
      )}
      <ul className="space-y-3">
        {shown.map((i) => (
          <li key={i.id}>
            <button onClick={() => setOpenId(i.id)} className="card flex w-full gap-4 p-4 text-left transition-colors hover:border-ink-500">
              <div className="hidden size-20 shrink-0 overflow-hidden rounded-lg border border-ink-600 bg-ink-800 sm:block">
                {i.imageUrl ? <img src={i.imageUrl} alt="" className="size-full object-cover" loading="lazy" /> : <div className="flex size-full items-center justify-center text-ink-500"><ImageOff className="size-5" /></div>}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-medium text-ink-50">{i.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-400"><MapPin className="size-3 shrink-0" />{i.address || `${i.latitude.toFixed(4)}, ${i.longitude.toFixed(4)}`}</p>
                  </div>
                  <div className="flex gap-1.5"><SeverityBadge severity={i.severity} /><StatusBadge status={i.status} /></div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-300">
                  <CategoryChip category={i.category} size="sm" />
                  <span>Reported {dateTime(i.createdAt)}</span>
                  <span>Last update {ago(i.updatedAt)}</span>
                </div>
                <Tracker status={i.status} />
              </div>
            </button>
          </li>
        ))}
      </ul>
      <IncidentDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => reload()} />
    </>
  );
}
