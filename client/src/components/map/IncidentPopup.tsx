import { CalendarClock, ImageOff, MapPin } from 'lucide-react';
import type { Incident } from '../../lib/types';
import { CategoryChip, DemoBadge, SeverityBadge, StatusBadge } from '../ui';
import { coords, dateTime } from '../../lib/format';

export function IncidentPopup({ incident: i, onOpen }: { incident: Incident; onOpen?: (id: number) => void }) {
  return (
    <div className="overflow-hidden rounded-xl">
      {i.imageUrl ? (
        <img src={i.imageUrl} alt={i.title} className="h-32 w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-14 items-center gap-2 bg-ink-750 px-4 text-xs text-ink-400"><ImageOff className="size-3.5" /> No photo provided</div>
      )}
      <div className="space-y-2.5 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={i.severity} />
          <StatusBadge status={i.status} />
          {i.isDemo && <DemoBadge />}
        </div>
        <p className="text-[14px] leading-snug font-semibold text-ink-50">{i.title}</p>
        <CategoryChip category={i.category} size="sm" />
        <p className="line-clamp-3 text-[12.5px] leading-relaxed text-ink-200">{i.description}</p>
        <div className="space-y-1 text-[11.5px] text-ink-300">
          <p className="flex items-start gap-1.5"><MapPin className="mt-px size-3 shrink-0" /><span>{i.address ? `${i.address} · ` : ''}<span className="tabular">{coords(i.latitude, i.longitude)}</span></span></p>
          <p className="flex items-center gap-1.5"><CalendarClock className="size-3 shrink-0" />{dateTime(i.occurredAt)}</p>
        </div>
        {onOpen && (
          <button onClick={() => onOpen(i.id)} className="w-full rounded-lg bg-ink-700 py-1.5 text-xs font-medium text-ink-50 hover:bg-ink-600">View full details</button>
        )}
      </div>
    </div>
  );
}
