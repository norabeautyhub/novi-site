const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('./config');
const { q, one } = require('./db');

const COOKIE = 'novi_admin';
const TTL = 1000 * 60 * 60 * 24 * 14; // 14 days

const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', config.sessionSecret).update(data).digest('base64url');

function makeToken(user) {
  const payload = b64(JSON.stringify({ uid: user.id, v: user.token_version, exp: Date.now() + TTL }));
  return payload + '.' + sign(payload);
}

async function userFromToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const good = sign(payload);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let p;
  try { p = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
  if (!p.exp || p.exp < Date.now()) return null;
  const u = await one('SELECT id,name,email,role,active,token_version FROM users WHERE id=?', [p.uid]);
  if (!u || !u.active || u.token_version !== p.v) return null;
  return u;
}

function setCookie(res, user) {
  res.cookie(COOKIE, makeToken(user), { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: TTL, path: '/' });
}
function clearCookie(res) { res.clearCookie(COOKIE, { path: '/' }); }

async function attachUser(req, _res, next) {
  try { req.user = await userFromToken(req.cookies?.[COOKIE]); } catch { req.user = null; }
  next();
}

// Admin JSON API: must be logged in and send the custom header (blocks cross-site form posts).
function requireAdmin(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Please log in' });
    if (req.method !== 'GET' && req.get('X-Requested-With') !== 'novi-admin') return res.status(403).json({ error: 'Bad request origin' });
    if (role === 'owner' && req.user.role !== 'owner') return res.status(403).json({ error: 'Only the Owner can do this' });
    next();
  };
}

const hash = (pw) => bcrypt.hash(pw, 11);
const check = (pw, h) => bcrypt.compare(pw, h);

async function ensureOwner() {
  const c = await one('SELECT COUNT(*) c FROM users');
  if (c.c) return;
  const { email, password, name } = config.admin;
  if (!email || !password) {
    console.warn('[setup] No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart to create the Owner login.');
    return;
  }
  await q('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [name, email.toLowerCase(), await hash(password), 'owner']);
  console.log('[setup] Owner account created for', email);
}

module.exports = { attachUser, requireAdmin, setCookie, clearCookie, hash, check, ensureOwner };
