const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { q, one, getSetting, setSetting } = require('../db');
const auth = require('../auth');
const content = require('../content');
const orders = require('../orders');
const webhooks = require('../webhooks');
const { str, money, sha256, randomToken, rateLimit, clientIp, asyncRouter, esc } = require('../util');

const router = asyncRouter(express.Router());
router.use(express.json({ limit: '2mb' }));
const actor = (req) => 'admin:' + req.user.name;

/* ---------- auth ---------- */
router.post('/login', async (req, res) => {
  const ip = clientIp(req);
  const rl = rateLimit('login:' + ip, 10, 15 * 60 * 1000);
  if (!rl.ok) return res.status(429).json({ error: `Too many attempts. Try again in ${Math.ceil(rl.retryAfter / 60)} minutes.` });
  const email = str(req.body.email, 190).toLowerCase();
  const u = await one('SELECT * FROM users WHERE email=?', [email]);
  if (!u || !u.active || !(await auth.check(String(req.body.password || ''), u.password_hash))) return res.status(401).json({ error: 'Wrong email or password' });
  await q('UPDATE users SET last_login_at=NOW() WHERE id=?', [u.id]);
  auth.setCookie(res, u);
  res.json({ user: { id: u.id, name: u.name, email: u.email, role: u.role } });
});
router.post('/logout', (req, res) => { auth.clearCookie(res); res.json({ ok: true }); });

router.use(auth.requireAdmin());

router.get('/me', (req, res) => res.json({ user: req.user, uploads: { maxImageMB: config.maxImageMB, maxVideoMB: config.maxVideoMB } }));
router.post('/me', async (req, res) => {
  const name = str(req.body.name, 120);
  if (name) await q('UPDATE users SET name=? WHERE id=?', [name, req.user.id]);
  if (req.body.newPassword) {
    const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
    if (!(await auth.check(String(req.body.currentPassword || ''), u.password_hash))) return res.status(400).json({ error: 'Current password is wrong' });
    if (String(req.body.newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
    await q('UPDATE users SET password_hash=?, token_version=token_version+1 WHERE id=?', [await auth.hash(req.body.newPassword), u.id]);
    auth.setCookie(res, { ...u, token_version: u.token_version + 1 });
  }
  res.json({ ok: true });
});

/* ---------- dashboard ---------- */
router.get('/dashboard', async (req, res) => {
  const byStatus = await q('SELECT status, COUNT(*) c FROM orders GROUP BY status');
  const today = await one("SELECT COUNT(*) c, COALESCE(SUM(total),0) t FROM orders WHERE created_at >= CURDATE() AND status<>'cancelled'");
  const month = await one("SELECT COUNT(*) c, COALESCE(SUM(total),0) t FROM orders WHERE created_at >= DATE_FORMAT(NOW(),'%Y-%m-01') AND status<>'cancelled'");
  const products = await one('SELECT COUNT(*) c, SUM(active) a FROM products');
  const recent = await q('SELECT * FROM orders ORDER BY id DESC LIMIT 6');
  const draft = await one("SELECT updated_at FROM site_content WHERE name='draft'");
  const pub = await one("SELECT updated_at FROM site_content WHERE name='published'");
  res.json({
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.c])),
    today: { count: today.c, total: Number(today.t) }, month: { count: month.c, total: Number(month.t) },
    products: { total: products.c, active: Number(products.a || 0) },
    recent: recent.map(orders.toApi),
    unpublished: draft && pub && new Date(draft.updated_at) > new Date(pub.updated_at),
  });
});

