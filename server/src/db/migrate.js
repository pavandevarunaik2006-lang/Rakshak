// Creates the database (if missing), applies schema.sql, creates the first admin
// and, with --seed, inserts clearly-flagged demo incidents (is_demo = 1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { DEMO_INCIDENTS } from './demoData.js';
import { DEMO_ACCOUNTS, CITIZEN_REPORT_TITLES, CITIZEN_SAVED_PLACES } from './demoAccounts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function migrate({ seed = false, log = console.log } = {}) {
  const { database, ...conn } = config.db;
  const root = await mysql.createConnection({ ...conn, multipleStatements: true, allowPublicKeyRetrieval: config.dbLocal, timezone: 'Z' });
  await root.query("SET time_zone = '+00:00'");
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await root.query(`USE \`${database}\``);
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await root.query(schema);
  // Upgrades for databases created by earlier versions.
  const [[{ hasDemoCol }]] = await root.query(
    `SELECT COUNT(*) AS hasDemoCol FROM information_schema.columns WHERE table_schema = ? AND table_name = 'users' AND column_name = 'is_demo'`, [database]);
  if (!hasDemoCol) await root.query('ALTER TABLE users ADD COLUMN is_demo TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active');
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
  if (seed || config.demoMode) await seedDemoAccounts(root, log);
  await root.end();
}

async function seedDemoAccounts(db, log) {
  if (!config.demoMode) { log('[db] DEMO_MODE is off; demo accounts not created'); return; }
  const ids = {};
  for (const a of DEMO_ACCOUNTS) {
    const hash = await bcrypt.hash(a.password, 10);
    await db.query(
      `INSERT INTO users (name, email, password_hash, role, city, is_demo, is_active) VALUES (?, ?, ?, ?, ?, 1, 1)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), is_demo = 1, is_active = 1`,
      [a.name, a.email, hash, a.role, a.city],
    );
    const [[row]] = await db.query('SELECT id FROM users WHERE email = ?', [a.email]);
    ids[a.key] = row.id;
  }
  // Give the demo citizen a report history and the demo admin the verification trail.
  await db.query(
    `UPDATE incidents SET user_id = ? WHERE is_demo = 1 AND user_id IS NULL AND title IN (${CITIZEN_REPORT_TITLES.map(() => '?').join(',')})`,
    [ids.citizen, ...CITIZEN_REPORT_TITLES],
  );
  await db.query(`UPDATE incident_updates iu JOIN incidents i ON i.id = iu.incident_id SET iu.user_id = ? WHERE i.is_demo = 1 AND iu.user_id IS NULL AND iu.old_status IS NOT NULL`, [ids.admin]);
  await db.query(`UPDATE incident_updates iu JOIN incidents i ON i.id = iu.incident_id SET iu.user_id = i.user_id, iu.note = 'Report submitted' WHERE i.is_demo = 1 AND iu.user_id IS NULL AND iu.old_status IS NULL AND i.user_id IS NOT NULL`);
  await db.query(`UPDATE incidents SET verified_by = ? WHERE is_demo = 1 AND verified_at IS NOT NULL AND verified_by IS NULL`, [ids.admin]);
  await db.query(`UPDATE incident_updates SET note = 'Duplicate of a pothole that was already repaired' WHERE new_status = 'rejected' AND note = 'Demo status'`);
  await db.query(`UPDATE incident_updates SET note = NULL WHERE note = 'Demo status'`);

  const [[{ places }]] = await db.query('SELECT COUNT(*) AS places FROM saved_locations WHERE user_id = ?', [ids.citizen]);
  if (!places) {
    for (const p of CITIZEN_SAVED_PLACES) {
      await db.query('INSERT INTO saved_locations (user_id, label, address, latitude, longitude) VALUES (?, ?, ?, ?, ?)', [ids.citizen, p.label, p.address, p.latitude, p.longitude]);
    }
  }
  const [[{ notes }]] = await db.query('SELECT COUNT(*) AS notes FROM notifications WHERE user_id IN (?, ?)', [ids.citizen, ids.admin]);
  if (!notes) {
    const [mine] = await db.query('SELECT id, title, status FROM incidents WHERE user_id = ? ORDER BY occurred_at DESC', [ids.citizen]);
    const [[silk]] = await db.query("SELECT id, title FROM incidents WHERE is_demo = 1 AND title LIKE 'Knee-deep%' LIMIT 1");
    const [[pending]] = await db.query("SELECT id, title FROM incidents WHERE is_demo = 1 AND status = 'pending' ORDER BY occurred_at DESC LIMIT 1");
    const rows = [
      [ids.citizen, 'system', 'Welcome to the Rakshak demo', 'This is a shared demo account with sample data. Try planning a route from Koramangala to Hebbal.', null, 1],
      silk && [ids.citizen, 'newly_verified', 'Verified hazard near Home', `Waterlogging: ${silk.title} (1.7 km from Home).`, silk.id, 0],
      ...mine.filter((i) => i.status !== 'pending').slice(0, 3).map((i) => [ids.citizen, 'status_change', `Your report is now ${i.status.replace('_', ' ')}`, `"${i.title}"`, i.id, 0]),
      pending && [ids.admin, 'new_report', 'New report awaiting review', pending.title, pending.id, 0],
    ].filter(Boolean);
    for (const r of rows) await db.query('INSERT INTO notifications (user_id, type, title, message, incident_id, is_read) VALUES (?, ?, ?, ?, ?, ?)', r);
  }
  log(`[db] demo accounts ready: ${DEMO_ACCOUNTS.map((a) => `${a.email} / ${a.password}`).join(', ')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate({ seed: process.argv.includes('--seed') })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[db] migration failed:', err.message);
      process.exit(1);
    });
}
