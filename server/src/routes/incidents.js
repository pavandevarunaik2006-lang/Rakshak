import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { listIncidents, getIncident, ACTIVE_STATUSES } from '../services/incidents.js';
import { notifyAdmins } from '../services/notify.js';
import { bboxAround, haversine } from '../services/geo.js';

export const UPLOAD_DIR = path.resolve('uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ALLOWED[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => (ALLOWED[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Photos must be JPEG, PNG or WebP'))),
});

// Check the file really is the image type it claims to be.
function looksLikeImage(file) {
  const fd = fs.openSync(file.path, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  if (file.mimetype === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (file.mimetype === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (file.mimetype === 'image/webp') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  return false;
}
const discard = (files = []) => files.forEach((f) => fs.rm(f.path, { force: true }, () => {}));

const CATEGORIES = ['flooding', 'waterlogging', 'landslide', 'pothole', 'road_damage', 'fallen_tree', 'traffic_obstruction', 'other'];
const SEVERITIES = ['low', 'moderate', 'high', 'critical'];
const STATUSES = ['pending', 'verified', 'in_progress', 'resolved', 'rejected'];
const csv = (allowed) => z.string().optional().transform((s) => (s ? s.split(',').filter((x) => allowed.includes(x)) : undefined));

const r = Router();
r.use(requireAuth);

// Public hazard map / listing for signed-in users. Rejected reports are hidden from citizens.
r.get('/', async (req, res) => {
  const q = z.object({
    status: csv(STATUSES), category: csv(CATEGORIES), severity: csv(SEVERITIES),
    q: z.string().trim().max(100).optional(),
    minLat: z.coerce.number().optional(), maxLat: z.coerce.number().optional(), minLng: z.coerce.number().optional(), maxLng: z.coerce.number().optional(),
    days: z.coerce.number().int().min(1).max(3650).optional(),
    limit: z.coerce.number().int().min(1).max(1000).optional(),
    order: z.enum(['recent', 'severity']).optional(),
  }).parse(req.query);
  let statuses = q.status?.length ? q.status : ['pending', 'verified', 'in_progress', 'resolved'];
  if (req.user.role !== 'admin') statuses = statuses.filter((s) => s !== 'rejected');
  const bbox = q.minLat != null && q.maxLat != null && q.minLng != null && q.maxLng != null ? q : null;
  const incidents = await listIncidents({
    statuses, categories: q.category, severities: q.severity, q: q.q, bbox, limit: q.limit, order: q.order,
    since: q.days ? new Date(Date.now() - q.days * 86400000) : undefined,
  });
  res.json({ incidents });
});

r.get('/mine', async (req, res) => {
  const incidents = await listIncidents({ userId: req.user.id, limit: 500 });
  res.json({ incidents });
});

// Active hazards within a radius, nearest first.
r.get('/nearby', async (req, res) => {
  const q = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), radius: z.coerce.number().min(100).max(50000).default(5000) }).parse(req.query);
  const incidents = await listIncidents({ statuses: ACTIVE_STATUSES, bbox: bboxAround(q, q.radius), limit: 300 });
  const withDist = incidents
    .map((i) => ({ ...i, distanceM: Math.round(haversine(q, { lat: i.latitude, lng: i.longitude })) }))
    .filter((i) => i.distanceM <= q.radius)
    .sort((a, b) => a.distanceM - b.distanceM);
  res.json({ incidents: withDist });
});

r.get('/:id', async (req, res) => {
  const inc = await getIncident(Number(req.params.id));
  if (!inc || (inc.status === 'rejected' && req.user.role !== 'admin' && inc.reporterId !== req.user.id)) throw new HttpError(404, 'Incident not found');
  res.json({ incident: inc });
});

const createSchema = z.object({
  title: z.string().trim().min(5, 'Use at least 5 characters').max(140),
  category: z.enum(CATEGORIES, { message: 'Choose a hazard category' }),
  description: z.string().trim().min(10, 'Describe the hazard in at least 10 characters').max(2000),
  severity: z.enum(SEVERITIES, { message: 'Choose a severity level' }),
  latitude: z.coerce.number({ message: 'Choose a location' }).min(-90).max(90),
  longitude: z.coerce.number({ message: 'Choose a location' }).min(-180).max(180),
  address: z.string().trim().max(255).optional(),
  occurredAt: z.coerce.date({ message: 'Enter when it happened' }).refine((d) => d.getTime() <= Date.now() + 5 * 60_000, 'The time cannot be in the future')
    .refine((d) => d.getTime() >= Date.now() - 30 * 86400000, 'Only report hazards from the last 30 days'),
});

r.post('/', (req, res, next) => upload.array('photos', 3)(req, res, (err) => (err ? next(err) : next())), async (req, res) => {
  const files = req.files || [];
  try {
    const body = createSchema.parse(req.body);
    for (const f of files) if (!looksLikeImage(f)) throw new HttpError(400, `"${f.originalname}" is not a valid image file`);
    const [{ recent }] = await query('SELECT COUNT(*) AS recent FROM incidents WHERE user_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 1 HOUR', [req.user.id]);
    if (recent >= 10) throw new HttpError(429, 'You have submitted many reports in the last hour. Please wait before sending more.');
    const result = await query(
      `INSERT INTO incidents (user_id, title, category, description, severity, latitude, longitude, address, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, body.title, body.category, body.description, body.severity, body.latitude, body.longitude, body.address || null, body.occurredAt],
    );
    const id = result.insertId;
    for (const f of files) {
      await query('INSERT INTO incident_images (incident_id, file_path, original_name, mime_type, size_bytes) VALUES (?, ?, ?, ?, ?)',
        [id, path.basename(f.path), f.originalname.slice(0, 255), f.mimetype, f.size]);
    }
    await query(`INSERT INTO incident_updates (incident_id, user_id, old_status, new_status, note) VALUES (?, ?, NULL, 'pending', 'Report submitted')`, [id, req.user.id]);
    await notifyAdmins({ id, ...body }, req.user.id);
    res.status(201).json({ incident: await getIncident(id) });
  } catch (err) {
    discard(files);
    throw err;
  }
});

// A citizen may withdraw their own report while it is still pending.
r.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const images = await query('SELECT file_path FROM incident_images WHERE incident_id = ?', [id]);
  const result = await query(`DELETE FROM incidents WHERE id = ? AND user_id = ? AND status = 'pending'`, [id, req.user.id]);
  if (!result.affectedRows) throw new HttpError(400, 'Only your own pending reports can be withdrawn');
  images.forEach((im) => fs.rm(path.join(UPLOAD_DIR, im.file_path), { force: true }, () => {}));
  res.json({ ok: true });
});

export default r;
