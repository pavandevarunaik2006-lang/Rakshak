import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { getIncident } from '../services/incidents.js';
import { notify, notifyNearbySaved, STATUS_LABEL } from '../services/notify.js';

const r = Router();
r.use(requireAuth, requireRole('admin'));

const TRANSITIONS = {
  pending: ['verified', 'rejected', 'in_progress', 'resolved'],
  verified: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['resolved', 'verified'],
  resolved: ['in_progress', 'verified'],
  rejected: ['pending', 'verified'],
};

r.patch('/incidents/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const body = z.object({
    status: z.enum(['pending', 'verified', 'in_progress', 'resolved', 'rejected']),
    note: z.string().trim().max(500).optional(),
  }).parse(req.body);
  const inc = await one('SELECT * FROM incidents WHERE id = ?', [id]);
  if (!inc) throw new HttpError(404, 'Incident not found');
  if (inc.status === body.status) throw new HttpError(400, `Incident is already ${STATUS_LABEL[body.status].toLowerCase()}`);
  if (!TRANSITIONS[inc.status].includes(body.status)) throw new HttpError(400, `Cannot move from ${STATUS_LABEL[inc.status]} to ${STATUS_LABEL[body.status]}`);
  if (body.status === 'rejected' && !body.note) throw new HttpError(400, 'Add a short reason when rejecting a report', { field: 'note' });

  const sets = ['status = ?'];
  const params = [body.status];
  if (body.status === 'verified' && !inc.verified_at) { sets.push('verified_at = UTC_TIMESTAMP(), verified_by = ?'); params.push(req.user.id); }
  if (body.status === 'resolved') sets.push('resolved_at = UTC_TIMESTAMP()');
  else sets.push('resolved_at = NULL');
  await query(`UPDATE incidents SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  await query('INSERT INTO incident_updates (incident_id, user_id, old_status, new_status, note) VALUES (?, ?, ?, ?, ?)', [id, req.user.id, inc.status, body.status, body.note || null]);

  if (inc.user_id && inc.user_id !== req.user.id) {
    await notify(inc.user_id, 'status_change', `Your report is now ${STATUS_LABEL[body.status].toLowerCase()}`,
      `"${inc.title}"${body.note ? ` — ${body.note}` : ''}`, id);
  }
  let alerted = 0;
  if (body.status === 'verified' && inc.status !== 'in_progress') alerted = await notifyNearbySaved({ ...inc, latitude: Number(inc.latitude), longitude: Number(inc.longitude) });
  res.json({ incident: await getIncident(id), alertedUsers: alerted });
});

r.get('/stats', async (_req, res) => {
  const monthly = await query(
    `SELECT DATE_FORMAT(occurred_at, '%Y-%m') AS month, COUNT(*) AS reported, SUM(status = 'resolved') AS resolved, SUM(status = 'rejected') AS rejected
     FROM incidents WHERE occurred_at >= DATE_FORMAT(UTC_DATE() - INTERVAL 11 MONTH, '%Y-%m-01') GROUP BY month ORDER BY month`);
  const [res1] = await query(
    `SELECT AVG(TIMESTAMPDIFF(MINUTE, occurred_at, resolved_at)) / 60 AS avgHours, COUNT(*) AS n FROM incidents WHERE status = 'resolved' AND resolved_at IS NOT NULL`);
  const [res2] = await query(
    `SELECT AVG(TIMESTAMPDIFF(MINUTE, created_at, verified_at)) / 60 AS avgHours FROM incidents WHERE verified_at IS NOT NULL AND is_demo = 0`);
  const byCategory = await query(
    `SELECT category, SUM(status IN ('pending','verified','in_progress')) AS open, SUM(status = 'resolved') AS resolved FROM incidents GROUP BY category`);
  const [queue] = await query(`SELECT COUNT(*) AS pending, SUM(severity IN ('high','critical')) AS urgent FROM incidents WHERE status = 'pending'`);
  const [u] = await query(`SELECT COUNT(*) AS users, SUM(role = 'admin') AS admins, SUM(created_at > UTC_TIMESTAMP() - INTERVAL 30 DAY) AS newUsers FROM users`);
  const reporters = await query(
    `SELECT u.id, u.name, COUNT(i.id) AS reports, SUM(i.status IN ('verified','in_progress','resolved')) AS confirmed
     FROM users u JOIN incidents i ON i.user_id = u.id GROUP BY u.id ORDER BY reports DESC LIMIT 5`);
  // Fill 12-month axis.
  const map = new Map(monthly.map((m) => [m.month, m]));
  const months = [];
  const d = new Date();
  d.setUTCDate(1);
  for (let i = 11; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    const row = map.get(m);
    months.push({ month: m, reported: Number(row?.reported || 0), resolved: Number(row?.resolved || 0), rejected: Number(row?.rejected || 0) });
  }
  res.json({
    monthly: months,
    resolution: { avgHours: res1.avgHours == null ? null : Number(res1.avgHours), resolvedCount: Number(res1.n) },
    verification: { avgHours: res2.avgHours == null ? null : Number(res2.avgHours) },
    byCategory: byCategory.map((c) => ({ category: c.category, open: Number(c.open || 0), resolved: Number(c.resolved || 0) })),
    queue: { pending: Number(queue.pending || 0), urgent: Number(queue.urgent || 0) },
    users: { total: Number(u.users), admins: Number(u.admins || 0), newLast30d: Number(u.newUsers || 0) },
    topReporters: reporters.map((x) => ({ id: x.id, name: x.name, reports: Number(x.reports), confirmed: Number(x.confirmed || 0) })),
  });
});

r.get('/users', async (req, res) => {
  const q = z.object({ q: z.string().trim().max(100).optional() }).parse(req.query);
  const like = `%${q.q || ''}%`;
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.role, u.is_active AS isActive, u.is_demo AS isDemo, u.city, u.created_at AS createdAt, u.last_login_at AS lastLoginAt,
       COUNT(i.id) AS reports
     FROM users u LEFT JOIN incidents i ON i.user_id = u.id
     WHERE u.name LIKE ? OR u.email LIKE ? GROUP BY u.id ORDER BY u.created_at DESC LIMIT 500`, [like, like]);
  res.json({ users: rows.map((u) => ({ ...u, isActive: Boolean(u.isActive), isDemo: Boolean(u.isDemo), reports: Number(u.reports) })) });
});

r.patch('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const body = z.object({ role: z.enum(['citizen', 'admin']).optional(), isActive: z.boolean().optional() }).parse(req.body);
  if (id === req.user.id) throw new HttpError(400, 'You cannot change your own role or deactivate yourself');
  const target = await one('SELECT id, role, is_demo FROM users WHERE id = ?', [id]);
  if (!target) throw new HttpError(404, 'User not found');
  if (target.is_demo) throw new HttpError(403, 'Shared demo accounts cannot be changed');
  if (body.role) await query('UPDATE users SET role = ? WHERE id = ?', [body.role, id]);
  if (body.isActive !== undefined) await query('UPDATE users SET is_active = ? WHERE id = ?', [body.isActive ? 1 : 0, id]);
  if (body.role && body.role !== target.role) {
    await notify(id, 'system', body.role === 'admin' ? 'You are now an administrator' : 'Administrator access removed',
      body.role === 'admin' ? 'You can now review and verify incident reports.' : 'Your account is now a citizen account.');
  }
  res.json({ ok: true });
});

export default r;
