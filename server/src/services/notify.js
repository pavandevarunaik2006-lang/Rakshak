import { query } from '../db/pool.js';
import { bboxAround, haversine } from './geo.js';

export const CATEGORY_LABEL = {
  flooding: 'Flooding', waterlogging: 'Waterlogging', landslide: 'Landslide', pothole: 'Pothole', road_damage: 'Road damage',
  fallen_tree: 'Fallen tree', traffic_obstruction: 'Traffic obstruction', other: 'Other emergency',
};
export const STATUS_LABEL = { pending: 'Pending verification', verified: 'Verified', in_progress: 'In progress', resolved: 'Resolved', rejected: 'Rejected' };

export async function notify(userId, type, title, message, incidentId = null) {
  await query('INSERT INTO notifications (user_id, type, title, message, incident_id) VALUES (?, ?, ?, ?, ?)', [userId, type, title, message, incidentId]);
}

export async function notifyAdmins(incident, excludeUserId) {
  const admins = await query(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?`, [excludeUserId || 0]);
  for (const a of admins) {
    await notify(a.id, 'new_report', `New ${incident.severity} report awaiting review`, `${incident.title} — ${CATEGORY_LABEL[incident.category]}`, incident.id);
  }
}

// When an incident is verified, alert users who saved a location within 5 km.
export async function notifyNearbySaved(incident, radiusM = 5000) {
  const b = bboxAround({ lat: incident.latitude, lng: incident.longitude }, radiusM);
  const rows = await query(
    `SELECT user_id, label, latitude, longitude FROM saved_locations
     WHERE latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?`,
    [b.minLat, b.maxLat, b.minLng, b.maxLng],
  );
  const seen = new Set();
  for (const r of rows) {
    if (seen.has(r.user_id)) continue;
    const d = haversine({ lat: r.latitude, lng: r.longitude }, { lat: incident.latitude, lng: incident.longitude });
    if (d > radiusM) continue;
    seen.add(r.user_id);
    const critical = incident.severity === 'critical';
    await notify(
      r.user_id,
      critical ? 'nearby_critical' : 'newly_verified',
      critical ? `Critical hazard near ${r.label}` : `Verified hazard near ${r.label}`,
      `${CATEGORY_LABEL[incident.category]}: ${incident.title} (${(d / 1000).toFixed(1)} km from ${r.label}).`,
      incident.id,
    );
  }
  return seen.size;
}
