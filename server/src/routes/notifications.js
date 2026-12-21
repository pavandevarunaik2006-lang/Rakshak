import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);

r.get('/', async (req, res) => {
  const rows = await query(
    `SELECT id, type, title, message, incident_id AS incidentId, is_read AS isRead, created_at AS createdAt
     FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50`, [req.user.id]);
  const [{ unread }] = await query('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ notifications: rows.map((n) => ({ ...n, isRead: Boolean(n.isRead) })), unread: Number(unread) });
});

r.post('/:id/read', async (req, res) => {
  await query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
});

r.post('/read-all', async (req, res) => {
  await query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
});

r.delete('/', async (req, res) => {
  await query('DELETE FROM notifications WHERE user_id = ? AND is_read = 1', [req.user.id]);
  res.json({ ok: true });
});

export default r;
