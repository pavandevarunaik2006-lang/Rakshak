import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, one } from '../db/pool.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { smtpConfigured, config } from '../config.js';
import { sendMail } from '../services/mailer.js';
import { DEMO_ACCOUNTS } from '../db/demoAccounts.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please wait a few minutes.' } });

const password = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter').regex(/[0-9]/, 'Include at least one number');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(190);

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone ?? null, city: u.city ?? null, isDemo: Boolean(u.is_demo), createdAt: u.created_at });

r.get('/config', (_req, res) => res.json({
  passwordResetEnabled: smtpConfigured(),
  defaultCenter: config.defaultCenter,
  demoMode: config.demoMode,
  demoAccounts: config.demoMode ? DEMO_ACCOUNTS.map(({ key, role, name, email, password, description }) => ({ key, role, name, email, password, description })) : [],
}));

r.post('/register', limiter, async (req, res) => {
  const body = z.object({ name: z.string().trim().min(2, 'Enter your full name').max(100), email, password }).parse(req.body);
  const exists = await one('SELECT id FROM users WHERE email = ?', [body.email]);
  if (exists) throw new HttpError(409, 'An account with this email already exists');
  const hash = await bcrypt.hash(body.password, 12);
  const result = await query('INSERT INTO users (name, email, password_hash, last_login_at) VALUES (?, ?, ?, UTC_TIMESTAMP())', [body.name, body.email, hash]);
  const user = await one('SELECT * FROM users WHERE id = ?', [result.insertId]);
  await query(`INSERT INTO notifications (user_id, type, title, message) VALUES (?, 'system', 'Welcome to Rakshak', 'Save your home or work location in your profile to get alerts about verified hazards nearby.')`, [user.id]);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post('/login', limiter, async (req, res) => {
  const body = z.object({ email, password: z.string().min(1, 'Enter your password') }).parse(req.body);
  const user = await one('SELECT * FROM users WHERE email = ?', [body.email]);
  const ok = user && (await bcrypt.compare(body.password, user.password_hash));
  if (!ok) throw new HttpError(401, 'Incorrect email or password');
  if (!user.is_active) throw new HttpError(403, 'This account has been deactivated. Contact an administrator.');
  if (user.is_demo && !config.demoMode) throw new HttpError(403, 'Demo accounts are disabled on this server.');
  await query('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [user.id]);
  res.json({ token: signToken(user), user: publicUser(user) });
});

r.get('/me', requireAuth, async (req, res) => {
  const user = await one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ user: publicUser(user) });
});

r.post('/forgot-password', limiter, async (req, res) => {
  if (!smtpConfigured()) throw new HttpError(503, 'Password reset by email is not configured on this server. Ask an administrator to reset your password.');
  const body = z.object({ email, resetUrlBase: z.string().url() }).parse(req.body);
  const origin = new URL(body.resetUrlBase).origin;
  if (!config.clientOrigins.includes(origin)) throw new HttpError(400, 'Invalid reset link origin');
  const user = await one('SELECT id, name, email FROM users WHERE email = ? AND is_active = 1 AND is_demo = 0', [body.email]);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await query('UPDATE users SET reset_token_hash = ?, reset_expires_at = UTC_TIMESTAMP() + INTERVAL 30 MINUTE WHERE id = ?', [hash, user.id]);
    const link = `${origin}/reset-password?token=${token}`;
    await sendMail(user.email, 'Reset your Rakshak password', `Hi ${user.name},\n\nUse this link within 30 minutes to choose a new password:\n${link}\n\nIf you did not ask for this, ignore this email.`);
  }
  // Same answer whether or not the account exists.
  res.json({ ok: true, message: 'If an account exists for that email, a reset link has been sent.' });
});

r.post('/reset-password', limiter, async (req, res) => {
  const body = z.object({ token: z.string().length(64), password }).parse(req.body);
  const hash = crypto.createHash('sha256').update(body.token).digest('hex');
  const user = await one('SELECT id FROM users WHERE reset_token_hash = ? AND reset_expires_at > UTC_TIMESTAMP()', [hash]);
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired');
  const pw = await bcrypt.hash(body.password, 12);
  await query('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE id = ?', [pw, user.id]);
  res.json({ ok: true });
});

export default r;
export { password as passwordSchema };
