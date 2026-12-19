import { html, render, useState, useEffect, useRef, useCallback } from './vendor/preact-htm.js';

/* ================= helpers ================= */
async function api(path, { method = 'GET', body, form } = {}) {
  const opt = { method, headers: { 'X-Requested-With': 'novi-admin' }, credentials: 'same-origin' };
  if (form) opt.body = form;
  else if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch('/admin/api' + path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Request failed'); e.status = r.status; throw e; }
  return j;
}
const rs = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-LK');
const dt = (d) => (d ? new Date(d).toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const clone = (o) => JSON.parse(JSON.stringify(o));
const STATUSES = ['new', 'confirmed', 'packing', 'shipped', 'delivered', 'cancelled'];
const SLABEL = { new: 'New', confirmed: 'Confirmed', packing: 'Packing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
const FONTS = { heading: ['Playfair Display', 'Cormorant Garamond', 'Lora', 'Marcellus', 'DM Serif Display', 'Prata', 'Cinzel'], body: ['Poppins', 'DM Sans', 'Inter', 'Nunito', 'Montserrat', 'Lato', 'Jost'], script: ['Great Vibes', 'Allura', 'Parisienne', 'Dancing Script', 'Pinyon Script', 'Sacramento'], brand: ['Cinzel', 'Marcellus', 'Playfair Display', 'Bodoni Moda', 'Italiana'] };
const ICONS = ['truck', 'chat', 'leaf', 'user', 'heart', 'star', 'shield', 'gift', 'clock'];
const SEC_NAMES = { hero: 'Hero (top banner)', marquee: 'Gold ribbon', story: 'Story', products: 'Products', ingredients: 'Ingredients', why: 'Why choose us', order: 'Order section' };

const TEXT_GROUPS = [
  ['Buttons', [['addToCart', 'Add to cart'], ['orderWhatsApp', 'Order on WhatsApp'], ['orderShort', 'Order'], ['whatsappBtn', 'WhatsApp'], ['viewCart', 'View cart'], ['orderNow', 'Order now'], ['added', 'added to your cart']]],
  ['Cart', [['cartTitle', 'Your cart'], ['cartEmpty', 'Your cart is empty.'], ['browse', 'Browse products'], ['checkout', 'Checkout'], ['remove', 'Remove'], ['subtotal', 'Subtotal'], ['delivery', 'Delivery'], ['free', 'Free'], ['total', 'Total']]],
  ['Checkout form', [['detailsTitle', 'Delivery details'], ['fName', 'Full name'], ['fPhone', 'Phone'], ['fPhonePh', '07X XXX XXXX'], ['fWhatsapp', 'WhatsApp (if different)'], ['fWhatsappPh', 'Optional'], ['fAddress', 'Delivery address'], ['fCity', 'City'], ['fDistrict', 'District'], ['fChoose', 'Choose…'], ['fNote', 'Note (optional)'], ['fNotePh', 'Landmark, best time to call…'], ['payment', 'Payment'], ['placeOrder', 'Place order'], ['placing', 'Placing order…'], ['backToCart', 'Back to cart'], ['orderError', 'Could not place the order. Please try again.'], ['offline', 'No connection. Please check your internet and try again.']]],
  ['After the order', [['orderPlaced', 'Order placed'], ['thanks', 'Thank you!'], ['confirmWhatsApp', 'Confirm on WhatsApp'], ['continueShopping', 'Continue shopping']]],
  ['Other words on the page', [['callLine', 'Prefer to call?'], ['dragTurn', 'Drag to turn'], ['scrollHint', 'SCROLL'], ['scrollGo', 'Scroll'], ['visit', 'Visit'], ['contact', 'Contact'], ['whatsappUs', 'WhatsApp us']]],
  ['WhatsApp messages', [['waGeneral', 'Hi NOVI! I would like to know more about your products.'], ['waProduct', 'Hi NOVI! I would like to order {product} ({price}).'], ['waPlaced', 'Hi NOVI! I placed order {order}.']]],
];
let toastSet;
const toast = (msg, err) => toastSet && toastSet((t) => [...t, { id: Math.random(), msg, err }]);
function Toasts() {
  const [list, set] = useState([]);
  toastSet = set;
  useEffect(() => { if (!list.length) return; const t = setTimeout(() => set((l) => l.slice(1)), 3200); return () => clearTimeout(t); }, [list]);
  return html`<div class="toasts">${list.map((t) => html`<div class=${'toast' + (t.err ? ' err' : '')} key=${t.id}>${t.msg}</div>`)}</div>`;
}
const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); throw e; } };

/* image processing in the browser: resize, optional white-background removal, convert to webp */
async function processImage(file, { maxW = 2000, removeBg = false, bottle = false } = {}) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const sc = Math.min(1, maxW / img.naturalWidth);
  const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  if (removeBg) {
    // same careful cut-out as the Bottle Builder: keeps a white cap whole and drops the floor shadow
    try {
      const cut = await removeBackground(img, { x: 0, y: 0, w: 1, h: 1 }, { symmetric: bottle });
      const k2 = Math.min(1, maxW / cut.width); c.width = Math.round(cut.width * k2); c.height = Math.round(cut.height * k2);
      x.clearRect(0, 0, c.width, c.height); x.drawImage(cut, 0, 0, c.width, c.height);
    } catch (e) { console.warn('cut-out failed', e); /* keep the photo as it is */ }
  }
  const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.88));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
}