/* ---------- site content ---------- */
router.get('/content', async (req, res) => {
  const d = await content.getContent('draft');
  const p = await content.getContent('published');
  res.json({ draft: d.data, draftUpdated: d.updated_at, publishedUpdated: p.updated_at, unpublished: JSON.stringify(d.data) !== JSON.stringify(p.data) });
});
router.put('/content', async (req, res) => {
  const data = req.body?.data;
  if (!data || typeof data !== 'object' || !Array.isArray(data.sections)) return res.status(400).json({ error: 'Invalid content' });
  await content.saveDraft(data, req.user.id);
  res.json({ ok: true });
});
router.post('/content/publish', async (req, res) => { await content.publish(req.user.id); res.json({ ok: true }); });
router.post('/content/discard', async (req, res) => {
  const p = await content.getContent('published');
  await content.saveDraft(p.data, req.user.id);
  res.json({ ok: true, draft: p.data });
});
router.post('/content/reset-defaults', auth.requireAdmin('owner'), async (req, res) => {
  await content.saveDraft(content.DEFAULT_CONTENT, req.user.id);
  res.json({ ok: true, draft: content.DEFAULT_CONTENT });
});
router.get('/content/revisions', async (req, res) => {
  const rows = await q('SELECT r.id, r.created_at, u.name FROM site_revisions r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 30');
  res.json({ revisions: rows });
});
router.post('/content/revisions/:id/restore', auth.requireAdmin('owner'), async (req, res) => {
  const r = await one('SELECT data FROM site_revisions WHERE id=?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  await content.saveDraft(JSON.parse(r.data), req.user.id);
  res.json({ ok: true, draft: JSON.parse(r.data) });
});

/* ---------- products ---------- */
// Bottle outline read from a photo in the admin (numbers only, limited size)
const rng = (v, a, z, d) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v !== null ? Math.max(a, Math.min(z, n)) : d; };
function cleanShape(s) {
  if (!s || !Array.isArray(s.pts) || s.pts.length < 6) return null;
  const n = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const pts = s.pts.slice(0, 200).map((p) => [n(p?.[0], 0, 5), n(p?.[1], 0, 50)]);
  const H = n(s.H, 0.5, 50);
  return { v: Math.round(n(s.v, 0, 99)), src: s.src === 'product' ? 'product' : s.src === 'photo' ? 'photo' : undefined, pts, H, capY: n(s.capY, 0, H), labelY0: n(s.labelY0, 0, H), labelY1: n(s.labelY1, 0, H) };
}

