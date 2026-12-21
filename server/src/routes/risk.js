import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { listIncidents, ACTIVE_STATUSES } from '../services/incidents.js';
import { bboxAround, haversine } from '../services/geo.js';
import { tryGetWeather } from '../services/weather.js';
import { scoreRisk, RISK_METHOD, SEVERITY_POINTS, VERIFICATION_WEIGHT } from '../risk/engine.js';

const r = Router();
r.use(requireAuth);

const coords = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

async function areaRisk(center, radius) {
  const bbox = bboxAround(center, radius);
  const within = (i) => haversine(center, { lat: i.latitude, lng: i.longitude }) <= radius;
  const [active, history, weather] = await Promise.all([
    listIncidents({ statuses: ACTIVE_STATUSES, bbox, limit: 1000 }),
    listIncidents({ statuses: ['pending', 'verified', 'in_progress', 'resolved'], bbox, since: new Date(Date.now() - 365 * 86400000), limit: 1000 }),
    tryGetWeather(center.lat, center.lng),
  ]);
  const incidents = active.filter(within);
  const risk = scoreRisk({ incidents, historicalCount: history.filter(within).length, weather, context: 'area' });
  return { ...risk, location: { ...center, radiusM: radius }, incidents, weather: weather && { rainPast24h: weather.rainPast24h, rainNext24h: weather.rainNext24h, condition: weather.current.condition } };
}

r.get('/area', async (req, res) => {
  const q = coords.extend({ radius: z.coerce.number().min(250).max(20000).default(2000) }).parse(req.query);
  res.json({ risk: await areaRisk(q, q.radius) });
});

// Score ~1 km grid cells that currently have active hazards.
r.get('/hotspots', async (req, res) => {
  const q = coords.extend({ radius: z.coerce.number().min(1000).max(100000).default(30000) }).parse(req.query);
  const bbox = bboxAround(q, q.radius);
  const [active, history, weather] = await Promise.all([
    listIncidents({ statuses: ACTIVE_STATUSES, bbox, limit: 1000 }),
    listIncidents({ statuses: ['pending', 'verified', 'in_progress', 'resolved'], bbox, since: new Date(Date.now() - 365 * 86400000), limit: 1000 }),
    tryGetWeather(q.lat, q.lng),
  ]);
  const key = (i) => `${i.latitude.toFixed(2)},${i.longitude.toFixed(2)}`;
  const cells = new Map();
  for (const i of active) {
    const c = cells.get(key(i)) || { key: key(i), incidents: [], history: 0 };
    c.incidents.push(i);
    cells.set(key(i), c);
  }
  for (const h of history) if (cells.has(key(h))) cells.get(key(h)).history++;
  const hotspots = [...cells.values()].map((c) => {
    const risk = scoreRisk({ incidents: c.incidents, historicalCount: c.history, weather, context: 'area' });
    const lead = [...c.incidents].sort((a, b) => SEVERITY_POINTS[b.severity] - SEVERITY_POINTS[a.severity])[0];
    return {
      key: c.key,
      label: lead.address || lead.title,
      lat: c.incidents.reduce((s, i) => s + i.latitude, 0) / c.incidents.length,
      lng: c.incidents.reduce((s, i) => s + i.longitude, 0) / c.incidents.length,
      activeCount: c.incidents.length,
      historicalCount: c.history,
      categories: [...new Set(c.incidents.map((i) => i.category))],
      score: risk.score, category: risk.category, factors: risk.factors, updatedAt: risk.updatedAt,
    };
  }).sort((a, b) => b.score - a.score);
  res.json({ hotspots, method: RISK_METHOD, weatherIncluded: Boolean(weather) });
});

r.get('/method', (_req, res) => {
  res.json({
    method: RISK_METHOD,
    bands: [{ category: 'low', min: 0, max: 24 }, { category: 'moderate', min: 25, max: 49 }, { category: 'high', min: 50, max: 74 }, { category: 'critical', min: 75, max: 100 }],
    severityPoints: SEVERITY_POINTS, verificationWeight: VERIFICATION_WEIGHT,
    factors: [
      { key: 'hazards', max: 55, rule: 'Sum of severity points for each active hazard. Unverified reports count 50%. For routes, hazards 75–300 m from the line count 50%.' },
      { key: 'density', max: 10, rule: '+5 for 3 or more active reports, +10 for 6 or more.' },
      { key: 'rainfall', max: 20, rule: 'Larger of past-24 h and next-24 h rainfall: ≥2.5 mm +3, ≥15.6 mm +8, ≥35.5 mm +14, ≥64.5 mm +20; +4 (capped) if flood/landslide hazards are present.' },
      { key: 'history', max: 15, rule: '1.5 points per non-rejected incident in the past 12 months, including resolved.' },
    ],
  });
});

export default r;
export { areaRisk };