/* ================= ui pieces ================= */
function Modal({ title, onClose, children, foot, size }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return html`<div class="ov"><div class=${'modal ' + (size || '')} role="dialog" aria-modal="true">
    <div class="mh"><h2>${title}</h2><button class="x" onClick=${onClose} aria-label="Close">×</button></div>
    <div class="mb">${children}</div>${foot ? html`<div class="mf">${foot}</div>` : null}</div></div>`;
}
let confirmSet;
const confirmBox = (msg, okLabel = 'Yes, continue', danger = true) => new Promise((res) => confirmSet({ msg, okLabel, danger, res }));
function Confirm() {
  const [c, set] = useState(null);
  confirmSet = set;
  if (!c) return null;
  const done = (v) => { set(null); c.res(v); };
  return html`<${Modal} title="Please confirm" onClose=${() => done(false)} foot=${html`<button class="btn" onClick=${() => done(false)}>Cancel</button><button class=${'btn ' + (c.danger ? 'd' : 'p')} onClick=${() => done(true)}>${c.okLabel}</button>`}><p style="margin:0">${c.msg}</p><//>`;
}
const F = ({ label, hint, children }) => html`<label class="f"><span>${label}${hint ? html` <span class="hint">— ${hint}</span>` : null}</span>${children}</label>`;
const Text = ({ label, hint, value, onChange, multi, ph, type = 'text' }) => html`<${F} label=${label} hint=${hint}>${multi
  ? html`<textarea value=${value ?? ''} placeholder=${ph || ''} onInput=${(e) => onChange(e.target.value)}></textarea>`
  : html`<input type=${type} value=${value ?? ''} placeholder=${ph || ''} onInput=${(e) => onChange(type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />`}<//>`;
const Sel = ({ label, hint, value, onChange, options }) => html`<${F} label=${label} hint=${hint}><select value=${value} onChange=${(e) => onChange(e.target.value)}>${options.map((o) => html`<option value=${Array.isArray(o) ? o[0] : o}>${Array.isArray(o) ? o[1] : o}</option>`)}</select><//>`;
const Tog = ({ label, value, onChange }) => html`<span class=${'tog' + (value ? ' on' : '')} role="switch" aria-checked=${!!value} tabindex="0" onClick=${() => onChange(!value)} onKeyDown=${(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), onChange(!value))}><i></i>${label}</span>`;
const Seg = ({ value, onChange, options }) => html`<div class="seg">${options.map(([v, l]) => html`<button type="button" class=${value === v ? 'on' : ''} onClick=${() => onChange(v)}>${l}</button>`)}</div>`;
const Color = ({ label, value, onChange }) => html`<${F} label=${label}><div class="colr"><input type="color" value=${/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'} onInput=${(e) => onChange(e.target.value)} /><input type="text" value=${value || ''} onInput=${(e) => onChange(e.target.value)} /></div><//>`;

function ListEd({ items = [], onChange, renderItem, make, addLabel = 'Add', title = (i) => 'Item ' + (i + 1), max = 50 }) {
  const mv = (i, d) => { const a = [...items]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  return html`<div>${items.map((it, i) => html`<div class="li" key=${i}><div class="lh"><b>${title(i, it)}</b>
    <button type="button" class="btn sm ic" title="Move up" onClick=${() => mv(i, -1)}>↑</button><button type="button" class="btn sm ic" title="Move down" onClick=${() => mv(i, 1)}>↓</button>
    <button type="button" class="btn sm ic d" title="Remove" onClick=${() => onChange(items.filter((_, j) => j !== i))}>✕</button></div>
    ${renderItem(it, (v) => { const a = [...items]; a[i] = typeof v === 'function' ? v(a[i]) : v; onChange(a); }, i)}</div>`)}
    ${items.length < max ? html`<button type="button" class="btn sm" onClick=${() => onChange([...items, make()])}>+ ${addLabel}</button>` : null}</div>`;
}
const StrList = ({ label, items, onChange, addLabel }) => html`<${F} label=${label}><${ListEd} items=${items} onChange=${onChange} make=${() => ''} addLabel=${addLabel || 'Add'} title=${(i) => '#' + (i + 1)}
  renderItem=${(v, set) => html`<input type="text" value=${v} onInput=${(e) => set(e.target.value)} />`} /><//>`;

/* ================= media ================= */
let mediaLimits = { maxImageMB: 10, maxVideoMB: 80 };
function Uploader({ kind, onDone, defaultBg = false, maxW = 2000 }) {
  const [busy, setBusy] = useState(''); const [bg, setBg] = useState(defaultBg); const [over, setOver] = useState(false);
  const ref = useRef();
  const accept = kind === 'video' ? 'video/mp4,video/webm' : kind === 'image' ? 'image/*' : 'image/*,video/mp4,video/webm';
  async function go(files) {
    for (const f0 of files) {
      try {
        const isV = f0.type.startsWith('video');
        if (isV && f0.size > mediaLimits.maxVideoMB * 1048576) throw new Error(`Video is too large. Keep videos under ${mediaLimits.maxVideoMB} MB (1080p, 10–20 seconds).`);
        setBusy(isV ? 'Uploading video…' : 'Preparing image…');
        const f = isV ? f0 : await processImage(f0, { maxW, removeBg: bg, bottle: !!defaultBg });
        setBusy('Uploading…');
        const fd = new FormData(); fd.append('file', f); fd.append('name', f0.name);
        const r = await api('/media', { method: 'POST', form: fd });
        onDone && onDone(r.media);
      } catch (e) { toast(e.message, true); }
    }
    setBusy('');
  }
  return html`<div class=${'drop' + (over ? ' on' : '')} onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { e.preventDefault(); setOver(false); go([...e.dataTransfer.files]); }}>
    <input ref=${ref} type="file" accept=${accept} multiple hidden onChange=${(e) => { go([...e.target.files]); e.target.value = ''; }} />
    <div class="row" style="justify-content:center"><button type="button" class="btn p" disabled=${!!busy} onClick=${() => ref.current.click()}>${busy || 'Upload ' + (kind === 'video' ? 'video' : kind === 'image' ? 'image' : 'files')}</button>
    ${kind !== 'video' ? html`<${Tog} label=${defaultBg ? 'Remove background (keeps the bottle whole, drops the shadow)' : 'Remove background'} value=${bg} onChange=${setBg} />` : null}</div>
    <div class="small muted" style="margin-top:8px">Drag files here or click upload. Images are resized and converted to WEBP automatically${kind !== 'image' ? `; videos MP4/WEBM under ${mediaLimits.maxVideoMB} MB` : ''}.</div></div>`;
}
function MediaPicker({ kind = 'image', onPick, onClose, defaultBg }) {
  const [items, setItems] = useState(null);
  const load = () => api('/media' + (kind === 'any' ? '' : '?kind=' + kind)).then((r) => setItems(r.media));
  useEffect(() => { load(); }, []);
  return html`<${Modal} title=${'Choose ' + (kind === 'video' ? 'a video' : kind === 'any' ? 'a file' : 'an image')} onClose=${onClose} size="w">
    <${Uploader} kind=${kind} defaultBg=${defaultBg} onDone=${(m) => { onPick(m.url, m); onClose(); }} />
    <h3 style="margin:16px 0 10px">Library</h3>
    ${!items ? html`<p class="muted">Loading…</p>` : !items.length ? html`<p class="muted">Nothing uploaded yet.</p>` : html`<div class="mgrid">${items.map((m) => html`<div class="mi" onClick=${() => { onPick(m.url, m); onClose(); }}>
      <div class="th">${m.kind === 'video' ? html`<video src=${m.url} muted preload="metadata"></video>` : html`<img src=${m.url} loading="lazy" alt="" />`}</div><div class="cap">${m.original_name}</div></div>`)}</div>`}<//>`;
}
function MediaField({ label, hint, value, onChange, kind = 'image', defaultBg }) {
  const [open, setOpen] = useState(false);
  const isV = /\.(mp4|webm)(\?|$)/i.test(value || '');
  return html`<${F} label=${label} hint=${hint}><div class="mf-field">
    <div class="pv">${value ? (isV ? html`<video src=${value} muted></video>` : html`<img src=${value} alt="" />`) : html`<span class="small muted">none</span>`}</div>
    <div style="flex:1;display:grid;gap:6px"><input type="text" value=${value || ''} placeholder="/uploads/… or https://…" onInput=${(e) => onChange(e.target.value)} />
    <div class="row"><button type="button" class="btn sm" onClick=${() => setOpen(true)}>Choose / upload</button>${value ? html`<button type="button" class="btn sm d" onClick=${() => onChange('')}>Clear</button>` : null}</div></div></div>
    ${open ? html`<${MediaPicker} kind=${kind} defaultBg=${defaultBg} onPick=${(u) => onChange(u)} onClose=${() => setOpen(false)} />` : null}<//>`;
}
function MediaPage() {
  const [items, setItems] = useState(null); const [kind, setKind] = useState('');
  const load = () => api('/media' + (kind ? '?kind=' + kind : '')).then((r) => setItems(r.media));
  useEffect(() => { load(); }, [kind]);
  const del = async (m) => { if (!(await confirmBox(`Delete "${m.original_name}"? If the site still uses it, that picture will disappear.`, 'Delete'))) return; await run(() => api('/media/' + m.id, { method: 'DELETE' }), 'Deleted'); load(); };
  const copy = (u) => { navigator.clipboard?.writeText(u).then(() => toast('Link copied'), () => toast(u)); };
  return html`<div class="top"><h1>Media library</h1><${Seg} value=${kind} onChange=${setKind} options=${[['', 'All'], ['image', 'Images'], ['video', 'Videos']]} /></div>
    <div class="card" style="margin-bottom:16px"><${Uploader} kind="any" onDone=${load} /></div>
    ${!items ? html`<p class="muted">Loading…</p>` : !items.length ? html`<div class="card muted">No files yet. Upload photos and videos above.</div>` : html`<div class="mgrid">${items.map((m) => html`<div class="mi" key=${m.id}>
      <div class="th">${m.kind === 'video' ? html`<video src=${m.url} muted controls preload="metadata"></video>` : html`<img src=${m.url} loading="lazy" alt="" />`}</div>
      <div class="cap">${m.original_name}<br />${(m.size / 1048576).toFixed(1)} MB</div>
      <div class="row" style="padding:0 8px 8px;gap:6px"><button class="btn sm" onClick=${() => copy(m.url)}>Copy link</button><button class="btn sm ic d" title="Delete" onClick=${() => del(m)}>✕</button></div></div>`)}</div>`}`;
}

/* ================= dashboard ================= */
function Dashboard({ go }) {
  const [d, setD] = useState(null);
  useEffect(() => { api('/dashboard').then(setD).catch((e) => toast(e.message, true)); }, []);
  if (!d) return html`<p class="muted">Loading…</p>`;
  const s = d.byStatus || {};
  return html`<div class="top"><h1>Dashboard</h1><div class="acts"><a class="btn" href="/" target="_blank">View website ↗</a></div></div>
    ${d.unpublished ? html`<div class="banner" style="margin-bottom:14px">You have site changes that are not published yet. <a href="#/site">Open the Site editor</a> to preview and publish.</div>` : null}
    <div class="grid g4" style="margin-bottom:14px">
      <div class="card stat"><div class="n">${s.new || 0}</div><div class="l">New orders waiting</div></div>
      <div class="card stat"><div class="n">${d.today.count}</div><div class="l">Orders today · ${rs(d.today.total)}</div></div>
      <div class="card stat"><div class="n">${rs(d.month.total)}</div><div class="l">This month · ${d.month.count} orders (not cancelled)</div></div>
      <div class="card stat"><div class="n">${d.products.active}/${d.products.total}</div><div class="l">Products showing on the site</div></div></div>
    <div class="card"><div class="row" style="margin-bottom:8px"><h2>Latest orders</h2><span class="sp"></span><button class="btn sm" onClick=${() => go('orders')}>All orders</button></div>
      ${d.recent.length ? html`<div class="tblwrap"><table class="tbl"><tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th class="n">Total</th></tr>
      ${d.recent.map((o) => html`<tr><td><b>${o.order_no}</b></td><td>${o.customer.name}</td><td>${dt(o.created_at)}</td><td><span class=${'pill st-' + o.status}>${SLABEL[o.status]}</span></td><td class="n">${rs(o.total)}</td></tr>`)}</table></div>` : html`<p class="muted">No orders yet.</p>`}</div>`;
}

/* ================= orders ================= */
function Orders({ user }) {
  const [st, setSt] = useState(''); const [q, setQ] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [page, setPage] = useState(1);
  const [d, setD] = useState(null); const [open, setOpen] = useState(null);
  const qs = () => new URLSearchParams({ status: st, q, from, to, page }).toString();
  const load = () => api('/orders?' + qs()).then(setD).catch((e) => toast(e.message, true));
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [st, q, from, to, page]);
  useEffect(() => { api('/orders/seen', { method: 'POST' }).catch(() => {}); }, []);
  const total = d ? Object.values(d.counts).reduce((a, b) => a + b, 0) : 0;
  return html`<div class="top"><h1>Orders</h1><div class="acts"><a class="btn" href=${'/admin/api/orders/export.csv?' + qs()}>Export Excel (CSV)</a></div></div>
    <div class="tabs"><button class=${st === '' ? 'on' : ''} onClick=${() => { setSt(''); setPage(1); }}>All<small>${total}</small></button>
    ${STATUSES.map((s) => html`<button class=${st === s ? 'on' : ''} onClick=${() => { setSt(s); setPage(1); }}>${SLABEL[s]}<small>${d?.counts[s] || 0}</small></button>`)}</div>
    <div class="row" style="margin-bottom:12px"><input type="search" placeholder="Search order no, name or phone" style="max-width:320px" value=${q} onInput=${(e) => { setQ(e.target.value); setPage(1); }} />
      <label class="row small muted">From <input type="date" value=${from} onInput=${(e) => setFrom(e.target.value)} style="width:auto" /></label>
      <label class="row small muted">To <input type="date" value=${to} onInput=${(e) => setTo(e.target.value)} style="width:auto" /></label></div>
    <div class="card" style="padding:6px 8px">${!d ? html`<p class="muted" style="padding:10px">Loading…</p>` : !d.orders.length ? html`<p class="muted" style="padding:10px">No orders here.</p>` : html`<div class="tblwrap"><table class="tbl">
      <tr><th>Order</th><th>Date</th><th>Customer</th><th>Phone</th><th>Items</th><th>Status</th><th class="n">Total</th></tr>
      ${d.orders.map((o) => html`<tr class="click" onClick=${() => setOpen(o.id)}><td>${!o.seen ? html`<span class="dot" title="New"></span>` : null}<b>${o.order_no}</b></td><td>${dt(o.created_at)}</td><td>${o.customer.name}<div class="small muted">${o.shipping.city}${o.shipping.district ? ', ' + o.shipping.district : ''}</div></td>
        <td>${o.customer.phone}</td><td class="small">${o.items.map((i) => i.name + ' ×' + i.qty).join(', ')}</td><td><span class=${'pill st-' + o.status}>${SLABEL[o.status]}</span></td><td class="n"><b>${rs(o.total)}</b></td></tr>`)}</table></div>`}</div>
    ${d && d.pages > 1 ? html`<div class="row" style="margin-top:12px;justify-content:center"><button class="btn sm" disabled=${page <= 1} onClick=${() => setPage(page - 1)}>← Prev</button><span class="muted">Page ${page} of ${d.pages}</span><button class="btn sm" disabled=${page >= d.pages} onClick=${() => setPage(page + 1)}>Next →</button></div>` : null}
    ${open ? html`<${OrderModal} id=${open} user=${user} onClose=${() => setOpen(null)} onChanged=${load} />` : null}`;
}
function OrderModal({ id, user, onClose, onChanged }) {
  const [o, setO] = useState(null); const [ev, setEv] = useState([]); const [ed, setEd] = useState(null); const [note, setNote] = useState(''); const [prods, setProds] = useState([]);
  const load = () => api('/orders/' + id).then((r) => { setO(r.order); setEv(r.events); setEd(clone(r.order)); });
  useEffect(() => { load(); api('/products').then((r) => setProds(r.products)); }, [id]);
  if (!o) return html`<${Modal} title="Order" onClose=${onClose}><p class="muted">Loading…</p><//>`;
  const dirty = JSON.stringify(ed) !== JSON.stringify(o);
  const sub = ed.items.reduce((s, i) => s + Number(i.unit_price || 0) * Number(i.qty || 0), 0);
  const tot = Math.max(0, sub + Number(ed.delivery_fee || 0) - Number(ed.discount || 0));
  const setStatus = async (s) => { await run(() => api('/orders/' + id, { method: 'PATCH', body: { status: s } }), 'Status: ' + SLABEL[s]); await load(); onChanged(); };
  const save = async () => { await run(() => api('/orders/' + id, { method: 'PATCH', body: { customer: ed.customer, shipping: ed.shipping, items: ed.items, delivery_fee: ed.delivery_fee, discount: ed.discount, notes: ed.notes, payment_status: ed.payment.status, tracking: ed.tracking && (ed.tracking.waybill || ed.tracking.courier) ? ed.tracking : null } }), 'Order saved'); await load(); onChanged(); };
  const addNote = async () => { if (!note.trim()) return; await run(() => api('/orders/' + id, { method: 'PATCH', body: { note } }), 'Note added'); setNote(''); load(); };
  const del = async () => { if (!(await confirmBox(`Delete order ${o.order_no} permanently? This cannot be undone.`, 'Delete order'))) return; await run(() => api('/orders/' + id, { method: 'DELETE' }), 'Order deleted'); onChanged(); onClose(); };
  const up = (path, v) => setEd((x) => { const y = clone(x); let t = y; const p = path.split('.'); p.slice(0, -1).forEach((k) => { t[k] = t[k] || {}; t = t[k]; }); t[p.at(-1)] = v; return y; });
  const waNum = (o.customer.whatsapp || o.customer.phone || '').replace(/\D/g, '');
  return html`<${Modal} size="w" title=${html`${o.order_no} <span class=${'pill st-' + o.status} style="vertical-align:middle;margin-left:8px">${SLABEL[o.status]}</span>`} onClose=${onClose}
    foot=${html`${user.role === 'owner' ? html`<button class="btn d" onClick=${del}>Delete</button>` : null}<span class="sp"></span><a class="btn" href=${'/admin/api/orders/' + id + '/invoice'} target="_blank">Print invoice</a>
      <a class="btn" href=${'https://wa.me/' + waNum} target="_blank" rel="noopener">WhatsApp customer</a><button class="btn p" disabled=${!dirty} onClick=${save}>Save changes</button>`}>
    <div class="row" style="margin-bottom:14px"><span class="small muted">Move to:</span>${STATUSES.map((s) => html`<button class=${'btn sm' + (s === o.status ? ' p' : '')} disabled=${s === o.status} onClick=${() => setStatus(s)}>${SLABEL[s]}</button>`)}</div>
    <div class="grid g2">
      <div><h3 style="margin-bottom:10px">Customer</h3>
        <${Text} label="Name" value=${ed.customer.name} onChange=${(v) => up('customer.name', v)} />
        <div class="grid g2"><${Text} label="Phone" value=${ed.customer.phone} onChange=${(v) => up('customer.phone', v)} /><${Text} label="WhatsApp" value=${ed.customer.whatsapp} onChange=${(v) => up('customer.whatsapp', v)} /></div>
        <${Text} label="Address" multi value=${ed.shipping.address} onChange=${(v) => up('shipping.address', v)} />
        <div class="grid g2"><${Text} label="City" value=${ed.shipping.city} onChange=${(v) => up('shipping.city', v)} /><${Text} label="District" value=${ed.shipping.district} onChange=${(v) => up('shipping.district', v)} /></div>
        <${Text} label="Customer's note" multi value=${ed.shipping.note} onChange=${(v) => up('shipping.note', v)} /></div>
      <div><h3 style="margin-bottom:10px">Items</h3>
        ${ed.items.map((it, i) => html`<div class="row" style="margin-bottom:8px;flex-wrap:nowrap"><div style="flex:1"><b>${it.name}</b><div class="small muted">${rs(it.unit_price)} each</div></div>
          <input type="number" min="1" style="width:70px" value=${it.qty} onInput=${(e) => up('items', ed.items.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} />
          <b style="width:100px;text-align:right">${rs(it.unit_price * it.qty)}</b><button class="btn sm ic d" title="Remove" disabled=${ed.items.length < 2} onClick=${() => up('items', ed.items.filter((_, j) => j !== i))}>✕</button></div>`)}
        <select onChange=${(e) => { const p = prods.find((x) => x.id === Number(e.target.value)); if (p) up('items', [...ed.items, { product_id: p.id, sku: p.sku, name: p.name, variant: null, qty: 1, unit_price: p.price }]); e.target.value = ''; }}><option value="">+ Add a product…</option>${prods.map((p) => html`<option value=${p.id}>${p.name} — ${rs(p.price)}</option>`)}</select>
        <div class="grid g2" style="margin-top:12px"><${Text} label="Delivery fee" type="number" value=${ed.delivery_fee} onChange=${(v) => up('delivery_fee', v)} /><${Text} label="Discount" type="number" value=${ed.discount} onChange=${(v) => up('discount', v)} /></div>
        <div class="row" style="justify-content:space-between;font-size:18px;margin:4px 0 12px"><b>Total</b><b>${rs(tot)}</b></div>
        <div class="row" style="margin-bottom:12px"><span class="small muted">Payment (COD):</span><${Seg} value=${ed.payment.status} onChange=${(v) => up('payment.status', v)} options=${[['pending', 'Not paid'], ['paid', 'Paid']]} /></div>
        <div class="grid g2"><${Text} label="Courier" value=${ed.tracking?.courier || ''} onChange=${(v) => up('tracking.courier', v)} ph="Trans Express" /><${Text} label="Waybill no" value=${ed.tracking?.waybill || ''} onChange=${(v) => up('tracking.waybill', v)} /></div>
        <${Text} label="Internal notes" hint="only your team sees these" multi value=${ed.notes} onChange=${(v) => up('notes', v)} /></div></div>
    <h3 style="margin:8px 0 10px">History</h3>
    <div class="row" style="margin-bottom:10px;flex-wrap:nowrap"><input type="text" placeholder="Add a note to the history (e.g. called customer, confirmed)" value=${note} onInput=${(e) => setNote(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && addNote()} /><button class="btn" onClick=${addNote}>Add</button></div>
    ${ev.map((e) => html`<div class="small" style="padding:6px 0;border-bottom:1px solid #f7e8ee"><b>${e.message}</b> <span class="muted">· ${e.actor} · ${dt(e.created_at)}</span></div>`)}<//>`;
}

/* ================= products ================= */
function Products({ user }) {
  const [list, setList] = useState(null); const [edit, setEdit] = useState(null);
  const load = () => api('/products').then((r) => setList(r.products));
  useEffect(() => { load(); }, []);
  const mv = async (i, d) => { const a = [...list]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setList(a); await run(() => api('/products/reorder', { method: 'POST', body: { ids: a.map((p) => p.id) } })); };
  const tog = async (p) => { await run(() => api(`/products/${p.id}/active`, { method: 'POST', body: { active: !p.active } }), p.active ? 'Hidden from the site' : 'Showing on the site'); load(); };
  const del = async (p) => { if (!(await confirmBox(`Delete ${p.name}? Old orders keep their item names.`, 'Delete product'))) return; await run(() => api('/products/' + p.id, { method: 'DELETE' }), 'Deleted'); load(); };
  const blank = { name: '', sku: '', price: 0, old_price: null, active: true, kicker: '', lead: '', chips: [], features: [], colors: { bg: '#ffe8f1', acc: '#ff5c93', c1: '#ffb3cf', c2: '#ffe1ec', tint: '#ffb3cf' }, image: '', label: '', bottle: { body: '#f4f4f4', cap: '#f4f4f4', capMetal: 0, front: 0.5 } };
  return html`<div class="top"><h1>Products</h1><div class="acts"><button class="btn p" onClick=${() => setEdit(clone(blank))}>+ Add product</button></div></div>
    <div class="banner pink" style="margin-bottom:14px">Product changes go live on the website as soon as you save. Prices here are the prices customers pay at checkout.</div>
    <div class="card" style="padding:6px 8px">${!list ? html`<p class="muted">Loading…</p>` : html`<div class="tblwrap"><table class="tbl prow"><tr><th></th><th>Product</th><th>SKU</th><th class="n">Price</th><th>On site</th><th></th></tr>
      ${list.map((p, i) => html`<tr><td><img src=${p.image} alt="" /></td><td><b>${p.name}</b><div class="small muted">${p.kicker}</div></td><td class="small">${p.sku}</td><td class="n">${rs(p.price)}${p.old_price ? html`<div class="small muted"><s>${rs(p.old_price)}</s></div>` : null}</td>
        <td><${Tog} value=${p.active} onChange=${() => tog(p)} /></td>
        <td class="n"><button class="btn sm ic" title="Move up" onClick=${() => mv(i, -1)}>↑</button> <button class="btn sm ic" title="Move down" onClick=${() => mv(i, 1)}>↓</button> <button class="btn sm" onClick=${() => setEdit(clone(p))}>Edit</button>${user.role === 'owner' ? html` <button class="btn sm ic d" title="Delete" onClick=${() => del(p)}>✕</button>` : null}</td></tr>`)}</table></div>`}</div>
    ${edit ? html`<${ProductEditor} p=${edit} onClose=${() => setEdit(null)} onSaved=${() => { setEdit(null); load(); }} />` : null}`;
}
/* ---------- AI background remover (runs in this browser, free; model: U²-Net small, Apache-2.0) ---------- */
let ortSession = null, ortLib = null;
// Hostinger serves .mjs / .wasm / .onnx files as plain text, which browsers refuse to run as code.
// So everything is downloaded as data and started from memory instead of by file address.
async function aiSession() {
  if (ortSession) return ortSession;
  const base = location.origin + '/admin/vendor/ort/', get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('Could not load the background remover (' + r.status + ')'); return r; };
  if (!ortLib) {
    const code = (await (await get(base + 'ort.bundle.min.mjs')).text()).split('import.meta.url').join(JSON.stringify(base + 'ort.bundle.min.mjs'));
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const mod = await import(url); URL.revokeObjectURL(url);
    ortLib = mod.default && mod.default.InferenceSession ? mod.default : mod;
    ortLib.env.wasm.numThreads = 1; ortLib.env.wasm.wasmPaths = base;
    ortLib.env.wasm.wasmBinary = await (await get(base + 'ort-wasm-simd-threaded.wasm')).arrayBuffer();
  }
  const model = new Uint8Array(await (await get(location.origin + '/admin/vendor/u2netp.onnx')).arrayBuffer());
  ortSession = await ortLib.InferenceSession.create(model, { executionProviders: ['wasm'] });
  return ortSession;
}
const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not open the photo')); i.src = src; });
// box = {x,y,w,h} in 0..1 of the photo. Returns a canvas: the bottle on a transparent background, trimmed.
async function removeBackground(img, box, opts = {}) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const bx = Math.round(box.x * W), by = Math.round(box.y * H), bw = Math.max(8, Math.round(box.w * W)), bh = Math.max(8, Math.round(box.h * H));
  // 1) the mask is worked out on a smaller copy (max 1200 px), then scaled back up
  const k = Math.min(1, 1200 / Math.max(bw, bh)), mw = Math.max(8, Math.round(bw * k)), mh = Math.max(8, Math.round(bh * k));
  const wc = document.createElement('canvas'); wc.width = mw; wc.height = mh; const wx = wc.getContext('2d', { willReadFrequently: true });
  wx.drawImage(img, bx, by, bw, bh, 0, 0, mw, mh); const px = wx.getImageData(0, 0, mw, mh).data;
  const M = new Uint8Array(mw * mh); // 1 = bottle
  let see = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 20) see++;
  const edge = []; for (let x = 0; x < mw; x++) edge.push(x, (mh - 1) * mw + x); for (let y = 0; y < mh; y++) edge.push(y * mw, y * mw + mw - 1);
  const avg = [0, 1, 2].map((c) => edge.reduce((t, i) => t + px[i * 4 + c], 0) / edge.length);
  const far = (i) => Math.abs(px[i * 4] - avg[0]) + Math.abs(px[i * 4 + 1] - avg[1]) + Math.abs(px[i * 4 + 2] - avg[2]);
  const plain = edge.filter((i) => far(i) > 45).length < edge.length * 0.06;
  // the AI's view of where the bottle is, as 0..255 per pixel of the small copy
  const aiMask = async () => {
    const ses = await aiSession();
    const S = 320, P = 16, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = `rgb(${avg.map(Math.round).join(',')})`; x.fillRect(0, 0, S, S); x.drawImage(img, bx, by, bw, bh, P, P, S - 2 * P, S - 2 * P);
    const q = x.getImageData(0, 0, S, S).data; let mx = 1; for (let i = 0; i < q.length; i += 4) mx = Math.max(mx, q[i], q[i + 1], q[i + 2]);
    const mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225], f = new Float32Array(3 * S * S);
    for (let i = 0; i < S * S; i++) for (let c2 = 0; c2 < 3; c2++) f[c2 * S * S + i] = (q[i * 4 + c2] / mx - mean[c2]) / sd[c2];
    const out = await ses.run({ [ses.inputNames[0]]: new ortLib.Tensor('float32', f, [1, 3, S, S]) }); const m = out[ses.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < S * S; i++) { lo = Math.min(lo, m[i]); hi = Math.max(hi, m[i]); }
    const mc = document.createElement('canvas'); mc.width = S; mc.height = S; const mx2 = mc.getContext('2d'); const md = mx2.createImageData(S, S);
    for (let i = 0; i < S * S; i++) md.data[i * 4 + 3] = Math.round(((m[i] - lo) / (hi - lo || 1)) * 255);
    mx2.putImageData(md, 0, 0);
    const uc = document.createElement('canvas'); uc.width = mw; uc.height = mh; const ux = uc.getContext('2d', { willReadFrequently: true }); ux.imageSmoothingQuality = 'high';
    ux.drawImage(mc, P, P, S - 2 * P, S - 2 * P, 0, 0, mw, mh); const ua = ux.getImageData(0, 0, mw, mh).data;
    return ua;
  };
  let how;
  if (see > mw * mh * 0.03) {
    // the photo already has a see-through background: keep its own outline exactly
    how = 'own'; for (let i = 0; i < mw * mh; i++) M[i] = px[i * 4 + 3] >= 128 ? 1 : 0; // faint haze (alpha < 50%) goes
  } else if (plain && !opts.ai) {
    // one plain colour around the bottle: flood it away from the edges (sharp, exact edges)
    how = 'plain'; const bg = new Uint8Array(mw * mh), st = [...edge]; for (let i = 0; i < mw * mh; i++) M[i] = 1;
    while (st.length) { const i = st.pop(); if (bg[i] || far(i) > 26) continue; bg[i] = 1; M[i] = 0; const x = i % mw, y = (i / mw) | 0; if (x > 0) st.push(i - 1); if (x < mw - 1) st.push(i + 1); if (y > 0) st.push(i - mw); if (y < mh - 1) st.push(i + mw); }
    // a white cap on a white background lets the colour fill leak into the cap; the AI still sees the cap there
    try { const ua = await aiMask(); for (let i = 0; i < mw * mh; i++) if (ua[i * 4 + 3] >= 170) M[i] = 1; } catch (e) { /* AI not available: colour only */ }
  } else {
    // busy background: the AI finds the bottle
    how = 'ai'; const ua = await aiMask();
    for (let i = 0; i < mw * mh; i++) M[i] = ua[i * 4 + 3] >= 115 ? 1 : 0;
  }
  // 2) a bottle is solid and the same on both sides: fill each row between its outer edges, and mirror it
  //    around the bottle's middle line, so a bitten-off edge (like a white cap on white) comes back whole
  let axFull = bw / 2;
  if (opts.symmetric !== false) {
    const L = new Int32Array(mh).fill(-1), R = new Int32Array(mh).fill(-1), mids = [];
    for (let y = 0; y < mh; y++) { for (let x = 0; x < mw; x++) if (M[y * mw + x]) { if (L[y] < 0) L[y] = x; R[y] = x; } if (L[y] >= 0 && R[y] - L[y] > mw * 0.05) mids.push((L[y] + R[y]) / 2); }
    mids.sort((a2, b2) => a2 - b2); const ax = mids[mids.length >> 1] ?? mw / 2; axFull = (ax + 0.5) / k - 0.5;
    for (let y = 0; y < mh; y++) { if (L[y] < 0) continue; const half = Math.max(ax - L[y], R[y] - ax); for (let x = Math.max(0, Math.floor(ax - half)); x <= Math.min(mw - 1, Math.ceil(ax + half)); x++) M[y * mw + x] = 1; }
    // a floor shadow under the bottle is wider than the bottle: cut the bottom rows back to the bottle's width
    const rows = []; for (let y = 0; y < mh; y++) if (L[y] >= 0) rows.push(y);
    if (rows.length > 10) {
      const ws = rows.map((y) => Math.max(ax - L[y], R[y] - ax)).sort((a2, b2) => a2 - b2), body = ws[Math.floor(ws.length * 0.85)];
      const y0 = rows[0], y1 = rows[rows.length - 1];
      const yb = Math.round(y1 - (y1 - y0) * 0.25); // the lowest quarter: base corners and any shadow
      // a floor shadow is wider than the bottle: find the first row in the lowest quarter where it sticks out
      let maxUp = 0; for (let y = y0; y < yb; y++) if (L[y] >= 0) maxUp = Math.max(maxUp, ax - L[y], R[y] - ax);
      let ys = -1; for (let y = yb; y <= y1; y++) if (L[y] >= 0 && Math.max(ax - L[y], R[y] - ax) > maxUp * 1.015) { ys = y; break; }
      if (ys > 0) {
        // the bottle's own base stays: beside the bottle we can see the shadow's colour, and under/behind the
        // bottle only pixels of that colour are removed (going down each column, once the shadow starts)
        const lim = maxUp * 1.01, sc = []; let last = null;
        for (let y = ys; y < mh; y++) {
          let n = 0, r = 0, g = 0, b2 = 0;
          for (let x = 0; x < mw; x++) { if (!M[y * mw + x] || Math.abs(x - ax) <= lim) continue; const i = (y * mw + x) * 4; r += px[i]; g += px[i + 1]; b2 += px[i + 2]; n++; }
          if (n >= 3) last = [r / n, g / n, b2 / n]; sc[y] = last;
        }
        const gone = new Uint8Array(mw);
        for (let y = ys; y < mh; y++) for (let x = 0; x < mw; x++) {
          const i = y * mw + x; if (!M[i] || Math.abs(x - ax) > lim) continue;
          if (gone[x]) { M[i] = 0; continue; }
          const c = sc[y]; if (!c) continue; const q = i * 4;
          if (Math.abs(px[q] - c[0]) + Math.abs(px[q + 1] - c[1]) + Math.abs(px[q + 2] - c[2]) < 45) { M[i] = 0; gone[x] = 1; }
        }
      }
      for (let y = yb; y <= y1; y++) for (let x = 0; x < mw; x++) if (Math.abs(x - ax) > body * 1.01) M[y * mw + x] = 0;
      // the shadow straight under the bottle: going up from the bottom, rows that are see-through or smooth and
      // grey (no edges, no colour) are shadow; the first row with real detail is the bottle's base
      const rowShadow = (y) => {
        let n = 0, aS = 0, sat = 0, grad = 0, g = 0, prev = -1;
        for (let x = 0; x < mw; x++) { if (!M[y * mw + x]) { prev = -1; continue; } const i = (y * mw + x) * 4, r = px[i], gg = px[i + 1], bb = px[i + 2], lum = (r + gg + bb) / 3;
          n++; aS += px[i + 3]; sat += Math.max(r, gg, bb) - Math.min(r, gg, bb); if (prev >= 0) { grad += Math.abs(lum - prev); g++; } prev = lum; }
        if (!n) return true;
        return how === 'own' && aS / n < 225; // a see-through shadow in a photo that already has no background
      };
      let cutAt = -1;
      for (let y = y1; y >= yb; y--) { if (rowShadow(y)) cutAt = y; else break; }
      if (cutAt > 0) for (let y = cutAt; y < mh; y++) for (let x = 0; x < mw; x++) M[y * mw + x] = 0;
      // and whatever the person trims off at the bottom with the slider
      if (opts.bottomCut > 0) { const yc = Math.round(y1 - (y1 - y0) * opts.bottomCut); for (let y = yc; y < mh; y++) for (let x = 0; x < mw; x++) M[y * mw + x] = 0; }
    }
  }
  // trim a 1-pixel rim so no background colour (a white fringe) stays around the bottle
  if (how !== 'own') { const E = new Uint8Array(M); for (let y = 1; y < mh - 1; y++) for (let x = 1; x < mw - 1; x++) { const i = y * mw + x; if (M[i] && (!M[i - 1] || !M[i + 1] || !M[i - mw] || !M[i + mw])) E[i] = 0; } M.set(E); }
  // 3) cut the photo with the mask at full size, edges softened by a hair so they don't look jagged
  const mk = document.createElement('canvas'); mk.width = mw; mk.height = mh; const mkx = mk.getContext('2d'); const mkd = mkx.createImageData(mw, mh);
  for (let i = 0; i < mw * mh; i++) mkd.data[i * 4 + 3] = M[i] ? 255 : 0; mkx.putImageData(mkd, 0, 0);
  const oc = document.createElement('canvas'); oc.width = bw; oc.height = bh; const o = oc.getContext('2d', { willReadFrequently: true });
  o.drawImage(img, bx, by, bw, bh, 0, 0, bw, bh);
  const mf = document.createElement('canvas'); mf.width = bw; mf.height = bh; const mfx = mf.getContext('2d', { willReadFrequently: true });
  mfx.imageSmoothingEnabled = true; mfx.imageSmoothingQuality = 'high'; mfx.filter = `blur(${Math.max(0.4, 0.6 / k)}px)`; mfx.drawImage(mk, 0, 0, bw, bh);
  // the mask decides how solid each pixel is: see-through spots inside the bottle (a faded cap, a glossy highlight)
  // become solid in their own colour, and everything outside goes
  const od = o.getImageData(0, 0, bw, bh), ma = mfx.getImageData(0, 0, bw, bh).data;
  const D = od.data, src = new Uint8ClampedArray(D);
  for (let i = 3; i < D.length; i += 4) {
    if (ma[i] > 0 && src[i] < 90) {
      // this part of the bottle was missing in the photo (e.g. a cap cut away by an old background remover):
      // borrow the colour from the same spot on the other side of the bottle
      const p2 = (i - 3) / 4, y = (p2 / bw) | 0, x = p2 % bw, mx = Math.round(2 * axFull - x);
      if (mx >= 0 && mx < bw) { const j = (y * bw + mx) * 4; if (src[j + 3] >= 128) { D[i - 3] = src[j]; D[i - 2] = src[j + 1]; D[i - 1] = src[j + 2]; } }
    }
    D[i] = ma[i];
  }
  o.putImageData(od, 0, 0);
  // trim to the bottle
  const a = o.getImageData(0, 0, bw, bh).data; let x0 = bw, y0 = bh, x1 = -1, y1 = -1;
  for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) if (a[(yy * bw + xx) * 4 + 3] > 128) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
  if (x1 < 0) throw new Error('No bottle found — draw a box around the bottle and try again');
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
  const tc = document.createElement('canvas'); tc.width = x1 - x0 + 1 + pad * 2; tc.height = y1 - y0 + 1 + pad * 2;
  tc.getContext('2d').drawImage(oc, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  return tc;
}
function CutOut({ src, name, onDone, onClose, title }) {
  const [sym, setSym] = useState(true); const [bcut, setBcut] = useState(0);
  const [img, setImg] = useState(null); const [box, setBox] = useState({ x: 0, y: 0, w: 1, h: 1 });
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(''); const wrap = useRef(); const drag = useRef(null);
  useEffect(() => { loadImg(src).then(setImg).catch((e) => toast(e.message, true)); }, [src]);
  const run = async () => { setBusy('Removing the background… (the first time takes a little longer)'); try { const c = await removeBackground(img, box, { symmetric: sym, bottomCut: sym ? bcut : 0 }); setRes(c); } catch (e) { toast(e.message, true); } finally { setBusy(''); } };
  useEffect(() => { if (!img) return; const t = setTimeout(run, 250); return () => clearTimeout(t); }, [img, sym, bcut]);
  const pos = (e) => { const r = wrap.current.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }; };
  const down = (e) => { e.preventDefault(); wrap.current.setPointerCapture(e.pointerId); drag.current = pos(e); setBox({ ...drag.current, w: 0, h: 0 }); };
  const move = (e) => { if (!drag.current) return; const a = drag.current, b = pos(e); setBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }); };
  const up = () => { if (!drag.current) return; drag.current = null; setBox((b) => (b.w < 0.04 || b.h < 0.04 ? { x: 0, y: 0, w: 1, h: 1 } : b)); };
  const use = async () => {
    setBusy('Saving…');
    try {
      const blob = await new Promise((ok) => res.toBlob(ok, 'image/png'));
      const fd = new FormData(); fd.append('file', new File([blob], (name || 'bottle') + '-cutout.png', { type: 'image/png' })); fd.append('name', (name || 'Bottle') + ' — cut out');
      const r = await api('/media', { method: 'POST', form: fd }); onDone(r.media.url);
    } catch (e) { toast(e.message, true); setBusy(''); }
  };
  return html`<${Modal} size="xw" title=${title || 'Remove the background'} onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Cancel</button><button class="btn" disabled=${!img || !!busy} onClick=${run}>Remove background again</button><button class="btn p" disabled=${!res || !!busy} onClick=${use}>Use this cut-out</button>`}>
    <div class="row" style="margin:0 0 10px;gap:18px;flex-wrap:wrap;align-items:center"><${Tog} label="Straight round bottle — make it solid and even on both sides (fills a faded cap, removes a wide floor shadow)" value=${sym} onChange=${setSym} />
      ${sym ? html`<label class="small" style="display:flex;align-items:center;gap:8px">Shadow left under the bottle? Trim the bottom: <b>${Math.round(bcut * 100)}%</b><input type="range" min="0" max="0.2" step="0.005" value=${bcut} onInput=${(e) => setBcut(Number(e.target.value))} style="width:160px" /></label>` : null}</div>
    <p class="small muted" style="margin:0 0 12px">The background is removed automatically. If part of the background stays or part of the bottle is lost, <b>drag a box around the bottle</b> on the left photo and press <b>Remove background again</b>.</p>
    <div class="grid g2">
      <div><div class="cutwrap" ref=${wrap} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up}>${img ? html`<img src=${src} draggable="false" />` : html`<div class="muted" style="padding:40px">Loading…</div>`}
        ${box.w < 1 || box.h < 1 ? html`<div class="cutbox" style=${`left:${box.x * 100}%;top:${box.y * 100}%;width:${box.w * 100}%;height:${box.h * 100}%`}></div>` : null}</div>
        <p class="small muted" style="margin:6px 0 0">Your photo — drag to draw a box (optional)</p></div>
      <div><div class="cutres checker">${res ? html`<img src=${res.toDataURL('image/png')} />` : html`<div class="muted" style="padding:40px;text-align:center">${busy || '…'}</div>`}</div>
        <p class="small" style="margin:6px 0 0;color:var(--ok)">${busy ? busy : res ? 'Bottle cut out ✓ — the 3D shape and colours will be read from this' : ''}</p></div>
    </div><//>`;
}
function ColourPick({ src, onPick, onClose }) {
  const ref = useRef();
  const pick = async (e) => {
    const r = ref.current.getBoundingClientRect(), im = await loadImg(src);
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const cx = Math.round(((e.clientX - r.left) / r.width) * c.width), cy = Math.round(((e.clientY - r.top) / r.height) * c.height), R = Math.max(2, Math.round(c.width / 150));
    const d = x.getImageData(Math.max(0, cx - R), Math.max(0, cy - R), R * 2, R * 2).data; let n = 0, t = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n++; t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; }
    if (!n) return toast('That spot is see-through — click on the bottle', true);
    onPick('#' + t.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join(''));
  };
  return html`<div class="pickbox checker"><div class="row" style="margin-bottom:6px"><span class="small"><b>Click on the photo</b> to take that colour</span><span class="sp"></span><button class="btn sm" onClick=${onClose}>Close</button></div>
    <img ref=${ref} src=${src} onClick=${pick} style="cursor:crosshair;max-height:280px;max-width:100%;display:block;margin:auto" /></div>`;
}
// shows which photo the 3D shape was read from, with the shape drawn over it in red
function ShapeCheck({ src, trace, shape, from }) {
  const ref = useRef(); const [tr, setTr] = useState(trace || null); const [err, setErr] = useState('');
  useEffect(() => { setTr(trace || null); if (!trace && src) NoviBottle3D.analyzePhoto(src).then((r) => setTr(r.trace)).catch(() => setErr('x')); }, [src, trace]);
  useEffect(() => {
    if (!tr || !ref.current) return;
    loadImg(src).then((im) => {
      const c = ref.current, k = 260 / tr.h; c.width = Math.round(tr.w * k); c.height = 260;
      const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const u = tr.unit * k, cx = tr.cx * k, by = tr.bot * k, pts = [...shape.pts].sort((a, b) => a[1] - b[1]);
      x.lineWidth = 2; x.strokeStyle = '#e0245e'; x.beginPath();
      pts.forEach(([r, y], i) => { const X = cx + r * u, Y = by - y * u; i ? x.lineTo(X, Y) : x.moveTo(X, Y); });
      [...pts].reverse().forEach(([r, y]) => x.lineTo(cx - r * u, by - y * u)); x.closePath(); x.stroke();
      const cy = by - shape.capY * u; x.setLineDash([5, 4]); x.strokeStyle = '#c99a2e'; x.beginPath(); x.moveTo(cx - u * 1.1, cy); x.lineTo(cx + u * 1.1, cy); x.stroke();
    }).catch(() => {});
  }, [tr, src, JSON.stringify(shape)]);
  return html`<div style="margin:0 0 12px;border:1px solid var(--line,#f1d7e2);border-radius:12px;padding:10px">
    <div class="small" style="margin-bottom:6px">Shape is read from: <b>${from}</b></div>
    ${err ? null : html`<div class="checker" style="border-radius:8px;text-align:center"><canvas ref=${ref} style="max-width:100%;height:260px;display:inline-block"></canvas></div>
    <p class="small muted" style="margin:6px 0 0">Red line = the 3D shape · dashed gold line = where the cap starts. It should sit right on the bottle's edges.</p>`}
    ${tr && tr.cutOff ? html`<div style="margin-top:8px;background:#ffe8ec;border:1px solid #f4a7b9;border-radius:10px;padding:8px 10px"><b>The bottle is cut off at the edge of this photo,</b> so its real shape can't be read. Use a photo that shows the whole bottle with some space around it.</div>` : null}
  </div>`;
}
function Bottle3DPreview({ p, onBottle }) {
  const ref = useRef(); const bRef = useRef();
  const bo = p.bottle;
  const opts = () => ({ label: p.label, body: bo.body, cap: bo.cap, capMetal: Number(bo.capMetal), front: Number(bo.front), labelScale: Number(bo.labelScale ?? 1), labelOffset: Number(bo.labelOffset ?? 0), bright: bo.bright, light: bo.light, warm: bo.warm, shine: bo.shine, labelBright: bo.labelBright, shape: bo.shape || null, useShape: bo.useShape !== false });
  useEffect(() => {
    if (!window.NoviBottle3D || !NoviBottle3D.supported()) return;
    const b = NoviBottle3D.create(ref.current, opts());
    bRef.current = b; onBottle && onBottle(b); if (!b) return;
    let raf, auto = true; const t0 = performance.now();
    const loop = (t) => { if (auto) b.spin = Math.sin((t - t0) / 1600) * 1.2; b.render(t / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const stop = () => { auto = false; }; ref.current.addEventListener('pointerdown', stop);
    return () => { cancelAnimationFrame(raf); b.dispose(); };
  }, []);
  useEffect(() => { bRef.current?.update(opts()); }, [p.label, bo.body, bo.cap, bo.capMetal, bo.front, bo.labelScale, bo.labelOffset, bo.bright, bo.light, bo.warm, bo.shine, bo.labelBright, JSON.stringify(bo.shape), bo.useShape]);
  if (!window.NoviBottle3D || !NoviBottle3D.supported()) return html`<div class="pv3d muted" style="display:grid;place-items:center">3D preview is not supported in this browser.</div>`;
  return html`<div class="pv3d" ref=${ref} style=${'--pbg:' + p.colors.bg}></div>`;
}
const pct = (v) => Math.round(Number(v) * 100) + '%';
function ProductEditor({ p: init, onClose, onSaved }) {
  const [p, setP] = useState(() => { const x = clone(init); x.bottle = { labelScale: 1, labelOffset: 0, useShape: true, photo: '', shape: null, ...x.bottle }; return x; });
  const [busy, setBusy] = useState(false); const [reading, setReading] = useState(''); const [snap, setSnap] = useState(false);
  const [cut, setCut] = useState(null); const [picking, setPicking] = useState(null); const [view, setView] = useState(null);
  const bottle = useRef();
  const up = (path, v) => setP((x) => { const y = clone(x); let t = y; const k = path.split('.'); k.slice(0, -1).forEach((s) => { t[s] = t[s] || {}; t = t[s]; }); t[k.at(-1)] = v; return y; });
  const save = async () => { setBusy(true); try { await run(() => api(p.id ? '/products/' + p.id : '/products', { method: p.id ? 'PUT' : 'POST', body: p }), 'Product saved'); onSaved(); } finally { setBusy(false); } };
  const readShape = async (url, from) => {
    if (!url || !window.NoviBottle3D?.analyzePhoto) return;
    setReading('Reading the bottle shape…');
    try {
      // a photo with a solid background (no see-through parts): let the AI cut the bottle out first,
      // so the edges of a white bottle on a white/busy background are found properly
      let src = url, tmp = null;
      try {
        const im = await loadImg(url), k = Math.min(1, 64 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, c.width, c.height);
        const d = cx.getImageData(0, 0, c.width, c.height).data; let see = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) see++;
        // only for a busy background: a plain one (all edge pixels the same colour) is read well without the AI
        const edge = []; for (let xx = 0; xx < c.width; xx++) edge.push(xx, (c.height - 1) * c.width + xx); for (let yy = 0; yy < c.height; yy++) edge.push(yy * c.width, yy * c.width + c.width - 1);
        const avg = [0, 1, 2].map((k) => edge.reduce((t, i) => t + d[i * 4 + k], 0) / edge.length);
        const busy = edge.filter((i) => Math.abs(d[i * 4] - avg[0]) + Math.abs(d[i * 4 + 1] - avg[1]) + Math.abs(d[i * 4 + 2] - avg[2]) > 45).length > edge.length * 0.08;
        if (see < d.length / 4 * 0.02 && busy) { setReading('Cutting the bottle out of the photo…'); const cut = await removeBackground(im, { x: 0, y: 0, w: 1, h: 1 }); tmp = URL.createObjectURL(await new Promise((ok) => cut.toBlob(ok, 'image/png'))); src = tmp; setReading('Reading the bottle shape…'); }
      } catch (e) { /* fall back to reading the photo as it is */ }
      const r = await NoviBottle3D.analyzePhoto(src);
      r.shape.src = from ? 'product' : 'photo';
      setView({ src, trace: r.trace });
      setP((x) => ({ ...x, bottle: { ...x.bottle, shape: r.shape, body: r.body, cap: r.cap, capMetal: 0, useShape: true, labelOffset: 0, labelScale: 1 } }));
      setReading((from ? 'Shape, cap and colours copied from the ' + from : 'Shape, cap and colours read from the photo') + (r.confident ? ' ✓' : ' ✓ — the cap edge was not clear, check "Where the cap starts" below'));
    } catch (e) { setReading(''); toast(e.message, true); }
  };
  const useSnapshot = async () => {
    if (!bottle.current) return;
    setSnap(true);
    try {
      const blob = await bottle.current.snapshot(1400);
      const fd = new FormData(); fd.append('file', new File([blob], (p.sku || 'bottle') + '-3d.webp', { type: 'image/webp' })); fd.append('name', (p.name || 'Bottle') + ' — 3D render');
      const r = await api('/media', { method: 'POST', form: fd });
      up('image', r.media.url); toast('3D bottle saved as the product photo');
    } catch (e) { toast(e.message, true); } finally { setSnap(false); }
  };
  const bo = p.bottle, sh = bo.shape;
  // a product with a mockup photo but no 3D shape yet: copy the shape from the mockup straight away
  useEffect(() => { if (!sh && !bo.photo && p.image) readShape(p.image, 'product photo'); }, []);
  const capFrac = sh ? sh.capY / sh.H : 0;
  return html`<${Modal} size="xw" title=${p.id ? 'Edit ' + p.name : 'New product'} onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Cancel</button><button class="btn p" disabled=${busy || !p.name} onClick=${save}>Save product</button>`}>
    <div class="grid g2">
      <div>
        <div class="grid g2"><${Text} label="Product name" value=${p.name} onChange=${(v) => up('name', v)} /><${Text} label="SKU / code" value=${p.sku} onChange=${(v) => up('sku', v)} /></div>
        <div class="grid g2"><${Text} label="Price (Rs.)" type="number" value=${p.price} onChange=${(v) => up('price', v)} /><${Text} label="Old price (Rs.)" hint="shown crossed out" type="number" value=${p.old_price ?? ''} onChange=${(v) => up('old_price', v === '' ? null : v)} /></div>
        <${Text} label="Small line above the name" value=${p.kicker} onChange=${(v) => up('kicker', v)} ph="e.g. NOVI · DAY TIME" />
        <${Text} label="Description" multi value=${p.lead} onChange=${(v) => up('lead', v)} />
        <${StrList} label="Chips (small tags)" items=${p.chips} onChange=${(v) => up('chips', v)} addLabel="Add chip" />
        <${StrList} label="Feature cards (right side)" items=${p.features} onChange=${(v) => up('features', v)} addLabel="Add feature" />
        <${MediaField} label="Product photo" hint="used in the hero, cart and cards — or make it from the 3D bottle" value=${p.image} defaultBg=${true} onChange=${(v) => { up('image', v); if (v && !bo.photo) readShape(v, 'product photo'); }} />
        ${p.image ? html`<div class="row" style="margin:-4px 0 12px"><button class="btn sm" onClick=${() => setCut({ src: p.image, then: 'image' })}>Clean up product photo (remove background & shadow)</button></div>` : null}
        <h3 style="margin:10px 0">Colours on the website</h3>
        <div class="grid g3"><${Color} label="Background" value=${p.colors.bg} onChange=${(v) => up('colors.bg', v)} /><${Color} label="Accent" value=${p.colors.acc} onChange=${(v) => up('colors.acc', v)} /><${Color} label="Hero glow" value=${p.colors.tint} onChange=${(v) => up('colors.tint', v)} />
          <${Color} label="Arch dark" value=${p.colors.c1} onChange=${(v) => up('colors.c1', v)} /><${Color} label="Arch light" value=${p.colors.c2} onChange=${(v) => up('colors.c2', v)} /></div>
        <${Tog} label="Show on the website" value=${p.active} onChange=${(v) => up('active', v)} />
      </div>
      <div>
        <${Bottle3DPreview} p=${p} onBottle=${(b) => { bottle.current = b; }} />
        <div class="row" style="margin:8px 0 14px"><span class="small muted">Live 3D preview — drag the bottle to turn it.</span><span class="sp"></span>
          <button class="btn sm g" disabled=${snap} onClick=${useSnapshot}>${snap ? 'Saving…' : 'Use as product photo'}</button></div>
        <div class="card" style="background:#fffafc">
          <h3 style="margin-bottom:6px">3D Bottle Builder</h3>
          <p class="small muted" style="margin:0 0 12px">The 3D bottle copies the shape, cap and colours of your <b>product photo (mockup)</b> automatically. For an even closer match add a photo of the bottle <b>without its label</b> in ① — taken straight from the front; any background, it is removed automatically.<br />② Upload the flat label strip — it wraps around the bottle.</p>
          ${sh && bo.useShape !== false && (sh.v || 0) < (window.NoviBottle3D?.SHAPE_V || 0) ? html`<div class="banner" style="margin:0 0 12px;background:#fff4e0;border:1px solid #f3c98a;border-radius:12px;padding:10px 12px">
            <b>This bottle shape was read by an older version.</b> The shape reader is better now — read it again for a closer match.
            <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${bo.photo ? html`<button class="btn sm p" onClick=${() => readShape(bo.photo)}>Read shape again from the bottle photo</button>` : null}${p.image && !bo.photo ? html`<button class="btn sm p" onClick=${() => readShape(p.image, 'product photo')}>Copy shape from the product photo</button>` : null}</div></div>` : null}
          ${p.image && !bo.photo ? html`<div class="row" style="margin:0 0 12px;flex-wrap:wrap;gap:6px"><button class="btn sm" onClick=${() => readShape(p.image, 'product photo')}>Copy shape from the product photo</button><button class="btn sm" onClick=${() => setCut({ src: p.image, then: 'photo' })}>Product photo has a background? Cut it out first</button></div>` : null}
          ${bo.photo && sh && bo.useShape !== false && sh.src !== 'photo' ? html`<div style="margin:0 0 12px;background:#fff4e0;border:1px solid #f3c98a;border-radius:12px;padding:10px 12px"><b>The shape is not from your bottle photo ①.</b> <button class="btn sm p" style="margin-left:6px" onClick=${() => readShape(bo.photo)}>Read the shape from the bottle photo</button></div>` : null}
          ${sh && bo.useShape !== false && (view?.src || bo.photo || p.image) ? html`<${ShapeCheck} src=${view?.src || (sh.src === 'product' ? p.image : bo.photo || p.image)} trace=${view?.trace} shape=${sh} from=${sh.src === 'product' || (!sh.src && !bo.photo) ? 'the product photo (mockup)' : 'your bottle photo ①'} />` : null}
          <${MediaField} label="① Bottle photo" hint="optional — without the label; any background" value=${bo.photo} onChange=${(v) => { if (v) setCut({ src: v, then: 'photo' }); else up('bottle.photo', v); }} />
          ${bo.photo ? html`<div class="row" style="margin:-4px 0 12px;flex-wrap:wrap;gap:6px"><button class="btn sm" onClick=${() => setCut({ src: bo.photo, then: 'photo' })}>Remove background</button><button class="btn sm" onClick=${() => readShape(bo.photo)}>Read shape again</button>${sh ? html`<${Tog} label="Use the shape from the photo" value=${bo.useShape !== false} onChange=${(v) => up('bottle.useShape', v)} />` : null}</div>` : null}
          ${reading ? html`<p class="small" style="margin:-4px 0 12px;color:var(--ok)">${reading}</p>` : null}
          <${MediaField} label="② Label" hint="the full flat label strip" value=${p.label} onChange=${(v) => up('label', v)} />
          <${F} label=${'Label front: ' + pct(bo.front)} hint="turn the label until its front faces you"><input type="range" min="0" max="1" step="0.01" value=${bo.front} onInput=${(e) => up('bottle.front', Number(e.target.value))} /><//>
          <div class="grid g2">
            <${F} label=${'Label height: ' + pct(bo.labelScale)}><input type="range" min="0.5" max="1.6" step="0.01" value=${bo.labelScale} onInput=${(e) => up('bottle.labelScale', Number(e.target.value))} /><//>
            <${F} label=${'Label up / down: ' + Math.round(bo.labelOffset * 100)}><input type="range" min="-0.3" max="0.3" step="0.005" value=${bo.labelOffset} onInput=${(e) => up('bottle.labelOffset', Number(e.target.value))} /><//></div>
          ${sh && bo.useShape !== false ? html`<${F} label=${'Where the cap starts: ' + pct(capFrac)} hint="move if the cap colour starts in the wrong place"><input type="range" min="0.4" max="0.98" step="0.005" value=${capFrac} onInput=${(e) => up('bottle.shape', { ...sh, capY: +(Number(e.target.value) * sh.H).toFixed(4) })} /><//>` : null}
          <div class="grid g2"><${Color} label="Bottle colour" value=${bo.body} onChange=${(v) => up('bottle.body', v)} /><${Color} label="Cap colour" value=${bo.cap} onChange=${(v) => up('bottle.cap', v)} /></div>
          ${bo.photo || p.image ? html`<div class="row" style="margin:-4px 0 10px;flex-wrap:wrap;gap:6px"><button class="btn sm" onClick=${() => setPicking('body')}>Pick bottle colour from photo</button><button class="btn sm" onClick=${() => setPicking('cap')}>Pick cap colour from photo</button></div>` : null}
          ${picking ? html`<${ColourPick} src=${bo.photo || p.image} onClose=${() => setPicking(null)} onPick=${(c) => { up('bottle.' + picking, c); toast((picking === 'cap' ? 'Cap' : 'Bottle') + ' colour ' + c); }} />` : null}
          <h3 style="margin:14px 0 6px">Colour balance</h3>
          <div class="grid g2">
            <${F} label=${'Brightness: ' + pct(bo.bright ?? 1)}><input type="range" min="0.4" max="1.8" step="0.01" value=${bo.bright ?? 1} onInput=${(e) => up('bottle.bright', Number(e.target.value))} /><//>
            <${F} label=${'Light strength: ' + pct(bo.light ?? 1)} hint="low = soft, high = strong shadows"><input type="range" min="0.2" max="2" step="0.01" value=${bo.light ?? 1} onInput=${(e) => up('bottle.light', Number(e.target.value))} /><//>
            <${F} label=${'Warm / cool: ' + Math.round((bo.warm ?? 0) * 100)} hint="left = cool blue, right = warm yellow"><input type="range" min="-1" max="1" step="0.01" value=${bo.warm ?? 0} onInput=${(e) => up('bottle.warm', Number(e.target.value))} /><//>
            <${F} label=${'Shine: ' + pct(bo.shine ?? 0.5)} hint="glossy reflections on the bottle"><input type="range" min="0" max="1" step="0.01" value=${bo.shine ?? 0.5} onInput=${(e) => up('bottle.shine', Number(e.target.value))} /><//>
            <${F} label=${'Label brightness: ' + pct(bo.labelBright ?? 1)}><input type="range" min="0.4" max="1.8" step="0.01" value=${bo.labelBright ?? 1} onInput=${(e) => up('bottle.labelBright', Number(e.target.value))} /><//>
            <div style="align-self:end;padding-bottom:14px"><button class="btn sm" onClick=${() => setP((x) => ({ ...x, bottle: { ...x.bottle, bright: 1, light: 1, warm: 0, shine: 0.5, labelBright: 1 } }))}>Reset colour balance</button></div>
          </div>
          <${F} label=${'Cap shine (metal): ' + pct(bo.capMetal)}><input type="range" min="0" max="1" step="0.05" value=${bo.capMetal} onInput=${(e) => up('bottle.capMetal', Number(e.target.value))} /><//>
          <p class="small muted" style="margin:0">Works best for round bottles and jars. Square or flat bottles, and see-through glass, can't be copied exactly.</p>
        </div>
      </div></div>
    ${cut ? html`<${CutOut} src=${cut.src} name=${p.sku || p.name} onClose=${() => setCut(null)} title=${cut.then === 'image' ? 'Clean up the product photo' : null} onDone=${(url) => { const t = cut.then; setCut(null); if (t === 'image') { up('image', url); toast('Product photo cleaned up — press Save product'); } else { up('bottle.photo', url); readShape(url); } }} />` : null}<//>`;
}

