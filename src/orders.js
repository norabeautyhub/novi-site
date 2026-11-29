const { q, one, pool } = require('./db');
const { getContent, productRow } = require('./content');
const { normPhone, validPhone, money, str } = require('./util');
const webhooks = require('./webhooks');

const STATUSES = ['new', 'confirmed', 'packing', 'shipped', 'delivered', 'cancelled'];
const DISTRICTS = ['Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya'];

function toApi(r) {
  const tz = (d) => (d ? new Date(d).toISOString() : null);
  return {
    id: r.id,
    order_no: r.order_no,
    status: r.status,
    created_at: tz(r.created_at),
    updated_at: tz(r.updated_at),
    source: r.source,
    customer: { name: r.customer_name, phone: r.phone, whatsapp: r.whatsapp || r.phone, email: r.email || null },
    shipping: { address: r.address, city: r.city || '', district: r.district || '', note: r.ship_note || '' },
    items: JSON.parse(r.items || '[]'),
    subtotal: Number(r.subtotal),
    delivery_fee: Number(r.delivery_fee),
    discount: Number(r.discount),
    total: Number(r.total),
    currency: r.currency,
    payment: { method: r.payment_method, status: r.payment_status },
    notes: r.notes || '',
    tracking: r.tracking ? JSON.parse(r.tracking) : null,
  };
}

const deliveryFor = (subtotal, ordering) => {
  const fee = money(ordering.deliveryFee || 0);
  if (Number(ordering.freeOver) > 0 && subtotal >= Number(ordering.freeOver)) return 0;
  return fee;
};

async function event(orderId, type, message, actor) {
  await q('INSERT INTO order_events (order_id,type,message,actor) VALUES (?,?,?,?)', [orderId, type, str(message, 500), str(actor, 120)]);
}

