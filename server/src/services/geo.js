// Geometry helpers. Distances in metres; coordinates as { lat, lng }.
const R = 6371000;
const toRad = (d) => (d * Math.PI) / 180;

export function haversine(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Distance from point p to segment a-b using a local equirectangular projection
// (accurate to well under 1% at the few-kilometre scale we care about).
function pointToSegment(p, a, b) {
  const kx = Math.cos(toRad(p.lat)) * R * (Math.PI / 180);
  const ky = R * (Math.PI / 180);
  const ax = (a.lng - p.lng) * kx, ay = (a.lat - p.lat) * ky;
  const bx = (b.lng - p.lng) * kx, by = (b.lat - p.lat) * ky;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : -(ax * dx + ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return { distance: Math.hypot(cx, cy), t };
}

// coords: array of [lng, lat] (GeoJSON order). Returns nearest distance, the
// segment index and the distance travelled along the line to that point.
export function nearestOnLine(p, coords) {
  let best = { distance: Infinity, index: 0, along: 0 };
  let travelled = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = { lng: coords[i][0], lat: coords[i][1] };
    const b = { lng: coords[i + 1][0], lat: coords[i + 1][1] };
    const segLen = haversine(a, b);
    const { distance, t } = pointToSegment(p, a, b);
    if (distance < best.distance) best = { distance, index: i, along: travelled + t * segLen };
    travelled += segLen;
  }
  return best;
}

export function bboxAround({ lat, lng }, radiusM) {
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos(toRad(lat)) || 1);
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}

export function lineBbox(coords, padM = 0) {
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const [lng, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const padLat = padM / 111320;
  const padLng = padM / (111320 * Math.cos(toRad((minLat + maxLat) / 2)));
  return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
}
