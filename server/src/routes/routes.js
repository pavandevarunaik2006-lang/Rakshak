import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { fetchJson } from '../services/external.js';
import { listIncidents, ACTIVE_STATUSES } from '../services/incidents.js';
import { nearestOnLine, lineBbox, haversine } from '../services/geo.js';
import { tryGetWeather } from '../services/weather.js';
import { scoreRisk } from '../risk/engine.js';
import { notify, CATEGORY_LABEL } from '../services/notify.js';

const r = Router();
r.use(requireAuth);

const ON_ROUTE_M = 75;
const NEAR_ROUTE_M = 300;

function instruction(step) {
  const m = step.maneuver;
  const road = step.name || step.ref || '';
  const onto = road ? ` onto ${road}` : '';
  const mod = m.modifier ? m.modifier.replace('slight ', 'slight ').replace('sharp ', 'sharp ') : '';
  switch (m.type) {
    case 'depart': return `Head ${bearing(m.bearing_after)}${road ? ` on ${road}` : ''}`;
    case 'arrive': return 'Arrive at your destination';
    case 'turn': return `Turn ${mod}${onto}`;
    case 'new name': return `Continue${onto}`;
    case 'continue': return `Continue ${mod === 'straight' ? 'straight' : mod}${onto}`.replace(/\s+/g, ' ');
    case 'merge': return `Merge ${mod}${onto}`;
    case 'on ramp': return `Take the ramp ${mod}${onto}`;
    case 'off ramp': return `Take the exit ${mod}${onto}`;
    case 'fork': return `Keep ${mod} at the fork${onto}`;
    case 'end of road': return `At the end of the road, turn ${mod}${onto}`;
    case 'roundabout': case 'rotary': return `At the roundabout, take exit ${m.exit || ''}${onto}`.replace(/\s+/g, ' ');
    case 'exit roundabout': case 'exit rotary': return `Exit the roundabout${onto}`;
    default: return `${m.type[0].toUpperCase()}${m.type.slice(1)} ${mod}${onto}`.replace(/\s+/g, ' ');
  }
}
function bearing(b = 0) {
  return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(b / 45) % 8];
}

const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), label: z.string().trim().min(1).max(255) });

