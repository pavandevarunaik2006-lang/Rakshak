import { useState } from 'react';
import { MapPin, Crosshair, Pencil } from 'lucide-react';
import { useLocationCtx } from '../context/LocationContext';
import { useToast } from '../context/ToastContext';
import { LocationSearch } from './map/LocationSearch';
import { Button } from './ui';

/** Shows the active area and lets the user change it (search or GPS). */
export function PlaceBar({ hint }: { hint?: string }) {
  const { place, setPlace, locate, locating, isDefault } = useLocationCtx();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  return (
    <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
      {editing ? (
        <LocationSearch className="flex-1" value={null} autoFocus allowCurrent bias={place}
          onSelect={(p) => { if (p) { setPlace(p); setEditing(false); } }} placeholder="Search for a city, area or landmark" />
      ) : (
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400"><MapPin className="size-4.5" /></span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-50">{place.name}</p>
            <p className="truncate text-xs text-ink-300">{isDefault ? 'Default area — share your location or search to personalise' : place.detail || `${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}`}{hint ? ` · ${hint}` : ''}</p>
          </div>
        </div>
      )}
      <div className="flex shrink-0 gap-2">
        {editing ? <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button> : (
          <>
            <Button variant="secondary" size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>Change area</Button>
            <Button variant="secondary" size="sm" loading={locating} icon={<Crosshair className="size-3.5" />}
              onClick={async () => { const p = await locate(); if (!p) toast('error', 'Location unavailable', 'Allow location access in your browser, or search for a place.'); }}>
              Use my location
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
