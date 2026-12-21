import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { fetchJson } from '../services/external.js';
import { HttpError } from '../middleware/error.js';

const r = Router();
r.use(requireAuth);

function photonLabel(p) {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const parts = [p.name, street && street !== p.name ? street : null, p.district, p.city || p.county, p.state, p.country];
  const uniq = [];
  for (const x of parts) if (x && !uniq.includes(x)) uniq.push(x);
  return { primary: uniq[0] || 'Unnamed place', secondary: uniq.slice(1).join(', ') };
}

// Search-as-you-type uses Photon (built for autocomplete). Nominatim's policy
// forbids autocomplete, so it is only used as a throttled fallback for full searches.
r.get('/search', async (req, res) => {
  const q = z.object({ q: z.string().trim().min(2).max(200), lat: z.coerce.number().optional(), lng: z.coerce.number().optional() }).parse(req.query);
  const params = new URLSearchParams({ q: q.q, limit: '10', lang: 'en' });
  if (q.lat != null && q.lng != null) { params.set('lat', q.lat.toFixed(3)); params.set('lon', q.lng.toFixed(3)); }
  try {
    const { body } = await fetchJson(`${config.services.photon}/api/?${params}`, { ttlMs: 60 * 60_000, service: 'Photon geocoder', timeoutMs: 8000 });
    // Transit lines and similar long relations are not useful as a destination point.
    const results = (body.features || []).filter((f) => !['route', 'public_transport'].includes(f.properties.osm_key)).slice(0, 6).map((f) => {
      const { primary, secondary } = photonLabel(f.properties);
      return { id: `${f.properties.osm_type}${f.properties.osm_id}`, name: primary, detail: secondary, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], type: f.properties.osm_value };
    });
    return res.json({ results, provider: 'Photon (OpenStreetMap data)' });
  } catch {
    const np = new URLSearchParams({ q: q.q, format: 'jsonv2', limit: '6', addressdetails: '0' });
    const { body } = await fetchJson(`${config.services.nominatim}/search?${np}`, { ttlMs: 60 * 60_000, minIntervalMs: 1100, service: 'Nominatim geocoder' });
    const results = (Array.isArray(body) ? body : []).map((p) => {
      const [name, ...rest] = p.display_name.split(', ');
      return { id: `${p.osm_type}${p.osm_id}`, name, detail: rest.join(', '), lat: Number(p.lat), lng: Number(p.lon), type: p.type };
    });
    return res.json({ results, provider: 'Nominatim (OpenStreetMap data)' });
  }
});

r.get('/reverse', async (req, res) => {
  const q = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }).parse(req.query);
  const params = new URLSearchParams({ lat: q.lat.toFixed(5), lon: q.lng.toFixed(5), format: 'jsonv2', zoom: '17' });
  const { body, status } = await fetchJson(`${config.services.nominatim}/reverse?${params}`, { ttlMs: 24 * 60 * 60_000, minIntervalMs: 1100, service: 'Nominatim geocoder' });
  if (status >= 400 || body.error) throw new HttpError(404, 'No address found for this point');
  const a = body.address || {};
  const short = [a.road, a.neighbourhood || a.suburb, a.city || a.town || a.village || a.county].filter(Boolean).join(', ');
  res.json({ address: short || body.display_name, fullAddress: body.display_name, lat: q.lat, lng: q.lng });
});

export default r;
