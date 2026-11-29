// Loads settings from environment variables (and a local .env file if present).
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const e = process.env;
const config = {
  port: Number(e.PORT || 3000),
  db: {
    host: e.DB_HOST || 'localhost',
    port: Number(e.DB_PORT || 3306),
    user: e.DB_USER || 'root',
    password: e.DB_PASSWORD || '',
    database: e.DB_NAME || 'novi',
  },
  sessionSecret: e.SESSION_SECRET || '',
  admin: { email: e.ADMIN_EMAIL || '', password: e.ADMIN_PASSWORD || '', name: e.ADMIN_NAME || 'Owner' },
  uploadDir: path.resolve(e.UPLOAD_DIR || path.join(__dirname, '..', '..', 'novi-uploads')),
  maxImageMB: Number(e.MAX_IMAGE_MB || 10),
  maxVideoMB: Number(e.MAX_VIDEO_MB || 80),
  siteUrl: (e.SITE_URL || '').replace(/\/$/, ''),
  trustProxy: e.TRUST_PROXY !== 'false',
  isProd: e.NODE_ENV === 'production',
};

if (!config.sessionSecret || config.sessionSecret.length < 32) {
  if (config.isProd) {
    console.error('SESSION_SECRET must be set (at least 32 characters).');
    process.exit(1);
  }
  config.sessionSecret = config.sessionSecret || 'dev-only-secret-change-me-dev-only-secret';
  console.warn('[warn] SESSION_SECRET is missing or short — set a long random value in production.');
}

module.exports = config;