r.post('/plan', async (req, res) => {
  const body = z.object({ origin: point, destination: point }).parse(req.body);
  const { origin, destination } = body;
  if (haversine(origin, destination) < 30) throw new HttpError(400, 'Start and destination are the same place');
  if (haversine(origin, destination) > 1_000_000) throw new HttpError(400, 'Routes longer than 1,000 km are not supported');

  const coords = `${origin.lng.toFixed(6)},${origin.lat.toFixed(6)};${destination.lng.toFixed(6)},${destination.lat.toFixed(6)}`;
  const url = `${config.services.osrm}/route/v1/driving/${coords}?alternatives=3&steps=true&geometries=geojson&overview=full`;
  const { body: osrm } = await fetchJson(url, { ttlMs: 5 * 60_000, minIntervalMs: 1100, timeoutMs: 20_000, service: 'OSRM routing service' });
  if (osrm.code !== 'Ok' || !osrm.routes?.length) {
    throw new HttpError(422, osrm.code === 'NoRoute' ? 'No drivable road route was found between these places' : osrm.message || 'Routing failed for these places');
  }

  // Load incidents once for the bounding box that covers every candidate route.
  const allCoords = osrm.routes.flatMap((rt) => rt.geometry.coordinates);
  const bbox = lineBbox(allCoords, NEAR_ROUTE_M);
  const [active, history] = await Promise.all([
    listIncidents({ statuses: ACTIVE_STATUSES, bbox, limit: 1000 }),
    listIncidents({ statuses: ['pending', 'verified', 'in_progress', 'resolved'], bbox, since: new Date(Date.now() - 365 * 86400000), limit: 1000 }),
  ]);
  const mid = allCoords[Math.floor(allCoords.length / 2)];
  const weather = await tryGetWeather(mid[1], mid[0]);

  const routes = osrm.routes.map((rt, idx) => {
    const line = rt.geometry.coordinates;
    const steps = rt.legs.flatMap((l) => l.steps);
    const stepStarts = [];
    let acc = 0;
    for (const s of steps) { stepStarts.push(acc); acc += s.distance; }
    const roadAt = (along) => {
      let i = 0;
      while (i + 1 < stepStarts.length && stepStarts[i + 1] <= along) i++;
      return steps[i]?.name || steps[i]?.ref || 'Unnamed road';
    };

    const hazards = [];
    for (const inc of active) {
      const near = nearestOnLine({ lat: inc.latitude, lng: inc.longitude }, line);
      if (near.distance > NEAR_ROUTE_M) continue;
      hazards.push({
        ...inc,
        distanceFromRouteM: Math.round(near.distance),
        alongRouteM: Math.round(near.along),
        proximity: near.distance <= ON_ROUTE_M ? 'on' : 'near',
        road: roadAt(near.along),
      });
    }
    hazards.sort((a, b) => a.alongRouteM - b.alongRouteM);
    const historicalCount = history.filter((h) => nearestOnLine({ lat: h.latitude, lng: h.longitude }, line).distance <= NEAR_ROUTE_M).length;
    const risk = scoreRisk({ incidents: hazards, historicalCount, weather, context: 'route' });

    const segMap = new Map();
    for (const h of hazards) {
      const seg = segMap.get(h.road) || { road: h.road, fromM: h.alongRouteM, toM: h.alongRouteM, hazards: 0, worst: 'low' };
      seg.fromM = Math.min(seg.fromM, h.alongRouteM);
      seg.toM = Math.max(seg.toM, h.alongRouteM);
      seg.hazards++;
      if (['low', 'moderate', 'high', 'critical'].indexOf(h.severity) > ['low', 'moderate', 'high', 'critical'].indexOf(seg.worst)) seg.worst = h.severity;
      segMap.set(h.road, seg);
    }

    return {
      index: idx,
      summary: rt.legs.map((l) => l.summary).filter(Boolean).join(' → ') || `Route ${idx + 1}`,
      distanceM: Math.round(rt.distance),
      durationS: Math.round(rt.duration),
      geometry: line,
      steps: steps.map((s) => ({ instruction: instruction(s), distanceM: Math.round(s.distance), durationS: Math.round(s.duration), road: s.name || s.ref || '', location: s.maneuver.location, type: s.maneuver.type })),
      hazards,
      affectedSegments: [...segMap.values()],
      counts: {
        total: hazards.length,
        onRoute: hazards.filter((h) => h.proximity === 'on').length,
        verified: hazards.filter((h) => h.status !== 'pending').length,
        unverified: hazards.filter((h) => h.status === 'pending').length,
        critical: hazards.filter((h) => h.severity === 'critical').length,
      },
      risk,
    };
  });

  const fastest = routes.reduce((a, b) => (b.durationS < a.durationS ? b : a));
  const recommended = routes.reduce((a, b) => (b.risk.score < a.risk.score || (b.risk.score === a.risk.score && b.durationS < a.durationS) ? b : a));
  routes.forEach((rt) => { rt.isFastest = rt === fastest; rt.isRecommended = rt === recommended; });

  await query(
    `INSERT INTO route_search_history (user_id, origin_label, origin_lat, origin_lng, dest_label, dest_lat, dest_lng, distance_m, duration_s, risk_score, hazard_count, route_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, origin.label.slice(0, 255), origin.lat, origin.lng, destination.label.slice(0, 255), destination.lat, destination.lng,
      recommended.distanceM, recommended.durationS, recommended.risk.score, recommended.counts.total, routes.length],
  );

  const worst = routes.find((rt) => rt.isRecommended);
  if (worst.risk.score >= 50 || worst.counts.critical > 0) {
    const top = worst.hazards.find((h) => h.severity === 'critical') || worst.hazards[0];
    await notify(req.user.id, 'route_warning', `Hazards on your route to ${destination.label.split(',')[0]}`,
      `${worst.counts.total} reported hazard${worst.counts.total === 1 ? '' : 's'} (risk ${worst.risk.score}/100)${top ? `, including ${CATEGORY_LABEL[top.category].toLowerCase()} on ${top.road}` : ''}.`, top?.id || null);
  }

  res.json({
    origin, destination, routes,
    alternativesAvailable: routes.length > 1,
    weather: weather ? { rainPast24h: weather.rainPast24h, rainNext24h: weather.rainNext24h, condition: weather.current.condition, temperature: weather.current.temperature } : null,
    provider: 'OSRM (OpenStreetMap data)',
    disclaimer: 'Risk is based on citizen reports and weather data. A route with no reports is not guaranteed to be safe.',
  });
});

r.get('/history', async (req, res) => {
  const rows = await query(
    `SELECT id, origin_label AS originLabel, origin_lat AS originLat, origin_lng AS originLng, dest_label AS destLabel, dest_lat AS destLat, dest_lng AS destLng,
       distance_m AS distanceM, duration_s AS durationS, risk_score AS riskScore, hazard_count AS hazardCount, route_count AS routeCount, created_at AS createdAt
     FROM route_search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`, [req.user.id]);
  res.json({ history: rows });
});

r.delete('/history', async (req, res) => {
  await query('DELETE FROM route_search_history WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
});

export default r;
