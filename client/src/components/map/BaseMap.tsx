import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { Layers } from 'lucide-react';
import { cx } from '../ui';

const LAYERS = {
  // OpenStreetMap tiles darkened with a CSS filter (no API key needed).
  dark: { label: 'Dark', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', subdomains: 'abc', className: 'rk-dark-tiles' },
  streets: { label: 'Streets', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', subdomains: 'abc', className: '' },
} as const;
type LayerKey = keyof typeof LAYERS;

export function BaseMap({ center, zoom = 12, children, className, layerControl = true, interactive = true }: {
  center: [number, number]; zoom?: number; children?: ReactNode; className?: string; layerControl?: boolean; interactive?: boolean;
}) {
  const [layer, setLayer] = useState<LayerKey>(() => (localStorage.getItem('rakshak.layer') as LayerKey) || 'dark');
  const l = LAYERS[layer] || LAYERS.dark;
  return (
    <div className={cx('relative isolate overflow-hidden', className)}>
      <MapContainer center={center} zoom={zoom} zoomControl={false} className="h-full w-full" scrollWheelZoom={interactive} dragging={interactive}
        doubleClickZoom={interactive} touchZoom={interactive} keyboard={interactive} attributionControl worldCopyJump>
        <TileLayer key={layer} url={l.url} attribution={l.attribution} subdomains={l.subdomains} className={l.className} maxZoom={19} />
        {interactive && <ZoomControl />}
        {children}
      </MapContainer>
      {layerControl && (
        <button onClick={() => { const n = layer === 'dark' ? 'streets' : 'dark'; setLayer(n); localStorage.setItem('rakshak.layer', n); }}
          className="absolute right-3 bottom-8 z-[500] flex items-center gap-1.5 rounded-lg border border-ink-600 bg-ink-800/95 px-2.5 py-1.5 text-xs font-medium text-ink-100 shadow-lg backdrop-blur hover:bg-ink-700"
          aria-label={`Switch to ${layer === 'dark' ? 'street' : 'dark'} map`}>
          <Layers className="size-3.5" /> {layer === 'dark' ? 'Streets' : 'Dark'}
        </button>
      )}
    </div>
  );
}

function ZoomControl() {
  const map = useMap();
  useEffect(() => {
    const z = L.control.zoom({ position: 'bottomright' });
    z.addTo(map);
    return () => { z.remove(); };
  }, [map]);
  return null;
}

/** Smoothly moves the map when `center` changes. */
export function FlyTo({ center, zoom }: { center: [number, number] | null; zoom?: number }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    // The map is already created at its initial centre; only fly on later changes.
    if (first.current) { first.current = false; if (center && map.getCenter().distanceTo(center) < 50) return; }
    if (center) map.flyTo(center, zoom ?? Math.max(map.getZoom(), 14), { duration: 0.8 });
  }, [center?.[0], center?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function FitBounds({ points, padding = 48, deps }: { points: [number, number][]; padding?: number; deps: unknown }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) { map.flyTo(points[0]!, 15, { duration: 0.6 }); return; }
    map.flyToBounds(L.latLngBounds(points), { padding: [padding, padding], duration: 0.7 });
  }, [deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function MapClick({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

export function BoundsWatcher({ onChange }: { onChange: (b: L.LatLngBounds) => void }) {
  const map = useMapEvents({ moveend: () => onChange(map.getBounds()) });
  useEffect(() => { onChange(map.getBounds()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Leaflet needs a nudge when its container changes size (sidebars, tabs). */
export function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}