// Customer checkout → new order. Prices always come from the database, never from the browser.
async function createFromCheckout(body, ip) {
  const errors = {};
  const name = str(body.name, 160);
  const phone = normPhone(body.phone);
  const whatsapp = body.whatsapp ? normPhone(body.whatsapp) : phone;
  const address = str(body.address, 500);
  const city = str(body.city, 120);
  const district = DISTRICTS.includes(body.district) ? body.district : '';
  const email = str(body.email, 190);
  if (name.length < 2) errors.name = 'Please enter your name';
  if (!validPhone(phone)) errors.phone = 'Please enter a valid phone number';
  if (body.whatsapp && !validPhone(whatsapp)) errors.whatsapp = 'Please enter a valid WhatsApp number';
  if (address.length < 6) errors.address = 'Please enter your delivery address';
  if (!city) errors.city = 'Please enter your city';
  if (!district) errors.district = 'Please choose your district';
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'Please check your email';

  const wanted = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  const ids = [...new Set(wanted.map((i) => Number(i.product_id)).filter(Boolean))];
  const rows = ids.length ? await q(`SELECT * FROM products WHERE active=1 AND id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const byId = new Map(rows.map((r) => [r.id, productRow(r)]));
  const items = [];
  for (const w of wanted) {
    const p = byId.get(Number(w.product_id));
    const qty = Math.max(1, Math.min(20, parseInt(w.qty, 10) || 1));
    if (!p) continue;
    const ex = items.find((i) => i.product_id === p.id);
    if (ex) { ex.qty = Math.min(20, ex.qty + qty); ex.line_total = money(ex.qty * ex.unit_price); continue; }
    items.push({ product_id: p.id, sku: p.sku, name: p.name, variant: null, qty, unit_price: p.price, line_total: money(qty * p.price) });
  }
  if (!items.length) errors.items = 'Your cart is empty';
  if (Object.keys(errors).length) return { errors };

  const { data: content } = await getContent('published');
  const subtotal = money(items.reduce((s, i) => s + i.line_total, 0));
  const fee = deliveryFor(subtotal, content.ordering || {});
  const total = money(subtotal + fee);

  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      `INSERT INTO orders (customer_name,phone,whatsapp,email,address,city,district,ship_note,items,subtotal,delivery_fee,discount,total,currency,payment_method,payment_status,notes,source,ip)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?,?,'cod','pending','', 'website', ?)`,
      [name, phone, whatsapp, email || null, address, city, district, str(body.note, 500), JSON.stringify(items), subtotal, fee, total, content.ordering?.currency || 'LKR', ip]
    );
    id = r.insertId;
    await conn.query('UPDATE orders SET order_no=? WHERE id=?', ['NV-' + (1000 + id), id]);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  await event(id, 'created', 'Order placed on the website', 'customer');
  const order = toApi(await one('SELECT * FROM orders WHERE id=?', [id]));
  webhooks.enqueue('order.created', order, 'customer').catch(() => {});
  return { order };
}

function recalc(items, deliveryFee, discount) {
  const clean = items.map((i) => {
    const qty = Math.max(1, Math.min(999, parseInt(i.qty, 10) || 1));
    const unit = money(i.unit_price);
    return { product_id: i.product_id ? Number(i.product_id) : null, sku: str(i.sku, 60), name: str(i.name, 160), variant: i.variant ? str(i.variant, 80) : null, qty, unit_price: unit, line_total: money(qty * unit) };
  }).filter((i) => i.name);
  const subtotal = money(clean.reduce((s, i) => s + i.line_total, 0));
  const fee = money(deliveryFee);
  const disc = money(discount);
  return { items: clean, subtotal, delivery_fee: fee, discount: disc, total: money(Math.max(0, subtotal + fee - disc)) };
}

// Admin or API update. actor = 'admin:Name' | 'api:KeyName'
async function update(id, patch, actor, changedBy) {
  const cur = await one('SELECT * FROM orders WHERE id=?', [id]);
  if (!cur) return null;
  const sets = [];
  const vals = [];
  const set = (col, v) => { sets.push(col + '=?'); vals.push(v); };
  let statusChanged = false;

  if (patch.status && patch.status !== cur.status) {
    if (!STATUSES.includes(patch.status)) throw Object.assign(new Error('Invalid status'), { code: 'validation_error' });
    set('status', patch.status);
    statusChanged = true;
  }
  if (patch.customer) {
    const c = patch.customer;
    if (c.name !== undefined) set('customer_name', str(c.name, 160));
    if (c.phone !== undefined) { const p = normPhone(c.phone); if (!validPhone(p)) throw Object.assign(new Error('Invalid phone'), { code: 'validation_error' }); set('phone', p); }
    if (c.whatsapp !== undefined) set('whatsapp', c.whatsapp ? normPhone(c.whatsapp) : null);
    if (c.email !== undefined) set('email', str(c.email, 190) || null);
  }
  if (patch.shipping) {
    const s = patch.shipping;
    if (s.address !== undefined) set('address', str(s.address, 500));
    if (s.city !== undefined) set('city', str(s.city, 120));
    if (s.district !== undefined) set('district', str(s.district, 60));
    if (s.note !== undefined) set('ship_note', str(s.note, 500));
  }
  if (patch.items || patch.delivery_fee !== undefined || patch.discount !== undefined) {
    const t = recalc(patch.items || JSON.parse(cur.items), patch.delivery_fee ?? cur.delivery_fee, patch.discount ?? cur.discount);
    if (!t.items.length) throw Object.assign(new Error('An order needs at least one item'), { code: 'validation_error' });
    set('items', JSON.stringify(t.items)); set('subtotal', t.subtotal); set('delivery_fee', t.delivery_fee); set('discount', t.discount); set('total', t.total);
  }
  if (patch.payment_status) set('payment_status', patch.payment_status === 'paid' ? 'paid' : 'pending');
  if (patch.notes !== undefined) set('notes', str(patch.notes, 5000));
  if (patch.tracking !== undefined) {
    const t = patch.tracking;
    set('tracking', t ? JSON.stringify({ courier: str(t.courier, 80), waybill: str(t.waybill, 80), url: str(t.url, 400) }) : null);
  }
  if (!sets.length && !patch.note) return toApi(cur);
  if (sets.length) await q(`UPDATE orders SET ${sets.join(',')}, updated_at=NOW() WHERE id=?`, [...vals, id]);
  if (statusChanged) await event(id, 'status', `Status: ${cur.status} → ${patch.status}`, actor);
  else if (sets.length) await event(id, 'edited', 'Order details updated', actor);
  if (patch.note) await event(id, 'note', patch.note, actor);
  const order = toApi(await one('SELECT * FROM orders WHERE id=?', [id]));
  webhooks.enqueue(statusChanged ? 'order.status_changed' : 'order.updated', order, changedBy).catch(() => {});
  return order;
}

module.exports = { STATUSES, DISTRICTS, toApi, createFromCheckout, update, event, deliveryFor };
