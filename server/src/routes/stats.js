import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { listIncidents, ACTIVE_STATUSES } from '../services/incidents.js';

const r = Router();
const num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v || 0)]));

async function totals() {
  const [t] = await query(
    `SELECT COUNT(*) AS total,
       SUM(status IN ('pending','verified','in_progress')) AS active,
       SUM(status IN ('verified','in_progress')) AS verifiedActive,
       SUM(status = 'pending') AS pending,
       SUM(status IN ('pending','verified','in_progress') AND severity = 'critical') AS critical,
       SUM(status = 'resolved') AS resolved,
       SUM(is_demo = 1) AS demo
     FROM incidents WHERE status <> 'rejected'`);
  return num(t);
}

// Unauthenticated: landing page figures and map preview (coarse fields only).
r.get('/public', async (_req, res) => {
  const t = await totals();
  const preview = await query(
    `SELECT id, category, severity, status, latitude, longitude, is_demo FROM incidents
     WHERE status IN ('pending','verified','in_progress') ORDER BY created_at DESC LIMIT 200`);
  const [{ users }] = await query('SELECT COUNT(*) AS users FROM users');
  res.json({
    totals: { ...t, users: Number(users) },
    preview: preview.map((p) => ({ id: p.id, category: p.category, severity: p.severity, status: p.status, lat: Number(p.latitude), lng: Number(p.longitude), isDemo: Boolean(p.is_demo) })),
  });
});

r.get('/dashboard', requireAuth, async (_req, res) => {
  const t = await totals();
  const byCategory = await query(`SELECT category, COUNT(*) AS n FROM incidents WHERE status IN ('pending','verified','in_progress') GROUP BY category ORDER BY n DESC`);
  const bySeverity = await query(`SELECT severity, COUNT(*) AS n FROM incidents WHERE status IN ('pending','verified','in_progress') GROUP BY severity`);
  const byStatus = await query(`SELECT status, COUNT(*) AS n FROM incidents GROUP BY status`);
  const trend = await query(
    `SELECT DATE(created_at) AS day, COUNT(*) AS reported, SUM(status = 'resolved') AS resolved
     FROM incidents WHERE created_at >= UTC_DATE() - INTERVAL 29 DAY GROUP BY DATE(created_at) ORDER BY day`);
  const recent = await listIncidents({ statuses: [...ACTIVE_STATUSES, 'resolved'], limit: 8 });
  const activity = await query(
    `SELECT iu.id, iu.old_status AS oldStatus, iu.new_status AS newStatus, iu.note, iu.created_at AS createdAt,
       i.id AS incidentId, i.title, i.category, i.severity, i.is_demo AS isDemo, u.name AS actor, u.role AS actorRole
     FROM incident_updates iu JOIN incidents i ON i.id = iu.incident_id LEFT JOIN users u ON u.id = iu.user_id
     WHERE i.status <> 'rejected' OR iu.new_status = 'rejected'
     ORDER BY iu.created_at DESC, iu.id DESC LIMIT 12`);
  // Fill missing days so the chart has a continuous 30-day axis.
  const map = new Map(trend.map((d) => [new Date(d.day).toISOString().slice(0, 10), d]));
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const row = map.get(d);
    days.push({ day: d, reported: Number(row?.reported || 0), resolved: Number(row?.resolved || 0) });
  }
  res.json({
    totals: t,
    byCategory: byCategory.map((x) => ({ category: x.category, count: Number(x.n) })),
    bySeverity: bySeverity.map((x) => ({ severity: x.severity, count: Number(x.n) })),
    byStatus: byStatus.map((x) => ({ status: x.status, count: Number(x.n) })),
    trend: days,
    recent,
    activity: activity.map((a) => ({ ...a, isDemo: Boolean(a.isDemo) })),
  });
});

export default r;
