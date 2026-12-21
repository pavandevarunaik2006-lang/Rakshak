import 'dotenv/config';

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 4000),
  env: process.env.NODE_ENV || 'development',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'rakshak',
  },
  // MySQL 8+/9 default auth (caching_sha2_password) needs the server's RSA key on first
  // login without TLS. Fetching it is only safe on loopback, so it is limited to local hosts.
  dbLocal: ['127.0.0.1', 'localhost', '::1'].includes(process.env.DB_HOST || '127.0.0.1'),
  admin: {
    name: process.env.ADMIN_NAME || 'Rakshak Admin',
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
  },
  // Demo mode publishes shared demo accounts (see src/db/demoAccounts.js). On by default
  // outside production; set DEMO_MODE=false to disable it.
  demoMode: process.env.DEMO_MODE ? process.env.DEMO_MODE === 'true' : (process.env.NODE_ENV || 'development') !== 'production',
  defaultCenter: { lat: num(process.env.DEFAULT_LAT, 12.9716), lng: num(process.env.DEFAULT_LNG, 77.5946) },
  services: {
    userAgent: process.env.OSM_USER_AGENT || 'Rakshak/1.0 (local development)',
    nominatim: process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org',
    photon: process.env.PHOTON_URL || 'https://photon.komoot.io',
    osrm: process.env.OSRM_URL || 'https://router.project-osrm.org',
    openMeteo: process.env.OPEN_METEO_URL || 'https://api.open-meteo.com',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: num(process.env.SMTP_PORT, 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || '',
  },
};

export const smtpConfigured = () => Boolean(config.smtp.host && config.smtp.from);

if (!config.jwtSecret || config.jwtSecret === 'change-me') {
  if (config.env === 'production') throw new Error('JWT_SECRET must be set in production');
  console.warn('[config] JWT_SECRET is not set; using an insecure development secret.');
  config.jwtSecret = 'insecure-dev-secret-do-not-use-in-production';
}
