import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getWeather } from '../services/weather.js';
import { query } from '../db/pool.js';

const r = Router();
r.use(requireAuth);

r.get('/', async (req, res) => {
  const q = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }).parse(req.query);
  try {
    res.json({ weather: await getWeather(q.lat, q.lng) });
  } catch (err) {
    res.status(503).json({ error: err.message || 'Weather data unavailable', weather: null });
  }
});

// Stored snapshots near a point (what Rakshak has actually observed).
r.get('/history', async (req, res) => {
  const q = z.object({ lat: z.coerce.number(), lng: z.coerce.number() }).parse(req.query);
  const rows = await query(
    `SELECT fetched_at AS fetchedAt, temperature_c AS temperature, rain_past_24h_mm AS rainPast24h, rain_next_24h_mm AS rainNext24h, humidity_pct AS humidity
     FROM weather_records WHERE ABS(latitude - ?) < 0.05 AND ABS(longitude - ?) < 0.05 ORDER BY fetched_at DESC LIMIT 48`, [q.lat, q.lng]);
  res.json({ records: rows.reverse() });
});

export default r;
