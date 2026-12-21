import mysql from 'mysql2/promise';
import { config } from '../config.js';

export const pool = mysql.createPool({
  ...config.db,
  allowPublicKeyRetrieval: config.dbLocal,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: false,
  timezone: 'Z',
  decimalNumbers: true,
});

// Store and compare every timestamp in UTC, whatever the MySQL server's own time zone is.
pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}
