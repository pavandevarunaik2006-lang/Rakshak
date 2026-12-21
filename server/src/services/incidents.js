import { query } from '../db/pool.js';

export const ACTIVE_STATUSES = ['pending', 'verified', 'in_progress'];

const BASE_SELECT = `
  SELECT i.*, u.name AS reporter_name,
    (SELECT file_path FROM incident_images im WHERE im.incident_id = i.id ORDER BY im.id LIMIT 1) AS cover_path,
    (SELECT COUNT(*) FROM incident_images im WHERE im.incident_id = i.id) AS image_count
  FROM incidents i LEFT JOIN users u ON u.id = i.user_id`;

export function formatIncident(r) {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    description: r.description,
    severity: r.severity,
    status: r.status,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    address: r.address,
    occurredAt: r.occurred_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    verifiedAt: r.verified_at,
    resolvedAt: r.resolved_at,
    isDemo: Boolean(r.is_demo),
    reporterId: r.user_id,
    reporterName: r.reporter_name || (r.is_demo ? 'Demo data' : 'Deleted user'),
    imageUrl: r.cover_path ? `/uploads/${r.cover_path}` : null,
    imageCount: Number(r.image_count || 0),
  };
}

/** Flexible incident listing used by the public map, my-reports and the admin console. */
export async function listIncidents(f = {}) {
  const where = [];
  const params = [];
  if (f.statuses?.length) { where.push(`i.status IN (${f.statuses.map(() => '?').join(',')})`); params.push(...f.statuses); }
  if (f.categories?.length) { where.push(`i.category IN (${f.categories.map(() => '?').join(',')})`); params.push(...f.categories); }
  if (f.severities?.length) { where.push(`i.severity IN (${f.severities.map(() => '?').join(',')})`); params.push(...f.severities); }
  if (f.userId) { where.push('i.user_id = ?'); params.push(f.userId); }
  if (f.bbox) {
    where.push('i.latitude BETWEEN ? AND ? AND i.longitude BETWEEN ? AND ?');
    params.push(f.bbox.minLat, f.bbox.maxLat, f.bbox.minLng, f.bbox.maxLng);
  }
  if (f.since) { where.push('i.occurred_at >= ?'); params.push(f.since); }
  if (f.q) {
    where.push('(i.title LIKE ? OR i.description LIKE ? OR i.address LIKE ?)');
    const like = `%${f.q}%`;
    params.push(like, like, like);
  }
  if (f.excludeDemo) where.push('i.is_demo = 0');
  const sql = `${BASE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${f.order === 'severity' ? "FIELD(i.severity,'critical','high','moderate','low'), i.occurred_at DESC" : 'i.created_at DESC'}
    LIMIT ? OFFSET ?`;
  params.push(Math.min(f.limit || 500, 1000), f.offset || 0);
  const rows = await query(sql, params);
  return rows.map(formatIncident);
}

export async function getIncident(id) {
  const rows = await query(`${BASE_SELECT} WHERE i.id = ?`, [id]);
  if (!rows[0]) return null;
  const inc = formatIncident(rows[0]);
  const images = await query('SELECT id, file_path, original_name FROM incident_images WHERE incident_id = ? ORDER BY id', [id]);
  inc.images = images.map((im) => ({ id: im.id, url: `/uploads/${im.file_path}`, name: im.original_name }));
  const updates = await query(
    `SELECT iu.id, iu.old_status, iu.new_status, iu.note, iu.created_at, u.name AS by_name, u.role AS by_role
     FROM incident_updates iu LEFT JOIN users u ON u.id = iu.user_id WHERE iu.incident_id = ? ORDER BY iu.created_at, iu.id`,
    [id],
  );
  inc.updates = updates.map((u) => ({ id: u.id, oldStatus: u.old_status, newStatus: u.new_status, note: u.note, createdAt: u.created_at, by: u.by_name, byRole: u.by_role }));
  return inc;
}
