const express = require('express');
const fs = require('fs');
const path = require('path');
const { getContent, listProducts } = require('../content');
const orders = require('../orders');
const { esc, rateLimit, clientIp } = require('../util');
const config = require('../config');

const router = express.Router();
const assetVer = require('../assetver');
const TEMPLATE = path.join(__dirname, '..', '..', 'views', 'site.html');
let tpl = fs.readFileSync(TEMPLATE, 'utf8');
if (!config.isProd) fs.watchFile(TEMPLATE, { interval: 1000 }, () => { tpl = fs.readFileSync(TEMPLATE, 'utf8'); });

const FONT_WEIGHTS = { heading: 'ital,wght@0,500;0,700;1,500', body: 'wght@300;400;500;600', script: '', brand: 'wght@500;700' };
function fontsUrl(fonts) {
  const fams = new Map();
  for (const [role, name] of Object.entries(fonts || {})) {
    if (!name) continue;
    const w = FONT_WEIGHTS[role];
    fams.set(name, w || fams.get(name) || '');
  }
  fams.set('Noto Sans Sinhala', 'wght@500;700');
  const parts = [...fams].map(([n, w]) => 'family=' + encodeURIComponent(n).replace(/%20/g, '+') + (w ? ':' + w : ''));
  return 'https://fonts.googleapis.com/css2?' + parts.join('&') + '&display=swap';
}

// JSON inside <script> must not be able to close the tag.
const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

async function renderSite(req, res, next) {
  try {
    const preview = req.query.preview !== undefined && req.user;
    const { data: content } = await getContent(preview ? 'draft' : 'published');
    const products = await listProducts({ activeOnly: !preview });
    const site = { content, products: products.filter((p) => p.active), districts: orders.DISTRICTS, preview: !!preview };
    const base = config.siteUrl || `${req.protocol}://${req.get('host')}`;
    const share = content.seo?.shareImage || content.theme?.logo || '';
    const html = tpl
      .replaceAll('{{TITLE}}', esc(content.seo?.title || 'NOVI'))
      .replaceAll('{{DESCRIPTION}}', esc(content.seo?.description || ''))
      .replaceAll('{{SHARE_IMAGE}}', esc(share.startsWith('http') ? share : base + share))
      .replaceAll('{{URL}}', esc(base + '/'))
      .replaceAll('{{FONTS_URL}}', esc(fontsUrl(content.theme?.fonts)))
      .replace(/\{\{V\}\}/g, assetVer.get())
      .replace('{{SITE_DATA}}', safeJson(site))
      .replace('{{PREVIEW_BAR}}', preview ? '<div class="preview-bar">Draft preview — only you can see this. <a href="/admin/#/site">Back to editor</a></div>' : '');
    res.set('Cache-Control', preview ? 'no-store' : 'public, max-age=60');
    res.type('html').send(html);
  } catch (e) { next(e); }
}

router.get('/', renderSite);

router.post('/api/orders', express.json({ limit: '50kb' }), async (req, res, next) => {
  try {
    const ip = clientIp(req);
    const rl = rateLimit('order:' + ip, 6, 10 * 60 * 1000);
    if (!rl.ok) return res.status(429).json({ error: 'Too many orders from your connection. Please try again in a few minutes or contact us on WhatsApp.' });
    if (req.body.website) return res.json({ order_no: 'NV-0', total: 0 }); // honeypot: bots fill hidden fields
    const r = await orders.createFromCheckout(req.body || {}, ip);
    if (r.errors) return res.status(422).json({ error: 'Please check the highlighted fields', fields: r.errors });
    res.json({ order_no: r.order.order_no, total: r.order.total, subtotal: r.order.subtotal, delivery_fee: r.order.delivery_fee, items: r.order.items });
  } catch (e) { next(e); }
});

router.get('/health', (_req, res) => res.json({ ok: true }));

module.exports = router;
