import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, one } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { publicUser, passwordSchema } from './auth.js';

const r = Router();
r.use(requireAuth);

r.get('/me', async (req, res) => {
  const user = await one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const [stats] = await query(
    `SELECT COUNT(*) AS total,
       SUM(status = 'pending') AS pending, SUM(status IN ('verified','in_progress')) AS active,
       SUM(status = 'resolved') AS resolved, SUM(status = 'rejected') AS rejected
     FROM incidents WHERE user_id = ?`, [req.user.id]);
  const [routes] = await query('SELECT COUNT(*) AS n FROM route_search_history WHERE user_id = ?', [req.user.id]);
  res.json({ user: publicUser(user), stats: { ...Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Number(v || 0)])), routeSearches: routes.n } });
});

r.patch('/me', async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2, 'Enter your full name').max(100),
    phone: z.string().trim().max(20).regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only').optional().nullable(),
    city: z.string().trim().max(100).optional().nullable(),
  }).parse(req.body);
  await query('UPDATE users SET name = ?, phone = ?, city = ? WHERE id = ?', [body.name, body.phone || null, body.city || null, req.user.id]);
  const user = await one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ user: publicUser(user) });
});

r.post('/me/password', async (req, res) => {
  const body = z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: passwordSchema }).parse(req.body);
  if (req.user.is_demo) throw new HttpError(403, 'The demo account password cannot be changed, so it keeps working for everyone.');
  const user = await one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(body.currentPassword, user.password_hash))) throw new HttpError(400, 'Current password is incorrect', { field: 'currentPassword' });
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(body.newPassword, 12), req.user.id]);
  res.json({ ok: true });
});

// ---- Saved locations ----
const loc = z.object({
  label: z.string().trim().min(1, 'Give this place a name').max(60),
  address: z.string().trim().max(255).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

r.get('/me/locations', async (req, res) => {
  const rows = await query('SELECT id, label, address, latitude, longitude, created_at AS createdAt FROM saved_locations WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
  res.json({ locations: rows });
});

r.post('/me/locations', async (req, res) => {
  const body = loc.parse(req.body);
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM saved_locations WHERE user_id = ?', [req.user.id]);
  if (n >= 20) throw new HttpError(400, 'You can save up to 20 locations');
  const result = await query('INSERT INTO saved_locations (user_id, label, address, latitude, longitude) VALUES (?, ?, ?, ?, ?)', [req.user.id, body.label, body.address || null, body.latitude, body.longitude]);
  res.status(201).json({ location: { id: result.insertId, ...body } });
});

r.delete('/me/locations/:id', async (req, res) => {
  const result = await query('DELETE FROM saved_locations WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Location not found');
  res.json({ ok: true });
});

export default r;
