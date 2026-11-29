const crypto = require('crypto');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Normalise Sri Lankan / international numbers to E.164 (+94...)
function normPhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (!d) return '';
  if (d.startsWith('+')) return '+' + d.slice(1).replace(/\D/g, '');
  d = d.replace(/\D/g, '');
  if (d.startsWith('00')) return '+' + d.slice(2);
  if (d.startsWith('94') && d.length === 11) return '+' + d;
  if (d.startsWith('0') && d.length === 10) return '+94' + d.slice(1);
  if (d.length === 9 && d.startsWith('7')) return '+94' + d;
  return '+' + d;
}
const validPhone = (p) => /^\+\d{9,15}$/.test(p);

const money = (n) => Math.round(Number(n || 0) * 100) / 100;
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const uuid = () => crypto.randomUUID();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = (len = 32) => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += abc[b[i] % abc.length];
  return out;
};

// tiny in-memory rate limiter
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  if (buckets.size > 20000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  return { ok: b.n <= max, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

const clientIp = (req) => (req.ip || req.socket?.remoteAddress || '').replace('::ffff:', '');

module.exports = { esc, normPhone, validPhone, money, str, uuid, sha256, randomToken, rateLimit, clientIp };

// Make an express Router forward rejected async handlers to the error handler (Express 4).
function asyncRouter(router) {
  for (const m of ['get', 'post', 'put', 'patch', 'delete', 'use']) {
    const orig = router[m].bind(router);
    router[m] = (...args) => orig(...args.map((h) => (typeof h === 'function' && h.constructor.name === 'AsyncFunction' && h.length < 4
      ? (req, res, next) => h(req, res, next).catch(next) : h)));
  }
  return router;
}
module.exports.asyncRouter = asyncRouter;
