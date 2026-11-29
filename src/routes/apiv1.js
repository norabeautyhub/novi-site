// Public REST API for integrations (NoviTech WA). Contract: see API.md
const express = require('express');
const { q, one } = require('../db');
const { sha256, rateLimit, asyncRouter } = require('../util');
const { listProducts, getContent } = require('../content');
const orders = require('../orders');
const config = require('../config');

const router = asyncRouter(express.Router());
router.use(express.json({ limit: '100kb' }));

const err = (res, http, code, message) => res.status(http).json({ error: { code, message } });

router.use(async (req, res, next) => {
  const h = req.get('Authorization') || '';
  const key = h.startsWith('Bearer ') ? h.slice(7).trim() : (req.get('X-API-Key') || '').trim();
  if (!key) return err(res, 401, 'invalid_key', 'Missing API key');
  const row = await one('SELECT * FROM api_keys WHERE key_hash=? AND revoked_at IS NULL', [sha256(key)]);
  if (!row) return err(res, 401, 'invalid_key', 'Invalid or revoked API key');
  const rl = rateLimit('api:' + row.id, 120, 60000);
  if (!rl.ok) { res.set('Retry-After', String(rl.retryAfter)); return err(res, 429, 'rate_limited', 'Too many requests'); }
  req.apiKey = { id: row.id, name: row.name, scopes: row.scopes.split(',') };
  q('UPDATE api_keys SET last_used_at=NOW() WHERE id=?', [row.id]).catch(() => {});
  next();
});

const need = (scope) => (req, res, next) => (req.apiKey.scopes.includes(scope) ? next() : err(res, 403, 'missing_scope', `This key needs the ${scope} scope`));

router.get('/ping', async (req, res) => {
  const { data } = await getContent('published');
  res.json({ ok: true, site: { name: 'NOVI', title: data.seo?.title || 'NOVI', url: config.siteUrl || `${req.protocol}://${req.get('host')}` }, scopes: req.apiKey.scopes });
});

router.get('/orders', need('orders:read'), async (req, res) => {
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const where = [];
  const vals = [];
  if (req.query.status) {
    if (!orders.STATUSES.includes(req.query.status)) return err(res, 422, 'validation_error', 'Unknown status');
    where.push('status=?'); vals.push(req.query.status);
  }
  if (req.query.updated_since) {
    const d = new Date(req.query.updated_since);
    if (isNaN(d)) return err(res, 422, 'validation_error', 'updated_since must be an ISO 8601 date');
    where.push('updated_at >= ?'); vals.push(d);
  }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await one(`SELECT COUNT(*) c FROM orders ${w}`, vals)).c;
  const rows = await q(`SELECT * FROM orders ${w} ORDER BY updated_at ASC, id ASC LIMIT ? OFFSET ?`, [...vals, limit, (page - 1) * limit]);
  res.json({ data: rows.map(orders.toApi), page, limit, total, next_page: page * limit < total ? page + 1 : null });
});

router.get('/orders/:no', need('orders:read'), async (req, res) => {
  const r = await one('SELECT * FROM orders WHERE order_no=?', [req.params.no]);
  if (!r) return err(res, 404, 'not_found', 'Order not found');
  res.json(orders.toApi(r));
});

router.patch('/orders/:no', need('orders:write'), async (req, res) => {
  const r = await one('SELECT id FROM orders WHERE order_no=?', [req.params.no]);
  if (!r) return err(res, 404, 'not_found', 'Order not found');
  const b = req.body || {};
  if (b.status && !orders.STATUSES.includes(b.status)) return err(res, 422, 'validation_error', 'Unknown status');
  try {
    const o = await orders.update(r.id, { status: b.status, tracking: b.tracking, note: b.note ? String(b.note).slice(0, 500) : undefined }, 'api:' + req.apiKey.name, 'api');
    res.json(o);
  } catch (e) { return err(res, 422, 'validation_error', e.message); }
});

router.get('/products', need('products:read'), async (req, res) => {
  const base = config.siteUrl || `${req.protocol}://${req.get('host')}`;
  const list = await listProducts();
  res.json({ data: list.map((p) => ({ id: p.id, sku: p.sku, name: p.name, price: p.price, old_price: p.old_price, active: p.active, image_url: p.image ? (p.image.startsWith('http') ? p.image : base + p.image) : null })) });
});

router.use((req, res) => err(res, 404, 'not_found', 'Unknown endpoint'));
router.use((e, req, res, _next) => { console.error('[api]', e); err(res, 500, 'server_error', 'Something went wrong'); });

module.exports = router;