/* ================= site editor ================= */
function SectionForm({ s, set }) {
  const u = (k, v) => set({ ...s, [k]: v });
  const nav = html`<${Text} label="Menu label" hint="leave empty to hide from the top menu" value=${s.navLabel} onChange=${(v) => u('navLabel', v)} />`;
  if (s.type === 'hero') return html`
    <${Text} label="Script line (small)" value=${s.tag} onChange=${(v) => u('tag', v)} />
    <${Text} label="Main heading" hint="wrap words in *stars* for italic" value=${s.title} onChange=${(v) => u('title', v)} />
    <${Text} label="Text" multi value=${s.text} onChange=${(v) => u('text', v)} />
    <div class="grid g2"><${Text} label="Button 1 text" value=${s.button1?.label} onChange=${(v) => u('button1', { ...s.button1, label: v })} /><${Text} label="Button 1 link" hint="#products, https://… or whatsapp" value=${s.button1?.href} onChange=${(v) => u('button1', { ...s.button1, href: v })} />
    <${Text} label="Button 2 text" value=${s.button2?.label} onChange=${(v) => u('button2', { ...s.button2, label: v })} /><${Text} label="Button 2 link" value=${s.button2?.href} onChange=${(v) => u('button2', { ...s.button2, href: v })} /></div>
    <${F} label="Layout"><${Seg} value=${s.layout} onChange=${(v) => u('layout', v)} options=${[['left', 'Text left'], ['right', 'Text right'], ['center', 'Centered']]} /><//>
    <${F} label="Products in the hero"><${Seg} value=${s.showcase} onChange=${(v) => u('showcase', v)} options=${[['carousel', '3D carousel'], ['single', 'One at a time'], ['none', 'Hide']]} /><//>
    <div class="grid g2"><${Text} label="Seconds per slide" type="number" value=${s.slideSeconds} onChange=${(v) => u('slideSeconds', v)} />
    <${F} label=${'Text background strength: ' + Math.round((s.overlay ?? 0.85) * 100) + '%'}><input type="range" min="0" max="1" step="0.05" value=${s.overlay ?? 0.85} onInput=${(e) => u('overlay', Number(e.target.value))} /><//></div>
    <${F} label="Background slideshow / videos" hint="if you add exactly one per product, each slide shows with its product"><${ListEd} items=${s.media || []} onChange=${(v) => u('media', v)} make=${() => ({ type: 'image', url: '' })} addLabel="Add slide" title=${(i, m) => 'Slide ' + (i + 1) + (m.type === 'video' ? ' (video)' : '')}
      renderItem=${(m, setM) => html`<${Seg} value=${m.type} onChange=${(v) => setM({ ...m, type: v })} options=${[['image', 'Photo'], ['video', 'Video']]} />
        <div style="margin-top:8px"><${MediaField} label=${m.type === 'video' ? 'Video (MP4)' : 'Photo'} kind=${m.type} value=${m.url} onChange=${(v) => setM({ ...m, url: v })} /></div>
        ${m.type === 'video' ? html`<${MediaField} label="Poster image" hint="shown while the video loads" value=${m.poster} onChange=${(v) => setM({ ...m, poster: v })} />` : null}`} /><//>`;
  if (s.type === 'marquee') return html`<${StrList} label="Ribbon words" items=${s.items || []} onChange=${(v) => u('items', v)} addLabel="Add words" />`;
  if (s.type === 'story') return html`${nav}
    <${Text} label="Big sentence" hint="use {1} {2} {3} where the small pictures go, *stars* for italic" multi value=${s.text} onChange=${(v) => u('text', v)} />
    ${[0, 1, 2].map((i) => html`<${MediaField} label=${'Picture {' + (i + 1) + '}'} value=${(s.images || [])[i]} onChange=${(v) => { const a = [...(s.images || ['', '', ''])]; a[i] = v; u('images', a); }} />`)}
    <${Text} label="Text on the big pink card" multi value=${s.cardText} onChange=${(v) => u('cardText', v)} />`;
  if (s.type === 'products') return html`${nav}
    <${Text} label="Script line" value=${s.kicker} onChange=${(v) => u('kicker', v)} /><${Text} label="Heading" value=${s.title} onChange=${(v) => u('title', v)} /><${Text} label="Text" multi value=${s.text} onChange=${(v) => u('text', v)} />
    <${F} label="Layout"><${Seg} value=${s.layout} onChange=${(v) => u('layout', v)} options=${[['scroll', 'Side-scroll showcase'], ['grid', 'Grid of cards']]} /><//>
    ${s.layout !== 'grid' ? html`<div style="margin-bottom:12px"><${Tog} label="3D bottles (needs a label on the product)" value=${s.use3d !== false} onChange=${(v) => u('use3d', v)} /></div>` : null}
    ${s.layout !== 'grid' ? html`<div class="card" style="margin-bottom:12px"><h3 style="margin:0 0 10px">Mockups on the first screen</h3>
      <div style="margin-bottom:10px"><${Tog} label="Same size for all mockups (cuts the empty space around each photo)" value=${s.fanEqual !== false} onChange=${(v) => u('fanEqual', v)} /></div>
      <div class="grid g2"><${F} label=${'Mockup size: ' + Math.round((s.fanSize ?? 1) * 100) + '%'}><input type="range" min="0.5" max="1.5" step="0.01" value=${s.fanSize ?? 1} onInput=${(e) => u('fanSize', Number(e.target.value))} /><//>
      <${F} label=${'Spacing: ' + Math.round((s.fanSpread ?? 1) * 100) + '%'} hint="100% = spread across the space, lower = closer together"><input type="range" min="0.4" max="1" step="0.01" value=${Math.min(1, s.fanSpread ?? 1)} onInput=${(e) => u('fanSpread', Number(e.target.value))} /><//></div></div>` : null}
    <${Text} label="Small note" value=${s.sampleNote} onChange=${(v) => u('sampleNote', v)} />
    <p class="small muted">Edit the products themselves on the Products page.</p>`;
  if (s.type === 'ingredients') return html`${nav}
    <${Text} label="Script line" value=${s.kicker} onChange=${(v) => u('kicker', v)} /><${Text} label="Heading" value=${s.title} onChange=${(v) => u('title', v)} />
    <${F} label="Layout"><${Seg} value=${s.layout} onChange=${(v) => u('layout', v)} options=${[['scroll', 'Side-scroll'], ['grid', 'Grid']]} /><//>
    <${ListEd} items=${s.items || []} onChange=${(v) => u('items', v)} make=${() => ({ image: '', name: '', text: '' })} addLabel="Add ingredient" title=${(i, g) => g.name || 'Ingredient ' + (i + 1)}
      renderItem=${(g, setG) => html`<${MediaField} label="Round picture" value=${g.image} onChange=${(v) => setG({ ...g, image: v })} /><${Text} label="Name" value=${g.name} onChange=${(v) => setG({ ...g, name: v })} /><${Text} label="Text" value=${g.text} onChange=${(v) => setG({ ...g, text: v })} />`} />`;
  if (s.type === 'why') return html`${nav}
    <${Text} label="Heading" hint="*stars* make a gold word" value=${s.title} onChange=${(v) => u('title', v)} />
    <${Sel} label="Cards per row" value=${String(s.columns || 4)} onChange=${(v) => u('columns', Number(v))} options=${['2', '3', '4']} />
    <${ListEd} items=${s.items || []} onChange=${(v) => u('items', v)} make=${() => ({ icon: 'star', title: '', text: '', color: '#ffe1ec' })} addLabel="Add card" title=${(i, w) => w.title || 'Card ' + (i + 1)}
      renderItem=${(w, setW) => html`<div class="grid g2"><${Sel} label="Icon" value=${w.icon} onChange=${(v) => setW({ ...w, icon: v })} options=${ICONS} /><${Color} label="Card colour" value=${w.color} onChange=${(v) => setW({ ...w, color: v })} /></div>
        <${Text} label="Title" value=${w.title} onChange=${(v) => setW({ ...w, title: v })} /><${Text} label="Text" value=${w.text} onChange=${(v) => setW({ ...w, text: v })} />`} />`;
  if (s.type === 'order') return html`${nav}
    <${Text} label="Heading" value=${s.title} onChange=${(v) => u('title', v)} /><${Text} label="Sub-line (Sinhala works)" value=${s.subtitle} onChange=${(v) => u('subtitle', v)} />
    <${Tog} label="Show product cards" value=${s.showProducts !== false} onChange=${(v) => u('showProducts', v)} />`;
  return html`<p class="muted">No options.</p>`;
}

function SiteEditor({ user }) {
  const [c, setC] = useState(null); const [meta, setMeta] = useState({}); const [tab, setTab] = useState('sections'); const [sel, setSel] = useState(0);
  const [saving, setSaving] = useState(''); const [revs, setRevs] = useState(null); const dragI = useRef(null); const [overI, setOverI] = useState(-1);
  const first = useRef(true); const timer = useRef();
  const load = () => api('/content').then((r) => { first.current = true; setC(r.draft); setMeta({ unpublished: r.unpublished }); });
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!c) return; if (first.current) { first.current = false; return; }
    setSaving('Saving…'); clearTimeout(timer.current);
    timer.current = setTimeout(() => api('/content', { method: 'PUT', body: { data: c } }).then(() => { setSaving('Draft saved'); setMeta((m) => ({ ...m, unpublished: true })); }).catch((e) => { setSaving('Not saved'); toast(e.message, true); }), 900);
  }, [c]);
  if (!c) return html`<p class="muted">Loading…</p>`;
  const up = (path, v) => setC((x) => { const y = clone(x); let t = y; const k = path.split('.'); k.slice(0, -1).forEach((s) => { t[s] = t[s] || {}; t = t[s]; }); t[k.at(-1)] = v; return y; });
  const setSecs = (a) => setC((x) => ({ ...x, sections: a }));
  const secs = c.sections;
  const publish = async () => { clearTimeout(timer.current); await api('/content', { method: 'PUT', body: { data: c } }); await run(() => api('/content/publish', { method: 'POST' }), 'Published! The website is updated.'); setMeta({ unpublished: false }); setSaving(''); };
  const discard = async () => { if (!(await confirmBox('Throw away all unpublished changes and go back to the live version?', 'Discard changes'))) return; const r = await run(() => api('/content/discard', { method: 'POST' }), 'Changes discarded'); first.current = true; setC(r.draft); setMeta({ unpublished: false }); };
  const preview = async () => { clearTimeout(timer.current); await api('/content', { method: 'PUT', body: { data: c } }); setSaving('Draft saved'); window.open('/?preview=1', '_blank'); };
  const mv = (i, d) => { const a = [...secs]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setSecs(a); setSel(j); };
  const drop = (i) => { const from = dragI.current; setOverI(-1); if (from == null || from === i) return; const a = [...secs]; const [m] = a.splice(from, 1); a.splice(i, 0, m); setSecs(a); setSel(i); dragI.current = null; };
  const addSec = (type) => { const base = { marquee: { items: ['New ribbon text'] }, story: { navLabel: '', text: 'Write your sentence {1} here.', images: ['', '', ''], cardText: '' }, why: { navLabel: '', title: 'Why choose us', columns: 3, items: [] }, order: { navLabel: '', title: 'Order now', subtitle: '', showProducts: true }, ingredients: { navLabel: '', kicker: '', title: 'Ingredients', layout: 'grid', items: [] } }[type];
    const a = [...secs, { id: type + '-' + Math.random().toString(36).slice(2, 6), type, enabled: true, ...base }]; setSecs(a); setSel(a.length - 1); };
  const delSec = async (i) => { if (!(await confirmBox(`Remove the "${SEC_NAMES[secs[i].type]}" section? You can turn sections off instead to hide them.`, 'Remove section'))) return; setSecs(secs.filter((_, j) => j !== i)); setSel(0); };
  const T = c.theme, O = c.ordering, CO = c.contact, A = c.animations, S = c.seo, FT = c.footer;
  const tabs = [['sections', 'Sections & layout'], ['theme', 'Theme'], ['contact', 'Contact & ordering'], ['animations', 'Animations'], ['texts', 'Site texts'], ['footer', 'Footer'], ['seo', 'Google & sharing'], ...(user.role === 'owner' ? [['history', 'History']] : [])];
  const cur = secs[sel];
  return html`<div class="top"><div><h1>Site editor</h1><div class="small muted">${saving || (meta.unpublished ? 'Draft has unpublished changes' : 'Draft matches the live site')}</div></div>
    <div class="acts"><button class="btn" onClick=${preview}>Preview draft ↗</button>${meta.unpublished ? html`<button class="btn d" onClick=${discard}>Discard</button>` : null}<button class="btn g" onClick=${publish}>Publish to website</button></div></div>
    <div class="tabs">${tabs.map(([k, l]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => { setTab(k); if (k === 'history') api('/content/revisions').then((r) => setRevs(r.revisions)); }}>${l}</button>`)}</div>
    ${tab === 'sections' ? html`<div class="editor"><div class="card sticky"><h3 style="margin-bottom:4px">Page sections</h3><p class="small muted" style="margin:0 0 10px">Drag to change the order. Switch off to hide.</p>
        <div class="slist">${secs.map((s, i) => html`<div key=${s.id} class=${'sitem' + (i === sel ? ' on' : '') + (s.enabled === false ? ' off' : '') + (overI === i ? ' dragover' : '')} draggable="true"
          onDragStart=${() => { dragI.current = i; }} onDragOver=${(e) => { e.preventDefault(); setOverI(i); }} onDragLeave=${() => setOverI(-1)} onDrop=${() => drop(i)} onClick=${() => setSel(i)}>
          <span class="hd" title="Drag">⋮⋮</span><span class="nm">${SEC_NAMES[s.type]}${s.navLabel ? html` <span class="small muted">· ${s.navLabel}</span>` : null}</span>
          <span onClick=${(e) => e.stopPropagation()}><${Tog} value=${s.enabled !== false} onChange=${(v) => setSecs(secs.map((x, j) => (j === i ? { ...x, enabled: v } : x)))} /></span></div>`)}</div>
        <select style="margin-top:12px" onChange=${(e) => { if (e.target.value) addSec(e.target.value); e.target.value = ''; }}><option value="">+ Add a section…</option><option value="marquee">Gold ribbon</option><option value="story">Story</option><option value="why">Why choose us</option><option value="ingredients">Ingredients</option><option value="order">Order section</option></select></div>
      <div class="card">${cur ? html`<div class="row" style="margin-bottom:14px"><h2>${SEC_NAMES[cur.type]}</h2><span class="sp"></span>
          <button class="btn sm ic" title="Move up" onClick=${() => mv(sel, -1)}>↑</button><button class="btn sm ic" title="Move down" onClick=${() => mv(sel, 1)}>↓</button>
          ${!['hero', 'products'].includes(cur.type) ? html`<button class="btn sm d" onClick=${() => delSec(sel)}>Remove</button>` : null}</div>
        <${SectionForm} key=${cur.id} s=${cur} set=${(v) => setSecs(secs.map((x, j) => (j === sel ? v : x)))} />` : html`<p class="muted">Pick a section.</p>`}</div></div>` : null}
    ${tab === 'theme' ? html`<div class="grid g2"><div class="card"><h2 style="margin-bottom:12px">Colours</h2><div class="grid g2">
        <${Color} label="Page background" value=${T.colors.page} onChange=${(v) => up('theme.colors.page', v)} /><${Color} label="Pink (buttons)" value=${T.colors.rose} onChange=${(v) => up('theme.colors.rose', v)} />
        <${Color} label="Dark pink (accents)" value=${T.colors.roseDark} onChange=${(v) => up('theme.colors.roseDark', v)} /><${Color} label="Gold" value=${T.colors.gold} onChange=${(v) => up('theme.colors.gold', v)} />
        <${Color} label="Gold shine (light)" value=${T.colors.goldLight} onChange=${(v) => up('theme.colors.goldLight', v)} /><${Color} label="Gold shadow (dark)" value=${T.colors.goldDark} onChange=${(v) => up('theme.colors.goldDark', v)} />
        <${Color} label="Text" value=${T.colors.ink} onChange=${(v) => up('theme.colors.ink', v)} /><${Color} label="Soft text" value=${T.colors.ink2} onChange=${(v) => up('theme.colors.ink2', v)} /></div></div>
      <div class="card"><h2 style="margin-bottom:12px">Logo & fonts</h2><${MediaField} label="Logo" value=${T.logo} defaultBg=${true} onChange=${(v) => up('theme.logo', v)} />
        <div class="grid g2"><${Sel} label="Headings" value=${T.fonts.heading} onChange=${(v) => up('theme.fonts.heading', v)} options=${FONTS.heading} /><${Sel} label="Body text" value=${T.fonts.body} onChange=${(v) => up('theme.fonts.body', v)} options=${FONTS.body} />
        <${Sel} label="Script (handwriting)" value=${T.fonts.script} onChange=${(v) => up('theme.fonts.script', v)} options=${FONTS.script} /><${Sel} label="Brand letters" value=${T.fonts.brand} onChange=${(v) => up('theme.fonts.brand', v)} options=${FONTS.brand} /></div>
        <${Tog} label="Pink & gold mouse pointer" value=${T.customCursor !== false} onChange=${(v) => up('theme.customCursor', v)} /></div></div>` : null}
    ${tab === 'contact' ? html`<div class="grid g2"><div class="card"><h2 style="margin-bottom:12px">Contact</h2>
        <${Text} label="WhatsApp number" hint="for all WhatsApp buttons" value=${CO.whatsapp} onChange=${(v) => up('contact.whatsapp', v)} /><${Text} label="Phone" value=${CO.phone} onChange=${(v) => up('contact.phone', v)} />
        <${Text} label="Email" value=${CO.email} onChange=${(v) => up('contact.email', v)} /><${Text} label="Address" multi value=${CO.address} onChange=${(v) => up('contact.address', v)} />
        <${Text} label="Brand line (footer)" value=${CO.brandLine} onChange=${(v) => up('contact.brandLine', v)} /></div>
      <div class="card"><h2 style="margin-bottom:12px">Ordering</h2>
        <${F} label="How customers order"><${Seg} value=${O.mode} onChange=${(v) => up('ordering.mode', v)} options=${[['both', 'Cart + WhatsApp'], ['cart', 'Cart only'], ['whatsapp', 'WhatsApp only']]} /><//>
        <div class="grid g2"><${Text} label="Delivery fee (Rs.)" type="number" value=${O.deliveryFee} onChange=${(v) => up('ordering.deliveryFee', v)} /><${Text} label="Free delivery over (Rs.)" hint="0 = never free" type="number" value=${O.freeOver} onChange=${(v) => up('ordering.freeOver', v)} /></div>
        <${Text} label="Payment note" value=${O.codNote} onChange=${(v) => up('ordering.codNote', v)} /><${Text} label="Thank-you message" multi value=${O.thankYou} onChange=${(v) => up('ordering.thankYou', v)} /></div></div>` : null}
    ${tab === 'animations' ? html`<div class="card" style="max-width:640px"><div class="grid" style="gap:14px">
        <${Tog} label="Animations on" value=${A.enabled !== false} onChange=${(v) => up('animations.enabled', v)} />
        <${Tog} label="Opening logo animation (loader)" value=${A.loader !== false} onChange=${(v) => up('animations.loader', v)} />
        <${Tog} label="Smooth scrolling" value=${A.smoothScroll !== false} onChange=${(v) => up('animations.smoothScroll', v)} />
        <${Tog} label="Gold & pink sparkles in the hero" value=${A.sparkles !== false} onChange=${(v) => up('animations.sparkles', v)} />
        <${Tog} label="Products: snap to a whole panel when you stop scrolling" value=${A.snap !== false} onChange=${(v) => up('animations.snap', v)} />
        <${F} label=${'Scroll smoothness: ' + (A.smoothness ?? 0.14)} hint="lower = softer and slower, higher = snappier"><input type="range" min="0.05" max="0.4" step="0.01" value=${A.smoothness ?? 0.14} onInput=${(e) => up('animations.smoothness', Number(e.target.value))} /><//></div></div>` : null}
    ${tab === 'texts' ? html`<div class="banner pink" style="margin-bottom:14px">Change any word shown on the website. Leave a box empty to use the English default (shown in grey). Sinhala works too. In WhatsApp messages keep {product}, {price} and {order} — they are filled in automatically.</div>
      <div class="grid g2">${TEXT_GROUPS.map(([g, list]) => html`<div class="card"><h2 style="margin-bottom:12px">${g}</h2>${list.map(([k, d]) => html`<${Text} label=${d.length > 34 ? d.slice(0, 34) + '…' : d} multi=${k.startsWith('wa')} value=${(c.texts || {})[k] || ''} ph=${d} onChange=${(v) => up('texts.' + k, v)} />`)}</div>`)}</div>` : null}
    ${tab === 'footer' ? html`<div class="card" style="max-width:760px"><${Text} label="Big outline word" value=${FT.giantText} onChange=${(v) => up('footer.giantText', v)} />
        <${Text} label="Disclaimer" multi value=${FT.disclaimer} onChange=${(v) => up('footer.disclaimer', v)} /><${Text} label="Copyright" value=${FT.copyright} onChange=${(v) => up('footer.copyright', v)} /></div>` : null}
    ${tab === 'seo' ? html`<div class="card" style="max-width:760px"><${Text} label="Page title" hint="shown in Google and the browser tab" value=${S.title} onChange=${(v) => up('seo.title', v)} />
        <${Text} label="Description" hint="about 150 characters" multi value=${S.description} onChange=${(v) => up('seo.description', v)} />
        <${MediaField} label="Share image" hint="shown when the link is shared on Facebook/WhatsApp (1200×630)" value=${S.shareImage} onChange=${(v) => up('seo.shareImage', v)} /></div>` : null}
    ${tab === 'history' ? html`<div class="card" style="max-width:760px"><p class="muted" style="margin-top:0">Every publish is saved. Restore one to load it into the draft, then preview and publish it again.</p>
        ${!revs ? html`<p class="muted">Loading…</p>` : revs.map((r) => html`<div class="row" style="padding:8px 0;border-bottom:1px solid #f7e8ee"><span>${dt(r.created_at)} · ${r.name || '—'}</span><span class="sp"></span><button class="btn sm" onClick=${async () => { if (!(await confirmBox('Load this version into the draft?', 'Restore', false))) return; const x = await run(() => api('/content/revisions/' + r.id + '/restore', { method: 'POST' }), 'Loaded into draft'); first.current = true; setC(x.draft); setMeta({ unpublished: true }); }}>Restore</button></div>`)}
        <div style="margin-top:14px"><button class="btn d sm" onClick=${async () => { if (!(await confirmBox('Load the original NOVI design into the draft? Your live site will not change until you publish.', 'Load defaults'))) return; const x = await run(() => api('/content/reset-defaults', { method: 'POST' }), 'Defaults loaded into draft'); first.current = true; setC(x.draft); setMeta({ unpublished: true }); }}>Load the original design</button></div></div>` : null}`;
}

/* ================= users ================= */
function Users({ user }) {
  const [list, setList] = useState(null); const [ed, setEd] = useState(null);
  const load = () => api('/users').then((r) => setList(r.users));
  useEffect(() => { load(); }, []);
  const save = async () => { await run(() => api(ed.id ? '/users/' + ed.id : '/users', { method: ed.id ? 'PUT' : 'POST', body: ed }), 'Saved'); setEd(null); load(); };
  const del = async (u) => { if (!(await confirmBox(`Delete the login for ${u.name}?`, 'Delete login'))) return; await run(() => api('/users/' + u.id, { method: 'DELETE' }), 'Deleted'); load(); };
  return html`<div class="top"><h1>Users</h1><button class="btn p" onClick=${() => setEd({ name: '', email: '', password: '', role: 'editor', active: true })}>+ Add user</button></div>
    <div class="banner pink" style="margin-bottom:14px"><b>Owner</b>: everything, including users, API keys and deleting. <b>Editor</b>: site content, products, media and orders (can't delete orders or products).</div>
    <div class="card" style="padding:6px 8px">${!list ? html`<p class="muted">Loading…</p>` : html`<table class="tbl"><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr>
      ${list.map((u) => html`<tr><td><b>${u.name}</b>${u.id === user.id ? html` <span class="small muted">(you)</span>` : null}</td><td>${u.email}</td><td>${u.role === 'owner' ? 'Owner' : 'Editor'}</td><td>${u.active ? 'Active' : 'Disabled'}</td><td class="small">${dt(u.last_login_at)}</td>
        <td class="n"><button class="btn sm" onClick=${() => setEd({ ...u, active: !!u.active, password: '' })}>Edit</button>${u.id !== user.id ? html` <button class="btn sm ic d" onClick=${() => del(u)}>✕</button>` : null}</td></tr>`)}</table>`}</div>
    ${ed ? html`<${Modal} title=${ed.id ? 'Edit ' + ed.name : 'New user'} onClose=${() => setEd(null)} foot=${html`<button class="btn" onClick=${() => setEd(null)}>Cancel</button><button class="btn p" onClick=${save}>Save</button>`}>
      <${Text} label="Name" value=${ed.name} onChange=${(v) => setEd({ ...ed, name: v })} />
      ${ed.id ? null : html`<${Text} label="Email (login)" type="email" value=${ed.email} onChange=${(v) => setEd({ ...ed, email: v })} />`}
      <${Text} label=${ed.id ? 'New password' : 'Password'} hint=${ed.id ? 'leave empty to keep the current one' : 'at least 8 characters'} type="password" value=${ed.password} onChange=${(v) => setEd({ ...ed, password: v })} />
      <${F} label="Role"><${Seg} value=${ed.role} onChange=${(v) => setEd({ ...ed, role: v })} options=${[['editor', 'Editor'], ['owner', 'Owner']]} /><//>
      ${ed.id ? html`<${Tog} label="Can log in" value=${ed.active} onChange=${(v) => setEd({ ...ed, active: v })} />` : null}<//>` : null}`;
}

/* ================= API keys + webhook ================= */
function ApiPage() {
  const [d, setD] = useState(null); const [w, setW] = useState(null); const [nk, setNk] = useState(null); const [made, setMade] = useState(''); const [secret, setSecret] = useState('');
  const load = () => Promise.all([api('/keys'), api('/webhook')]).then(([k, h]) => { setD(k); setW(h); });
  useEffect(() => { load(); }, []);
  if (!d || !w) return html`<p class="muted">Loading…</p>`;
  const base = location.origin;
  const create = async () => { const r = await run(() => api('/keys', { method: 'POST', body: nk })); setMade(r.key); setNk(null); load(); };
  const revoke = async (k) => { if (!(await confirmBox(`Revoke "${k.name}"? Anything using this key (like NoviTech WA) stops working until you give it a new key.`, 'Revoke key'))) return; await run(() => api('/keys/' + k.id, { method: 'DELETE' }), 'Key revoked'); load(); };
  const wh = w.webhook;
  const saveWh = async () => { await run(() => api('/webhook', { method: 'PUT', body: { url: wh.url, enabled: wh.enabled, events: wh.events, secret } }), 'Webhook saved'); setSecret(''); load(); };
  const test = async () => { const r = await run(() => api('/webhook/test', { method: 'POST' })); const x = r.result; toast(x?.status === 'delivered' ? 'Test delivered ✓' : 'Test failed: ' + (x?.last_error || 'no response'), x?.status !== 'delivered'); load(); };
  const setWh = (k, v) => setW({ ...w, webhook: { ...wh, [k]: v } });
  return html`<div class="top"><h1>API & NoviTech WA</h1></div>
    <div class="card" style="margin-bottom:16px"><div class="row" style="margin-bottom:10px"><h2>API keys</h2><span class="sp"></span><button class="btn p" onClick=${() => setNk({ name: 'NoviTech WA', scopes: [...d.scopes] })}>+ Create key</button></div>
      <p class="small muted" style="margin-top:0">Give a key to NoviTech WA (Settings → Website) so it can read orders and update their status. API address: <b>${base}/api/v1</b></p>
      ${made ? html`<div class="banner" style="margin-bottom:12px"><b>Copy this key now — it will not be shown again.</b><div class="keybox" style="margin:8px 0">${made}</div><button class="btn sm" onClick=${() => navigator.clipboard?.writeText(made).then(() => toast('Key copied'))}>Copy key</button> <button class="btn sm" onClick=${() => setMade('')}>I saved it</button></div>` : null}
      ${d.keys.length ? html`<table class="tbl"><tr><th>Name</th><th>Key</th><th>Permissions</th><th>Last used</th><th></th></tr>${d.keys.map((k) => html`<tr style=${k.revoked_at ? 'opacity:.5' : ''}><td><b>${k.name}</b></td><td class="small">${k.prefix}…</td><td class="small">${k.scopes.replaceAll(',', ', ')}</td><td class="small">${k.revoked_at ? 'Revoked ' + dt(k.revoked_at) : dt(k.last_used_at)}</td><td class="n">${k.revoked_at ? null : html`<button class="btn sm d" onClick=${() => revoke(k)}>Revoke</button>`}</td></tr>`)}</table>` : html`<p class="muted">No keys yet.</p>`}</div>
    <div class="card"><h2 style="margin-bottom:6px">Webhook (send new orders to NoviTech WA instantly)</h2>
      <p class="small muted" style="margin-top:0">Paste the webhook URL and secret that NoviTech WA shows you. Every new order and status change is sent there, signed with the secret.</p>
      <${Text} label="Webhook URL" value=${wh.url} onChange=${(v) => setWh('url', v)} ph="https://api.novitechwa.com/webhooks/website/…" />
      <${Text} label="Signing secret" hint=${wh.hasSecret ? 'saved (' + wh.secretHint + ') — paste a new one to change it' : 'paste from NoviTech WA'} type="password" value=${secret} onChange=${setSecret} />
      <div class="row" style="margin-bottom:12px">${w.events.map((e) => html`<label class="row small" style="gap:6px"><input type="checkbox" checked=${wh.events.includes(e)} onChange=${(ev) => setWh('events', ev.target.checked ? [...wh.events, e] : wh.events.filter((x) => x !== e))} />${e}</label>`)}</div>
      <div class="row"><${Tog} label="Webhook on" value=${wh.enabled} onChange=${(v) => setWh('enabled', v)} /><span class="sp"></span><button class="btn" onClick=${test}>Send test</button><button class="btn p" onClick=${saveWh}>Save webhook</button></div>
      <h3 style="margin:18px 0 8px">Recent deliveries</h3>
      ${w.deliveries.length ? html`<div class="tblwrap"><table class="tbl"><tr><th>When</th><th>Event</th><th>Order</th><th>Status</th><th>Tries</th><th>Last error</th><th></th></tr>${w.deliveries.map((x) => html`<tr><td class="small">${dt(x.created_at)}</td><td class="small">${x.event}</td><td>${x.order_no || '—'}</td>
        <td><span class=${'pill ' + (x.status === 'delivered' ? 'st-delivered' : x.status === 'failed' ? 'st-new' : 'st-packing')}>${x.status}</span></td><td>${x.attempts}</td><td class="small muted">${x.last_error || ''}</td>
        <td>${x.status !== 'delivered' ? html`<button class="btn sm" onClick=${async () => { await run(() => api('/webhook/deliveries/' + x.id + '/retry', { method: 'POST' }), 'Retrying'); setTimeout(load, 1500); }}>Retry</button>` : null}</td></tr>`)}</table></div>` : html`<p class="muted small">Nothing sent yet.</p>`}</div>
    ${nk ? html`<${Modal} title="Create API key" onClose=${() => setNk(null)} foot=${html`<button class="btn" onClick=${() => setNk(null)}>Cancel</button><button class="btn p" onClick=${create}>Create key</button>`}>
      <${Text} label="Name" hint="who uses it" value=${nk.name} onChange=${(v) => setNk({ ...nk, name: v })} />
      <${F} label="Permissions">${d.scopes.map((s) => html`<label class="row" style="gap:8px"><input type="checkbox" checked=${nk.scopes.includes(s)} onChange=${(e) => setNk({ ...nk, scopes: e.target.checked ? [...nk.scopes, s] : nk.scopes.filter((x) => x !== s) })} />${{ 'orders:read': 'Read orders', 'orders:write': 'Update order status', 'products:read': 'Read products' }[s]}</label>`)}<//><//>` : null}`;
}

/* ================= account ================= */
function Account({ user, setUser }) {
  const [name, setName] = useState(user.name); const [cur, setCur] = useState(''); const [pw, setPw] = useState('');
  const save = async () => { await run(() => api('/me', { method: 'POST', body: { name, currentPassword: cur, newPassword: pw || undefined } }), 'Saved'); setUser({ ...user, name }); setCur(''); setPw(''); };
  return html`<div class="top"><h1>My account</h1></div><div class="card" style="max-width:520px"><${Text} label="Name" value=${name} onChange=${setName} /><p class="small muted">Email: ${user.email} · ${user.role === 'owner' ? 'Owner' : 'Editor'}</p>
    <h3 style="margin:14px 0 10px">Change password</h3><${Text} label="Current password" type="password" value=${cur} onChange=${setCur} /><${Text} label="New password" hint="at least 8 characters" type="password" value=${pw} onChange=${setPw} />
    <button class="btn p" onClick=${save}>Save</button></div>`;
}

/* ================= shell ================= */
const NAV = [
  ['dashboard', 'Dashboard', '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>'],
  ['orders', 'Orders', '<path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/>'],
  ['products', 'Products', '<rect x="7" y="7" width="10" height="14" rx="3"/><path d="M9 3h6v4H9z"/>'],
  ['site', 'Site editor', '<path d="M4 4h16v16H4z"/><path d="M4 9h16M9 9v11"/>'],
  ['media', 'Media library', '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>'],
  ['users', 'Users', '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-5-6"/>', 'owner'],
  ['api', 'API & NoviTech', '<path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12"/>', 'owner'],
  ['account', 'My account', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
];
let audioCtx;
const ding = () => { try { audioCtx = audioCtx || new AudioContext(); [880, 1320].forEach((f, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination); const t = audioCtx.currentTime + i * 0.15; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.start(t); o.stop(t + 0.4); }); } catch (e) {} };

function Login({ onIn }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { const r = await api('/login', { method: 'POST', body: { email, password: pw } }); onIn(r.user); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return html`<div class="login"><form class="card" onSubmit=${go}><img src="/site/img/logo.webp" alt="NOVI" /><h2 style="text-align:center;margin-bottom:18px">Admin login</h2>
    <${Text} label="Email" type="email" value=${email} onChange=${setEmail} /><${Text} label="Password" type="password" value=${pw} onChange=${setPw} />
    ${err ? html`<p style="color:var(--bad);margin:0 0 10px">${err}</p>` : null}<button class="btn p" style="width:100%" disabled=${busy}>${busy ? 'Logging in…' : 'Log in'}</button></form></div>`;
}

function App() {
  const [user, setUser] = useState(undefined); const [route, setRoute] = useState((location.hash.slice(2) || 'dashboard').split('/')[0]); const [unseen, setUnseen] = useState(0); const [menu, setMenu] = useState(false);
  const last = useRef(null);
  useEffect(() => { api('/me').then((r) => { setUser(r.user); mediaLimits = r.uploads; }).catch(() => setUser(null)); const h = () => { setRoute((location.hash.slice(2) || 'dashboard').split('/')[0]); setMenu(false); }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  useEffect(() => {
    if (!user) return;
    const poll = () => api('/orders/unseen').then((r) => { if (last.current !== null && r.count > last.current) { ding(); toast('🛍 New order received!'); } last.current = r.count; setUnseen(r.count); }).catch(() => {});
    poll(); const t = setInterval(poll, 20000); return () => clearInterval(t);
  }, [user]);
  useEffect(() => { document.title = unseen ? `(${unseen}) NOVI Admin` : 'NOVI Admin'; }, [unseen]);
  if (user === undefined) return html`<div class="boot">Loading…</div>`;
  if (!user) return html`<${Login} onIn=${(u) => { setUser(u); api('/me').then((r) => { mediaLimits = r.uploads; }); }} /><${Toasts} />`;
  const go = (r) => { location.hash = '#/' + r; };
  const logout = async () => { await api('/logout', { method: 'POST' }); setUser(null); };
  const allowed = NAV.filter((n) => !n[3] || user.role === 'owner');
  const r = allowed.find((n) => n[0] === route) ? route : 'dashboard';
  const page = { dashboard: html`<${Dashboard} go=${go} />`, orders: html`<${Orders} user=${user} />`, products: html`<${Products} user=${user} />`, site: html`<${SiteEditor} user=${user} />`, media: html`<${MediaPage} />`, users: html`<${Users} user=${user} />`, api: html`<${ApiPage} />`, account: html`<${Account} user=${user} setUser=${setUser} />` }[r];
  return html`<div class="layout"><aside class=${'side' + (menu ? ' open' : '')}><div class="brand"><img src="/site/img/logo.webp" alt="NOVI" /><b>ADMIN</b></div>
      ${allowed.map(([k, l, ic]) => html`<a class=${'nv' + (r === k ? ' on' : '')} href=${'#/' + k}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" dangerouslySetInnerHTML=${{ __html: ic }}></svg>${l}${k === 'orders' && unseen ? html`<span class="badge">${unseen}</span>` : null}</a>`)}
      <a class="nv" href="/" target="_blank"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M10 14 20 4M19 14v6H4V5h6"/></svg>View website</a>
      <div class="me"><b>${user.name}</b>${user.role === 'owner' ? 'Owner' : 'Editor'} · <a href="#" onClick=${(e) => { e.preventDefault(); logout(); }}>Log out</a></div></aside>
    <main class="main"><button class="btn menu-t" style="margin-bottom:12px" onClick=${() => setMenu(!menu)}>☰ Menu</button>${page}</main></div><${Toasts} /><${Confirm} />`;
}
render(html`<${App} />`, document.getElementById('app'));
