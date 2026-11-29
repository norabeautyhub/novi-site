// Outgoing webhooks (website → NoviTech WA). Signed with HMAC-SHA256, retried with back-off.
const crypto = require('crypto');
const { q, getSetting } = require('./db');
const { uuid } = require('./util');

const RETRY_SECONDS = [60, 300, 1800, 7200, 43200]; // 1m, 5m, 30m, 2h, 12h
const EVENTS = ['order.created', 'order.updated', 'order.status_changed'];

async function getConfig() {
  return (await getSetting('webhook', null)) || { url: '', secret: '', enabled: false, events: EVENTS };
}

async function enqueue(event, order, changedBy) {
  const cfg = await getConfig();
  if (event !== 'ping' && (!cfg.enabled || !cfg.url || !(cfg.events || EVENTS).includes(event))) return;
  const id = uuid();
  const payload = { event, changed_by: changedBy || null, data: event === 'ping' ? { message: 'Test webhook from the NOVI website' } : { order } };
  await q('INSERT INTO webhook_deliveries (delivery_id,event,order_no,payload,next_attempt_at) VALUES (?,?,?,?,NOW())', [id, event, order?.order_no || null, JSON.stringify(payload)]);
  setImmediate(() => runDue().catch(() => {}));
  return id;
}

function signature(secret, ts, raw) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(ts + '.' + raw).digest('hex');
}

async function send(row, cfg) {
  const ts = Math.floor(Date.now() / 1000);
  const body = { ...JSON.parse(row.payload), delivered_at: new Date().toISOString() };
  const raw = JSON.stringify({ event: body.event, delivered_at: body.delivered_at, changed_by: body.changed_by, data: body.data });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'NOVI-Website-Webhook/1.0',
        'X-Novi-Event': row.event,
        'X-Novi-Delivery': row.delivery_id,
        'X-Novi-Timestamp': String(ts),
        'X-Novi-Signature': signature(cfg.secret || '', ts, raw),
      },
      body: raw,
      signal: ctrl.signal,
    });
    return { ok: res.ok, status: res.status, error: res.ok ? null : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, status: null, error: e.name === 'AbortError' ? 'Timed out after 10s' : String(e.message || e).slice(0, 300) };
  } finally { clearTimeout(t); }
}

let running = false;
async function runDue() {
  if (running) return;
  running = true;
  try {
    const cfg = await getConfig();
    if (!cfg.url) return;
    const due = await q("SELECT * FROM webhook_deliveries WHERE status IN ('pending','retrying') AND next_attempt_at <= NOW() ORDER BY id LIMIT 20");
    for (const row of due) {
      const r = await send(row, cfg);
      const attempts = row.attempts + 1;
      if (r.ok) {
        await q("UPDATE webhook_deliveries SET status='delivered', attempts=?, last_status=?, last_error=NULL WHERE id=?", [attempts, r.status, row.id]);
      } else if (attempts > RETRY_SECONDS.length) {
        await q("UPDATE webhook_deliveries SET status='failed', attempts=?, last_status=?, last_error=? WHERE id=?", [attempts, r.status, r.error, row.id]);
      } else {
        await q("UPDATE webhook_deliveries SET status='retrying', attempts=?, last_status=?, last_error=?, next_attempt_at=DATE_ADD(NOW(), INTERVAL ? SECOND) WHERE id=?", [attempts, r.status, r.error, RETRY_SECONDS[attempts - 1], row.id]);
      }
    }
    await q('DELETE FROM webhook_deliveries WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)');
  } finally { running = false; }
}

function start() {
  setInterval(() => runDue().catch((e) => console.error('[webhooks]', e.message)), 20000).unref();
}

module.exports = { EVENTS, getConfig, enqueue, runDue, start, signature };
