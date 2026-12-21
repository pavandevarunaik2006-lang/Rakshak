import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { errorHandler, notFound } from './middleware/error.js';
import auth from './routes/auth.js';
import users from './routes/users.js';
import incidents, { UPLOAD_DIR } from './routes/incidents.js';
import admin from './routes/admin.js';
import geo from './routes/geo.js';
import routes from './routes/routes.js';
import weather from './routes/weather.js';
import risk from './routes/risk.js';
import notifications from './routes/notifications.js';
import stats from './routes/stats.js';

export const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientOrigins }));
app.use(express.json({ limit: '200kb' }));
if (config.env !== 'test') app.use(morgan('dev'));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', fallthrough: false }));

app.get('/api/health', async (_req, res) => {
  let db = 'ok';
  try { await pool.query('SELECT 1'); } catch (e) { db = `error: ${e.code || e.message}`; }
  res.status(db === 'ok' ? 200 : 503).json({ status: db === 'ok' ? 'ok' : 'degraded', db, time: new Date().toISOString() });
});

app.use('/api/auth', auth);
app.use('/api/users', users);
app.use('/api/incidents', incidents);
app.use('/api/admin', admin);
app.use('/api/geo', geo);
app.use('/api/routes', routes);
app.use('/api/weather', weather);
app.use('/api/risk', risk);
app.use('/api/notifications', notifications);
app.use('/api/stats', stats);

// In production, serve the built client from ../client/dist.
const dist = path.resolve('../client/dist');
if (config.env === 'production' && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(config.port, () => console.log(`[server] Rakshak API listening on http://localhost:${config.port}`));
}