function productInput(b) {
  const name = str(b.name, 160);
  if (!name) throw Object.assign(new Error('Product name is required'), { status: 400 });
  const data = {
    kicker: str(b.kicker, 80), lead: str(b.lead, 600),
    chips: (Array.isArray(b.chips) ? b.chips : []).map((c) => str(c, 40)).filter(Boolean).slice(0, 6),
    features: (Array.isArray(b.features) ? b.features : []).map((c) => str(c, 80)).filter(Boolean).slice(0, 5),
    colors: Object.fromEntries(['bg', 'acc', 'c1', 'c2', 'tint'].map((k) => [k, /^#[0-9a-f]{6}$/i.test(b.colors?.[k]) ? b.colors[k] : '#ffe1ec'])),
    image: str(b.image, 400), label: str(b.label, 400),
    bottle: {
      body: /^#[0-9a-f]{6}$/i.test(b.bottle?.body) ? b.bottle.body : '#f4f4f4',
      cap: /^#[0-9a-f]{6}$/i.test(b.bottle?.cap) ? b.bottle.cap : '#f4f4f4',
      capMetal: Math.max(0, Math.min(1, Number(b.bottle?.capMetal) || 0)),
      front: Math.max(0, Math.min(1, Number(b.bottle?.front ?? 0.5))),
      labelScale: Math.max(0.3, Math.min(2.5, Number(b.bottle?.labelScale) || 1)),
      labelOffset: Math.max(-0.5, Math.min(0.5, Number(b.bottle?.labelOffset) || 0)),
      // colour tools (1 / 0 / 0.5 = normal)
      bright: rng(b.bottle?.bright, 0.4, 1.8, 1), light: rng(b.bottle?.light, 0.2, 2, 1), warm: rng(b.bottle?.warm, -1, 1, 0),
      shine: rng(b.bottle?.shine, 0, 1, 0.5), labelBright: rng(b.bottle?.labelBright, 0.4, 1.8, 1),
      photo: str(b.bottle?.photo, 400),
      useShape: b.bottle?.useShape !== false,
      shape: cleanShape(b.bottle?.shape),
    },
  };
  return { sku: str(b.sku, 60) || name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 40), name, price: money(b.price), old_price: b.old_price ? money(b.old_price) : null, active: b.active === false ? 0 : 1, data };
}
router.get('/products', async (req, res) => res.json({ products: await content.listProducts() }));
router.post('/products', async (req, res) => {
  const p = productInput(req.body);
  const max = await one('SELECT COALESCE(MAX(sort_order),0)+1 n FROM products');
  const r = await q('INSERT INTO products (sku,name,price,old_price,active,sort_order,data) VALUES (?,?,?,?,?,?,?)', [p.sku, p.name, p.price, p.old_price, p.active, max.n, JSON.stringify(p.data)]);
  res.json({ product: content.productRow(await one('SELECT * FROM products WHERE id=?', [r.insertId])) });
});
router.put('/products/:id', async (req, res) => {
  const p = productInput(req.body);
  await q('UPDATE products SET sku=?, name=?, price=?, old_price=?, active=?, data=? WHERE id=?', [p.sku, p.name, p.price, p.old_price, p.active, JSON.stringify(p.data), req.params.id]);
  res.json({ product: content.productRow(await one('SELECT * FROM products WHERE id=?', [req.params.id])) });
});
router.post('/products/:id/active', async (req, res) => {
  await q('UPDATE products SET active=? WHERE id=?', [req.body.active ? 1 : 0, req.params.id]);
  res.json({ ok: true });
});
router.post('/products/reorder', async (req, res) => {
  const ids = (req.body.ids || []).map(Number);
  for (let i = 0; i < ids.length; i++) await q('UPDATE products SET sort_order=? WHERE id=?', [i, ids[i]]);
  res.json({ ok: true });
});
router.delete('/products/:id', auth.requireAdmin('owner'), async (req, res) => {
  await q('DELETE FROM products WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

/* ---------- media ---------- */
fs.mkdirSync(config.uploadDir, { recursive: true });
const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/webm': '.webm' };
const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadDir,
    filename: (req, file, cb) => cb(null, Date.now().toString(36) + '-' + crypto.randomBytes(6).toString('hex') + TYPES[file.mimetype]),
  }),
  limits: { fileSize: Math.max(config.maxImageMB, config.maxVideoMB) * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(TYPES[file.mimetype] ? null : Object.assign(new Error('Only JPG, PNG, WEBP, GIF, MP4 or WEBM files'), { status: 400 }), !!TYPES[file.mimetype]),
});
const mediaRow = (m) => ({ ...m, url: '/uploads/' + m.filename });
router.get('/media', async (req, res) => {
  const kind = req.query.kind === 'video' ? 'video' : req.query.kind === 'image' ? 'image' : null;
  const rows = await q(`SELECT * FROM media ${kind ? 'WHERE kind=?' : ''} ORDER BY id DESC LIMIT 500`, kind ? [kind] : []);
  res.json({ media: rows.map(mediaRow) });
});
router.post('/media', (req, res, next) => upload.single('file')(req, res, async (e) => {
  try {
    if (e) return res.status(e.status || 400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : e.message });
    if (!req.file) return res.status(400).json({ error: 'No file' });
    const kind = req.file.mimetype.startsWith('video') ? 'video' : 'image';
    const limit = (kind === 'video' ? config.maxVideoMB : config.maxImageMB) * 1024 * 1024;
    if (req.file.size > limit) { fs.unlink(req.file.path, () => {}); return res.status(400).json({ error: `${kind === 'video' ? 'Videos' : 'Images'} must be under ${limit / 1048576} MB` }); }
    const r = await q('INSERT INTO media (filename,original_name,mime,kind,size,created_by) VALUES (?,?,?,?,?,?)', [req.file.filename, str(req.body.name || req.file.originalname, 255), req.file.mimetype, kind, req.file.size, req.user.id]);
    res.json({ media: mediaRow(await one('SELECT * FROM media WHERE id=?', [r.insertId])) });
  } catch (err) { next(err); }
}));
router.delete('/media/:id', async (req, res) => {
  const m = await one('SELECT * FROM media WHERE id=?', [req.params.id]);
  if (!m) return res.status(404).json({ error: 'Not found' });
  await q('DELETE FROM media WHERE id=?', [m.id]);
  fs.unlink(path.join(config.uploadDir, m.filename), () => {});
  res.json({ ok: true });
});

/* ---------- orders ---------- */
function orderFilters(qs) {
  const where = [];
  const vals = [];
  if (qs.status && orders.STATUSES.includes(qs.status)) { where.push('status=?'); vals.push(qs.status); }
  if (qs.q) { const s = '%' + str(qs.q, 80) + '%'; where.push('(order_no LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR whatsapp LIKE ?)'); vals.push(s, s, s, s); }
  if (qs.from) { where.push('created_at >= ?'); vals.push(qs.from); }
  if (qs.to) { where.push('created_at < DATE_ADD(?, INTERVAL 1 DAY)'); vals.push(qs.to); }
  return { w: where.length ? 'WHERE ' + where.join(' AND ') : '', vals };
}
router.get('/orders', async (req, res) => {
  const { w, vals } = orderFilters(req.query);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const total = (await one(`SELECT COUNT(*) c FROM orders ${w}`, vals)).c;
  const rows = await q(`SELECT * FROM orders ${w} ORDER BY id DESC LIMIT 50 OFFSET ?`, [...vals, (page - 1) * 50]);
  const counts = await q('SELECT status, COUNT(*) c FROM orders GROUP BY status');
  res.json({ orders: rows.map((r) => ({ ...orders.toApi(r), seen: !!r.seen })), total, page, pages: Math.max(1, Math.ceil(total / 50)), counts: Object.fromEntries(counts.map((c) => [c.status, c.c])) });
});
router.get('/orders/unseen', async (req, res) => res.json({ count: (await one('SELECT COUNT(*) c FROM orders WHERE seen=0')).c }));
router.post('/orders/seen', async (req, res) => { await q('UPDATE orders SET seen=1 WHERE seen=0'); res.json({ ok: true }); });
router.get('/orders/export.csv', async (req, res) => {
  const { w, vals } = orderFilters(req.query);
  const rows = await q(`SELECT * FROM orders ${w} ORDER BY id DESC LIMIT 20000`, vals);
  const cell = (v) => { const s = String(v ?? ''); return /^[=+\-@]/.test(s) ? `"'${s.replace(/"/g, '""')}"` : `"${s.replace(/"/g, '""')}"`; };
  const head = ['Order no', 'Date', 'Status', 'Customer', 'Phone', 'WhatsApp', 'Address', 'City', 'District', 'Items', 'Subtotal', 'Delivery', 'Discount', 'Total', 'Payment', 'Notes'];
  const lines = rows.map((r) => { const o = orders.toApi(r); return [o.order_no, new Date(r.created_at).toISOString().slice(0, 16).replace('T', ' '), o.status, o.customer.name, o.customer.phone, o.customer.whatsapp, o.shipping.address, o.shipping.city, o.shipping.district, o.items.map((i) => `${i.name} x${i.qty}`).join('; '), o.subtotal, o.delivery_fee, o.discount, o.total, o.payment.status, o.notes].map(cell).join(','); });
  res.set('Content-Disposition', `attachment; filename="novi-orders-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.type('text/csv').send('﻿' + head.map(cell).join(',') + '\n' + lines.join('\n'));
});
router.get('/orders/:id', async (req, res) => {
  const r = await one('SELECT * FROM orders WHERE id=?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  const events = await q('SELECT * FROM order_events WHERE order_id=? ORDER BY id DESC', [r.id]);
  if (!r.seen) await q('UPDATE orders SET seen=1 WHERE id=?', [r.id]);
  res.json({ order: orders.toApi(r), events });
});
router.patch('/orders/:id', async (req, res) => {
  try {
    const o = await orders.update(Number(req.params.id), req.body || {}, actor(req), 'admin');
    if (!o) return res.status(404).json({ error: 'Not found' });
    res.json({ order: o });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
router.delete('/orders/:id', auth.requireAdmin('owner'), async (req, res) => {
  await q('DELETE FROM order_events WHERE order_id=?', [req.params.id]);
  await q('DELETE FROM orders WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});
router.get('/orders/:id/invoice', async (req, res) => {
  const r = await one('SELECT * FROM orders WHERE id=?', [req.params.id]);
  if (!r) return res.status(404).send('Not found');
  const o = orders.toApi(r);
  const { data: c } = await content.getContent('published');
  const rs = (n) => (o.currency === 'LKR' ? 'Rs. ' : o.currency + ' ') + Number(n).toLocaleString('en-LK', { minimumFractionDigits: 2 });
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.order_no)}</title><style>
  body{font:14px/1.5 Arial,sans-serif;color:#222;max-width:760px;margin:30px auto;padding:0 20px}h1{margin:0;font-size:26px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}td.n,th.n{text-align:right}.top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}.box{background:#fafafa;border:1px solid #eee;border-radius:8px;padding:12px 14px}.tot td{border:0;padding:4px 8px}.big{font-size:18px;font-weight:bold}img{height:60px}@media print{button{display:none}}
  </style></head><body><button onclick="print()" style="float:right;padding:8px 16px">Print</button>
  <div class="top"><div>${c.theme?.logo ? `<img src="${esc(c.theme.logo)}" alt="">` : ''}<h1>Invoice</h1><div>${esc(o.order_no)} · ${esc(new Date(r.created_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }))}</div></div>
  <div class="box"><b>${esc(o.customer.name)}</b><br>${esc(o.customer.phone)}<br>${esc(o.shipping.address)}<br>${esc(o.shipping.city)}${o.shipping.district ? ', ' + esc(o.shipping.district) : ''}</div></div>
  <table><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit</th><th class="n">Total</th></tr>${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${rs(i.unit_price)}</td><td class="n">${rs(i.line_total)}</td></tr>`).join('')}</table>
  <table class="tot"><tr><td class="n">Subtotal</td><td class="n" style="width:160px">${rs(o.subtotal)}</td></tr><tr><td class="n">Delivery</td><td class="n">${rs(o.delivery_fee)}</td></tr>${o.discount ? `<tr><td class="n">Discount</td><td class="n">-${rs(o.discount)}</td></tr>` : ''}<tr class="big"><td class="n">Total (${o.payment.method.toUpperCase()})</td><td class="n">${rs(o.total)}</td></tr></table>
  ${o.shipping.note ? `<p><b>Note:</b> ${esc(o.shipping.note)}</p>` : ''}
  <p style="margin-top:40px;color:#666">${esc((c.contact?.brandLine) || '')}<br>${esc(c.contact?.phone || '')} · ${esc(c.contact?.email || '')}</p>
  <script>setTimeout(()=>print(),400)</script></body></html>`);
});

/* ---------- users (owner) ---------- */
const owner = auth.requireAdmin('owner');
router.get('/users', owner, async (req, res) => res.json({ users: await q('SELECT id,name,email,role,active,last_login_at,created_at FROM users ORDER BY id') }));
router.post('/users', owner, async (req, res) => {
  const email = str(req.body.email, 190).toLowerCase();
  const name = str(req.body.name, 120);
  const pw = String(req.body.password || '');
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter a name and a valid email' });
  if (pw.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (await one('SELECT id FROM users WHERE email=?', [email])) return res.status(400).json({ error: 'That email already has a login' });
  await q('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [name, email, await auth.hash(pw), req.body.role === 'owner' ? 'owner' : 'editor']);
  res.json({ ok: true });
});
router.put('/users/:id', owner, async (req, res) => {
  const id = Number(req.params.id);
  const u = await one('SELECT * FROM users WHERE id=?', [id]);
  if (!u) return res.status(404).json({ error: 'Not found' });
  const role = req.body.role === 'owner' ? 'owner' : 'editor';
  const active = req.body.active === false ? 0 : 1;
  if (u.role === 'owner' && (role !== 'owner' || !active)) {
    const owners = await one("SELECT COUNT(*) c FROM users WHERE role='owner' AND active=1");
    if (owners.c <= 1) return res.status(400).json({ error: 'There must be at least one active Owner' });
  }
  await q('UPDATE users SET name=?, role=?, active=?, token_version=token_version+? WHERE id=?', [str(req.body.name, 120) || u.name, role, active, active ? 0 : 1, id]);
  if (req.body.password) {
    if (String(req.body.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    await q('UPDATE users SET password_hash=?, token_version=token_version+1 WHERE id=?', [await auth.hash(req.body.password), id]);
  }
  res.json({ ok: true });
});
router.delete('/users/:id', owner, async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: "You can't delete your own login" });
  const u = await one('SELECT role FROM users WHERE id=?', [id]);
  if (u?.role === 'owner' && (await one("SELECT COUNT(*) c FROM users WHERE role='owner'")).c <= 1) return res.status(400).json({ error: 'There must be at least one Owner' });
  await q('DELETE FROM users WHERE id=?', [id]);
  res.json({ ok: true });
});

/* ---------- API keys + webhook (owner) ---------- */
const SCOPES = ['orders:read', 'orders:write', 'products:read'];
router.get('/keys', owner, async (req, res) => res.json({ keys: await q('SELECT id,name,prefix,scopes,last_used_at,revoked_at,created_at FROM api_keys ORDER BY id DESC'), scopes: SCOPES }));
router.post('/keys', owner, async (req, res) => {
  const name = str(req.body.name, 120);
  const scopes = (req.body.scopes || []).filter((s) => SCOPES.includes(s));
  if (!name) return res.status(400).json({ error: 'Give the key a name' });
  if (!scopes.length) return res.status(400).json({ error: 'Pick at least one permission' });
  const key = 'nvk_live_' + randomToken(32);
  await q('INSERT INTO api_keys (name,prefix,key_hash,scopes,created_by) VALUES (?,?,?,?,?)', [name, key.slice(0, 13), sha256(key), scopes.join(','), req.user.id]);
  res.json({ key });
});
router.delete('/keys/:id', owner, async (req, res) => { await q('UPDATE api_keys SET revoked_at=NOW() WHERE id=? AND revoked_at IS NULL', [req.params.id]); res.json({ ok: true }); });

router.get('/webhook', owner, async (req, res) => {
  const cfg = await webhooks.getConfig();
  const deliveries = await q('SELECT id,delivery_id,event,order_no,status,attempts,last_status,last_error,next_attempt_at,created_at FROM webhook_deliveries ORDER BY id DESC LIMIT 100');
  res.json({ webhook: { url: cfg.url, enabled: !!cfg.enabled, events: cfg.events || webhooks.EVENTS, hasSecret: !!cfg.secret, secretHint: cfg.secret ? '••••' + cfg.secret.slice(-4) : '' }, events: webhooks.EVENTS, deliveries });
});
router.put('/webhook', owner, async (req, res) => {
  const cur = await webhooks.getConfig();
  const url = str(req.body.url, 500);
  if (url && !/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'The webhook URL must start with https://' });
  const next = { url, enabled: !!req.body.enabled, events: (req.body.events || webhooks.EVENTS).filter((e) => webhooks.EVENTS.includes(e)), secret: req.body.secret ? str(req.body.secret, 200) : cur.secret || '' };
  if (next.enabled && (!next.url || !next.secret)) return res.status(400).json({ error: 'Add the webhook URL and secret before turning it on' });
  await setSetting('webhook', next);
  res.json({ ok: true });
});
router.post('/webhook/test', owner, async (req, res) => {
  const cfg = await webhooks.getConfig();
  if (!cfg.url) return res.status(400).json({ error: 'Save a webhook URL first' });
  await webhooks.enqueue('ping', null, 'admin');
  await new Promise((r) => setTimeout(r, 2500));
  const last = await one("SELECT status,last_status,last_error FROM webhook_deliveries WHERE event='ping' ORDER BY id DESC LIMIT 1");
  res.json({ result: last });
});
router.post('/webhook/deliveries/:id/retry', owner, async (req, res) => {
  await q("UPDATE webhook_deliveries SET status='pending', next_attempt_at=NOW() WHERE id=?", [req.params.id]);
  webhooks.runDue().catch(() => {});
  res.json({ ok: true });
});

router.use((e, req, res, _next) => {
  if (e.status && e.status < 500) return res.status(e.status).json({ error: e.message });
  console.error('[admin]', e);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

module.exports = router;
