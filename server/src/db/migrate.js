// Creates the database (if missing), applies schema.sql, creates the first admin
// and, with --seed, inserts clearly-flagged demo incidents (is_demo = 1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { DEMO_INCIDENTS } from './demoData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function migrate({ seed = false, log = console.log } = {}) {
  const { database, ...conn } = config.db;
  const root = await mysql.createConnection({ ...conn, multipleStatements: true, allowPublicKeyRetrieval: config.dbLocal });
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await root.query(`USE \`${database}\``);
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await root.query(schema);
  log(`[db] schema applied to "${database}"`);

  const [[{ admins }]] = await root.query(`SELECT COUNT(*) AS admins FROM users WHERE role = 'admin'`);
  if (admins === 0) {
    if (config.admin.email && config.admin.password) {
      const hash = await bcrypt.hash(config.admin.password, 12);
      await root.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')
         ON DUPLICATE KEY UPDATE role = 'admin'`,
        [config.admin.name, config.admin.email.toLowerCase(), hash],
      );
      log(`[db] administrator account created for ${config.admin.email}`);
    } else {
      log('[db] no administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env and re-run, ');
      log('     or promote a user: UPDATE users SET role = \'admin\' WHERE email = \'you@example.com\';');
    }
  }

  if (seed) {
    const [[{ demo }]] = await root.query('SELECT COUNT(*) AS demo FROM incidents WHERE is_demo = 1');
    if (demo > 0) {
      log(`[db] ${demo} demo incidents already present; skipping seed`);
    } else {
      const now = Date.now();
      for (const d of DEMO_INCIDENTS) {
        const occurred = new Date(now - d.daysAgo * 86400000);
        const verified = ['verified', 'in_progress', 'resolved'].includes(d.status) ? occurred : null;
        const resolved = d.status === 'resolved' ? new Date(occurred.getTime() + (d.resolveHours || 30) * 3600000) : null;
        const [res] = await root.query(
          `INSERT INTO incidents (title, category, description, severity, status, latitude, longitude, address,
             occurred_at, is_demo, verified_at, resolved_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [d.title, d.category, d.description, d.severity, d.status, d.lat, d.lng, d.address,
            occurred, verified, resolved, occurred],
        );
        await root.query(
          `INSERT INTO incident_updates (incident_id, old_status, new_status, note, created_at) VALUES (?, NULL, 'pending', 'Demo record created', ?)`,
          [res.insertId, occurred],
        );
        if (d.status !== 'pending') {
          await root.query(
            `INSERT INTO incident_updates (incident_id, old_status, new_status, note, created_at) VALUES (?, 'pending', ?, 'Demo status', ?)`,
            [res.insertId, d.status, resolved || verified || occurred],
          );
        }
      }
      log(`[db] inserted ${DEMO_INCIDENTS.length} demo incidents (flagged is_demo = 1)`);
    }
  }
  await root.end();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate({ seed: process.argv.includes('--seed') })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[db] migration failed:', err.message);
      process.exit(1);
    });
}
