import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { one } from '../db/pool.js';
import { HttpError } from './error.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Session expired. Please sign in again.');
  }
  const user = await one('SELECT id, name, email, role, is_active, is_demo FROM users WHERE id = ?', [payload.sub]);
  if (!user || !user.is_active) throw new HttpError(401, 'Account not available');
  if (user.is_demo && !config.demoMode) throw new HttpError(401, 'Demo accounts are disabled on this server');
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw new HttpError(403, 'You do not have permission to do that');
    next();
  };
}
