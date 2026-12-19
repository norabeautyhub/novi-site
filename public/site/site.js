/* NOVI website — renders the sections from the admin content, runs animations, cart and checkout. */
{
const S = JSON.parse(document.getElementById('site-data').textContent);
const C = S.content, PR = S.products || [];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (s) => esc(s).replace(/\*(.+?)\*/g, '<em>$1</em>');
const ORD = C.ordering || {}, CON = C.contact || {}, TH = C.theme || {}, AN = C.animations || {};
const cur = ORD.currency || 'LKR';
const rs = (n) => (cur === 'LKR' ? 'Rs. ' : cur + ' ') + Number(n || 0).toLocaleString('en-LK');
const digits = (p) => String(p || '').replace(/\D/g, '');
const wa = (t) => 'https://wa.me/' + digits(CON.whatsapp) + '?text=' + encodeURIComponent(t);
const mode = ORD.mode || 'both';
const useCart = mode !== 'whatsapp';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const animOn = AN.enabled !== false && !reduce && !!window.gsap;
const href = (h) => (h === 'whatsapp' ? wa(t('waGeneral')) : /^(#|https?:|\/)/.test(h || '') ? h : '#');
const ext = (h) => (/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : '');
const byId = new Map(PR.map((p) => [p.id, p]));
/* ---------- site texts (editable in Admin → Site editor → Site texts) ---------- */
const TX = { addToCart: 'Add to cart', orderWhatsApp: 'Order on WhatsApp', orderShort: 'Order', whatsappBtn: 'WhatsApp', viewCart: 'View cart', orderNow: 'Order now',
  added: 'added to your cart', cartTitle: 'Your cart', cartEmpty: 'Your cart is empty.', browse: 'Browse products', checkout: 'Checkout', detailsTitle: 'Delivery details',
  fName: 'Full name', fPhone: 'Phone', fPhonePh: '07X XXX XXXX', fWhatsapp: 'WhatsApp (if different)', fWhatsappPh: 'Optional', fAddress: 'Delivery address', fCity: 'City', fDistrict: 'District', fChoose: 'Choose…',
  fNote: 'Note (optional)', fNotePh: 'Landmark, best time to call…', subtotal: 'Subtotal', delivery: 'Delivery', free: 'Free', total: 'Total', payment: 'Payment',
  placeOrder: 'Place order', placing: 'Placing order…', backToCart: 'Back to cart', remove: 'Remove', orderPlaced: 'Order placed', thanks: 'Thank you!',
  confirmWhatsApp: 'Confirm on WhatsApp', continueShopping: 'Continue shopping', callLine: 'Prefer to call?', dragTurn: 'Drag to turn', scrollHint: 'SCROLL', scrollGo: 'Scroll',
  visit: 'Visit', contact: 'Contact', whatsappUs: 'WhatsApp us', orderError: 'Could not place the order. Please try again.', offline: 'No connection. Please check your internet and try again.',
  waGeneral: 'Hi NOVI! I would like to know more about your products.', waProduct: 'Hi NOVI! I would like to order {product} ({price}).', waPlaced: 'Hi NOVI! I placed order {order}.', ...Object.fromEntries(Object.entries(C.texts || {}).filter(([, v]) => v)) };
const t = (k) => TX[k] ?? k;
const waProd = (p) => wa(t('waProduct').replaceAll('{product}', p.name).replaceAll('{price}', rs(p.price)));

/* ---------- theme ---------- */
const root = document.documentElement.style;
const col = TH.colors || {};
[['--page', col.page], ['--rose', col.rose], ['--rose-d', col.roseDark], ['--gold', col.gold], ['--gold-l', col.goldLight], ['--gold-d', col.goldDark], ['--ink', col.ink], ['--ink2', col.ink2]].forEach(([k, v]) => v && root.setProperty(k, v));
const F = TH.fonts || {};
if (F.heading) root.setProperty('--f-head', `"${F.heading}",Georgia,serif`);
if (F.body) root.setProperty('--f-body', `"${F.body}",system-ui,sans-serif`);
if (F.script) root.setProperty('--f-script', `"${F.script}",cursive`);
if (F.brand) root.setProperty('--f-brand', `"${F.brand}",Georgia,serif`);
if (TH.customCursor !== false) document.body.classList.add('cur');
if (!animOn) document.body.classList.add('no-anim');

/* ---------- icons ---------- */
const I = {
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3Z"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
};
const LINE = { heart: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10Z"/>', leaf: '<path d="M5 19c8 0 14-6 14-14C11 5 5 11 5 19Zm0 0 7-7"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', chat: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/>', gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1Zm0 0c2-4 6-4 6-1s-6 1-6 1Z"/>' };
const line = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE[k] || LINE.star}</svg>`;

/* ---------- buy buttons ---------- */
const buyBtns = (p, small) => {
  const s = small ? ' btn-sm' : '';
  const w = `<a class="btn ${useCart ? 'btn-wa' : 'btn-rose'}${s}" href="${waProd(p)}" target="_blank" rel="noopener" aria-label="${esc(t('orderWhatsApp'))}: ${esc(p.name)}">${I.wa}${useCart ? '' : esc(t('orderWhatsApp'))}</a>`;
  const c = `<button class="btn btn-rose${s}" data-add="${p.id}">${I.bag}${esc(t('addToCart'))}</button>`;
  return `<div class="buy">${mode === 'cart' ? c : mode === 'whatsapp' ? w : c + w}</div>`;
};

/* ---------- sections ---------- */
const enabled = (C.sections || []).filter((s) => s.enabled !== false);
const R = {
  hero(s) {
    const show = s.showcase || 'carousel';
    const media = (s.media || []).map((m) => m.type === 'video'
      ? `<video class="hslide" src="${esc(m.url)}" ${m.poster ? `poster="${esc(m.poster)}"` : ''} muted playsinline loop preload="metadata"></video>`
      : `<img class="hslide" src="${esc(m.url)}" alt="">`).join('');
    const items = show === 'carousel' ? PR : show === 'single' ? PR : [];
    const b = (x, cls) => (x && x.label ? `<a class="btn ${cls}" href="${esc(href(x.href))}"${ext(href(x.href))}>${esc(x.label)}</a>` : '');
    return `<header class="hero l-${esc(s.layout || 'left')} s-${esc(show)}" id="hero" style="--ov:${Number(s.overlay ?? 0.85)}">
      <div class="hmedia">${media}</div><div class="hshade"></div>${AN.sparkles !== false ? '<canvas id="spark"></canvas>' : ''}
      <div class="hero-copy"><span class="tag script">${esc(s.tag)}</span><h1 id="htitle">${md(s.title)}</h1><p class="rv h-rv">${esc(s.text)}</p>
        <div class="ctas rv h-rv">${b(s.button1, 'btn-rose')}${b(s.button2, 'btn-ghost')}</div></div>
      ${items.length ? `<div class="hcar-wrap rv h-rv"><div class="hcar" id="hcar">${items.map((p, i) => `<div class="hitem" data-i="${i}" role="button" tabindex="0" aria-label="Show ${esc(p.name)}"><div class="fl"><img src="${esc(p.image)}" alt="${esc(p.name)}"></div></div>`).join('')}</div>
        <div class="hcap" aria-live="polite"><span class="nm" id="hNm"></span><span class="pr" id="hPr"></span><span id="hBuy"></span></div>
        <div class="hdots" id="hdots">${items.map((p, i) => `<button aria-label="${esc(p.name)}" data-i="${i}"></button>`).join('')}</div></div>` : ''}
      <div class="scroll-hint">${esc(t('scrollHint'))}<i></i></div></header>`;
  },
  marquee(s) {
    const it = (s.items || []).map((t) => `<span>${esc(t)}</span>`).join('');
    return it ? `<div class="marquee" aria-hidden="true"><div class="row">${it}${it}${it}${it}</div></div>` : '';
  },
  story(s) {
    const imgs = s.images || [];
    const t = md(s.text).replace(/\{([123])\}/g, (_, n) => (imgs[n - 1] ? `<span class="pill p${n}"><img src="${esc(imgs[n - 1])}" alt=""></span>` : ''));
    return `<section class="story" id="${esc(s.id)}"><div class="story-in"><h2 class="storyT">${t}</h2>
      <div class="big"><div class="bc">${TH.logo ? `<img src="${esc(TH.logo)}" alt="">` : ''}<p>${esc(s.cardText)}</p></div></div></div></section>`;
  },
  products(s) {
    if (!PR.length) return '';
    const head = `<span class="script">${esc(s.kicker)}</span><h2>${md(s.title)}</h2>`;
    if (s.layout === 'grid') {
      return `<section class="pgrid-wrap" id="${esc(s.id)}"><div class="sec-head rv">${head}<p>${esc(s.text)}</p></div>
        <div class="pgrid">${PR.map((p) => `<article class="gcard rv" style="--pbg:${esc(p.colors?.bg)}"><div class="im"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>
          <div class="kicker">${esc(p.kicker)}</div><h3>${esc(p.name)}</h3><p>${esc(p.lead)}</p>
          <div class="price"><b>${rs(p.price)}</b>${p.old_price ? `<s>${rs(p.old_price)}</s>` : ''}</div>${buyBtns(p, true)}</article>`).join('')}</div>
        ${s.sampleNote ? `<p class="sample" style="position:static;text-align:center;margin-top:24px">${esc(s.sampleNote)}</p>` : ''}</section>`;
    }
    const icons = ['heart', 'leaf', 'clock', 'star', 'shield'];
    return `<section class="prod" id="${esc(s.id)}" aria-label="Products"><div class="prod-pin">
      <div class="counter" aria-hidden="true"><b class="cnt">01</b> / ${String(PR.length).padStart(2, '0')}</div>
      <div class="track">
        <div class="panel pintro"><div>${head}<p>${esc(s.text)}</p><span class="go">${esc(t('scrollGo'))} <i></i></span></div>
          <div class="fan${s.fanEqual !== false ? ' eq' : ''}" data-spread="${Math.max(0.4, Math.min(1.6, Number(s.fanSpread) || 1))}" style="--fs:${Math.max(0.5, Math.min(1.5, Number(s.fanSize) || 1))}">${PR.slice(0, 4).map((p, i, a) => `<img src="${esc(p.image)}" alt="" style="left:${50 + (i - (a.length - 1) / 2) * 22 * Math.max(0.4, Math.min(1.6, Number(s.fanSpread) || 1))}%;transform:rotate(${(i - (a.length - 1) / 2) * 8}deg);bottom:${i === 0 || i === a.length - 1 ? 4 : 12}%">`).join('')}</div></div>
        ${PR.map((p, i) => `<article class="panel pcard" style="--c1:${esc(p.colors?.c1)};--c2:${esc(p.colors?.c2)};--pbg:${esc(p.colors?.bg)}" data-i="${i}">
          <div class="wm">${esc((p.name || '').split(' ')[0].toUpperCase())}</div>
          <div class="txt"><div class="kicker">${esc(p.kicker)}</div><h3>${esc(p.name)}</h3><p class="lead">${esc(p.lead)}</p>
            <div class="chips">${(p.chips || []).map((c) => `<span>${esc(c)}</span>`).join('')}</div>
            <div class="price"><b>${rs(p.price)}</b>${p.old_price ? `<s>${rs(p.old_price)}</s>` : ''}</div>${buyBtns(p)}</div>
          <div class="stage" data-hover><div class="arch"></div><div class="pedestal"></div><img class="fallback" src="${esc(p.image)}" alt="${esc(p.name)}">${s.use3d !== false && p.label ? `<div class="drag">${esc(t('dragTurn'))}</div>` : ''}</div>
          <div class="side">${(p.features || []).map((f, k) => `<div class="feat">${line(icons[k % icons.length])}<span>${esc(f)}</span></div>`).join('')}</div></article>`).join('')}
      </div>
      <div class="thumbs">${PR.map((p, i) => `<button aria-label="${esc(p.name)}" data-i="${i}"><img src="${esc(p.image)}" alt=""></button>`).join('')}</div>
      ${s.sampleNote ? `<div class="sample">${esc(s.sampleNote)}</div>` : ''}</div></section>`;
  },
  ingredients(s) {
    const items = s.items || [];
    if (!items.length) return '';
    return `<section class="ingr ${s.layout === 'grid' ? 'grid' : ''}" id="${esc(s.id)}"><div class="ingr-pin"><div class="ingr-head"><span class="script">${esc(s.kicker)}</span><h2>${md(s.title)}</h2></div>
      <div class="irow">${items.map((g) => `<div class="ing">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : ''}<h3>${esc(g.name)}</h3><p>${esc(g.text)}</p></div>`).join('')}</div></div></section>`;
  },
  why(s) {
    return `<section class="why" id="${esc(s.id)}"><h2 class="rv">${md(s.title)}</h2><div class="wgrid" style="--cols:${Number(s.columns) || 4}">
      ${(s.items || []).map((w) => `<div class="wcard rv" style="--wb:${esc(w.color || '#ffe1ec')}">${line(w.icon)}<h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div>`).join('')}</div></section>`;
  },
  order(s) {
    return `<section class="order" id="${esc(s.id)}"><h2 class="rv">${md(s.title)}</h2>${s.subtitle ? `<p class="si rv">${esc(s.subtitle)}</p>` : ''}
      ${s.showProducts !== false ? `<div class="ogrid">${PR.map((p) => `<div class="ocard rv"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"><h3>${esc(p.name)}</h3><div class="p">${rs(p.price)}</div>${buyBtns(p, true)}</div>`).join('')}</div>` : ''}
      <p class="call">${esc(t('callLine'))} <a href="tel:${esc(CON.phone)}">${esc(CON.phone)}</a>${ORD.codNote ? ' · ' + esc(ORD.codNote) : ''}</p></section>`;
  },
};
$('#top').innerHTML = enabled.map((s) => (R[s.type] ? R[s.type](s) : '')).join('');
trimFanImages();

/* nav */
const links = enabled.filter((s) => s.navLabel && document.getElementById(s.id)).map((s) => `<li><a href="#${esc(s.id)}">${esc(s.navLabel)}</a></li>`).join('');
$('#nav').innerHTML = `<a class="logo" href="#top" aria-label="Home">${TH.logo ? `<img src="${esc(TH.logo)}" alt="NOVI">` : '<b>NOVI</b>'}</a><ul id="menu">${links}</ul>
  <div class="acts">${CON.whatsapp ? `<a class="btn btn-rose btn-sm" href="${wa(t('waGeneral'))}" target="_blank" rel="noopener">${I.wa}<span class="btn-txt">${esc(t('whatsappBtn'))}</span></a>` : ''}
  ${useCart ? `<button class="cartbtn" id="cartBtn" aria-label="Open cart">${I.bag}<b id="cartCount">0</b></button>` : ''}
  <button class="burger" id="burger" aria-label="Open menu" aria-expanded="false"><span></span></button></div>`;
const F2 = C.footer || {};
$('#footer').innerHTML = `<div class="fgrid"><div>${TH.logo ? `<img class="flogo" src="${esc(TH.logo)}" alt="NOVI">` : ''}<p style="margin-top:14px;max-width:34ch">${esc(CON.brandLine)}</p></div>
  <div><h4>${esc(t('visit'))}</h4><p>${esc(CON.address)}</p></div>
  <div><h4>${esc(t('contact'))}</h4>${CON.phone ? `<a href="tel:${esc(CON.phone)}">${esc(CON.phone)}</a>` : ''}${CON.email ? `<a href="mailto:${esc(CON.email)}">${esc(CON.email)}</a>` : ''}${CON.whatsapp ? `<a href="${wa(t('waGeneral'))}" target="_blank" rel="noopener">${esc(t('whatsappUs'))}</a>` : ''}</div></div>
  ${F2.giantText ? `<div class="giant" id="giant">${esc(F2.giantText)}</div>` : ''}<p class="disc">${esc(F2.disclaimer)} ${esc(F2.copyright)}</p>`;
$('#obar').innerHTML = `<span>${esc(ORD.codNote || '')}</span>${useCart ? `<button class="btn btn-rose btn-sm" data-open-cart>${I.bag}${esc(t('viewCart'))}</button>` : `<a class="btn btn-rose btn-sm" href="${wa(t('waGeneral'))}" target="_blank" rel="noopener">${I.wa}${esc(t('orderNow'))}</a>`}`;
if (TH.logo) $('#loaderLogo').src = TH.logo;

const nav = $('#nav'), burger = $('#burger');
burger.addEventListener('click', () => { const o = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', o); });
$$('#menu a').forEach((a) => a.addEventListener('click', () => nav.classList.remove('open')));

/* ---------- toast ---------- */
let tt;
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); };

/* ---------- cart ---------- */
const store = { get() { try { return JSON.parse(localStorage.getItem('novi_cart') || '[]'); } catch (e) { return []; } }, set(v) { try { localStorage.setItem('novi_cart', JSON.stringify(v)); } catch (e) {} } };
let cart = store.get().filter((l) => byId.has(l.id));
let step = 'cart', lastOrder = null, form = {};
const drawer = $('#drawer'), scrim = $('#scrim');
const subtotal = () => cart.reduce((s, l) => s + byId.get(l.id).price * l.qty, 0);
const fee = (sub) => (Number(ORD.freeOver) > 0 && sub >= Number(ORD.freeOver) ? 0 : Number(ORD.deliveryFee || 0));
function saveCart() { store.set(cart); const n = cart.reduce((s, l) => s + l.qty, 0); const c = $('#cartCount'); if (c) { c.textContent = n; c.classList.toggle('on', n > 0); } }
function add(id) { const l = cart.find((x) => x.id === id); if (l) l.qty = Math.min(20, l.qty + 1); else cart.push({ id, qty: 1 }); saveCart(); toast(byId.get(id).name + ' ' + t('added')); const b = $('#cartBtn'); if (b && window.gsap) gsap.fromTo(b, { scale: 1.25 }, { scale: 1, duration: .5, ease: 'back.out(3)' }); }
function openCart(s = 'cart') { step = cart.length ? s : 'cart'; if (s === 'done') step = 'done'; drawCart(); drawer.classList.add('on'); scrim.classList.add('on'); drawer.setAttribute('aria-hidden', 'false'); window.__lenis?.stop(); setTimeout(() => drawer.querySelector('button,input')?.focus(), 350); }
function closeCart() { drawer.classList.remove('on'); scrim.classList.remove('on'); drawer.setAttribute('aria-hidden', 'true'); window.__lenis?.start(); if (step === 'done') step = 'cart'; }
const field = (k, label, html) => `<label class="${form.errs?.[k] ? 'bad' : ''}">${label}${html}<span class="err">${esc(form.errs?.[k] || '')}</span></label>`;
const inp = (k, type = 'text', extra = '') => `<input name="${k}" type="${type}" value="${esc(form[k] || '')}" ${extra}>`;
function drawCart() {
  const sub = subtotal(), f = fee(sub);
  const sums = `<div class="sum"><span>${esc(t('subtotal'))}</span><span>${rs(sub)}</span></div><div class="sum"><span>${esc(t('delivery'))}</span><span>${f ? rs(f) : esc(t('free'))}</span></div><div class="sum t"><span>${esc(t('total'))}</span><span>${rs(sub + f)}</span></div>`;
  let body = '', foot = '', title = t('cartTitle');
  if (step === 'done' && lastOrder) {
    title = t('orderPlaced');
    const summary = t('waPlaced').replaceAll('{order}', lastOrder.order_no) + '\n' + lastOrder.items.map((i) => `${i.name} x${i.qty}`).join('\n') + `\nTotal: ${rs(lastOrder.total)}`;
    body = `<div class="done"><div class="ok">${I.ok}</div><h3>${esc(t('thanks'))}</h3><div class="no">${esc(lastOrder.order_no)}</div><p>${esc(ORD.thankYou || '')}</p><p><b>Total: ${rs(lastOrder.total)}</b> · ${esc(ORD.codNote || 'Cash on delivery')}</p></div>`;
    foot = `${CON.whatsapp ? `<a class="btn btn-rose" href="${wa(summary)}" target="_blank" rel="noopener">${I.wa}${esc(t('confirmWhatsApp'))}</a>` : ''}<button class="btn btn-ghost" data-close>${esc(t('continueShopping'))}</button>`;
  } else if (!cart.length) {
    body = `<div class="empty"><p>${esc(t('cartEmpty'))}</p></div>`; foot = `<button class="btn btn-rose" data-close>${esc(t('browse'))}</button>`;
  } else if (step === 'checkout') {
    title = t('detailsTitle');
    body = `<form class="form" id="coForm" novalidate>
      ${field('name', t('fName'), inp('name', 'text', 'autocomplete="name" required'))}
      <div class="row2">${field('phone', t('fPhone'), inp('phone', 'tel', `autocomplete="tel" inputmode="tel" placeholder="${esc(t('fPhonePh'))}" required`))}${field('whatsapp', t('fWhatsapp'), inp('whatsapp', 'tel', `inputmode="tel" placeholder="${esc(t('fWhatsappPh'))}"`))}</div>
      ${field('address', t('fAddress'), `<textarea name="address" autocomplete="street-address" required>${esc(form.address || '')}</textarea>`)}
      <div class="row2">${field('city', t('fCity'), inp('city', 'text', 'autocomplete="address-level2" required'))}${field('district', t('fDistrict'), `<select name="district" required><option value="">${esc(t('fChoose'))}</option>${S.districts.map((d) => `<option ${form.district === d ? 'selected' : ''}>${d}</option>`).join('')}</select>`)}</div>
      ${field('note', t('fNote'), `<textarea name="note" placeholder="${esc(t('fNotePh'))}">${esc(form.note || '')}</textarea>`)}
      <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      ${form.errs?.items ? `<p class="err">${esc(form.errs.items)}</p>` : ''}${form.error ? `<p class="err" style="font-size:14px">${esc(form.error)}</p>` : ''}
      ${sums}<p style="margin:0;font-size:13px;color:var(--ink2)">${esc(t('payment'))}: ${esc(ORD.codNote || 'Cash on delivery')}</p></form>`;
    foot = `<button class="btn btn-rose" id="placeBtn" form="coForm" type="submit">${esc(t('placeOrder'))} · ${rs(sub + f)}</button><button class="btn btn-ghost" data-step="cart">${esc(t('backToCart'))}</button>`;
  } else {
    body = cart.map((l) => { const p = byId.get(l.id); return `<div class="line" style="--pbg:${esc(p.colors?.bg)}"><img src="${esc(p.image)}" alt=""><div><div class="n">${esc(p.name)}</div><div class="u">${rs(p.price)}</div>
      <div class="qty"><button data-q="-1" data-id="${p.id}" aria-label="Less">−</button><span>${l.qty}</span><button data-q="1" data-id="${p.id}" aria-label="More">+</button></div></div>
      <div style="text-align:right"><b>${rs(p.price * l.qty)}</b><br><button class="rm" data-rm="${p.id}">${esc(t('remove'))}</button></div></div>`; }).join('') + `<div style="margin-top:14px;display:grid;gap:6px">${sums}</div>`;
    foot = `<button class="btn btn-rose" data-step="checkout">${esc(t('checkout'))}</button>`;
  }
  drawer.innerHTML = `<div class="dh"><h3>${title}</h3><button class="x" data-close aria-label="Close">×</button></div><div class="db">${body}</div><div class="df">${foot}</div>`;
  const f2 = $('#coForm');
  if (f2) {
    f2.addEventListener('input', (e) => { form[e.target.name] = e.target.value; });
    f2.addEventListener('submit', placeOrder);
  }
}
async function placeOrder(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  for (const [k, v] of fd) form[k] = v;
  const btn = $('#placeBtn'); btn.disabled = true; btn.textContent = t('placing');
  try {
    const r = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, items: cart.map((l) => ({ product_id: l.id, qty: l.qty })) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { form.errs = j.fields || {}; form.error = j.fields ? '' : (j.error || t('orderError')); drawCart(); return; }
    lastOrder = j; cart = []; saveCart(); form = { name: form.name, phone: form.phone, whatsapp: form.whatsapp, address: form.address, city: form.city, district: form.district }; step = 'done'; drawCart();
  } catch (err) { form.error = t('offline'); drawCart(); }
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-add],[data-open-cart],[data-close],[data-step],[data-q],[data-rm],#cartBtn');
  if (!t) { if (e.target === scrim) return; return; }
  if (t.dataset.add) { add(Number(t.dataset.add)); return; }
  if (t.id === 'cartBtn' || t.hasAttribute('data-open-cart')) { openCart(); return; }
  if (t.hasAttribute('data-close')) { closeCart(); if (t.closest('.df') && !cart.length) document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' }); return; }
  if (t.dataset.step) { form.errs = {}; form.error = ''; step = t.dataset.step; drawCart(); return; }
  if (t.dataset.q) { const l = cart.find((x) => x.id === Number(t.dataset.id)); l.qty = Math.max(1, Math.min(20, l.qty + Number(t.dataset.q))); saveCart(); drawCart(); return; }
  if (t.dataset.rm) { cart = cart.filter((x) => x.id !== Number(t.dataset.rm)); saveCart(); drawCart(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('on')) closeCart(); });
saveCart();

/* ---------- 3D bottles ---------- */
const prodSec = $('.prod');
const prodCfg = enabled.find((s) => s.type === 'products') || {};
const bottles = [];
if (prodSec && prodCfg.use3d !== false && window.NoviBottle3D && NoviBottle3D.supported()) {
  $$('.pcard', prodSec).forEach((c, i) => {
    const p = PR[i];
    if (!p.label) return;
    const stage = $('.stage', c);
    const bo = p.bottle || {};
    const b = NoviBottle3D.create(stage, { label: p.label, body: bo.body, cap: bo.cap, capMetal: bo.capMetal, front: bo.front, labelScale: bo.labelScale, labelOffset: bo.labelOffset, bright: bo.bright, light: bo.light, warm: bo.warm, shine: bo.shine, labelBright: bo.labelBright, shape: bo.shape, useShape: bo.useShape, onReady: () => stage.classList.add('gl') });
    if (b) {
      b.i = i; bottles[i] = b;
      // no saved shape yet: copy the shape and cap from the product photo so the 3D bottle looks like it
      if (!(bo.shape && bo.shape.pts) && bo.useShape !== false && (bo.photo || p.image) && NoviBottle3D.analyzePhoto)
        NoviBottle3D.analyzePhoto(bo.photo || p.image).then((r) => b.update({ shape: r.shape })).catch(() => {});
    }
  });
}
const renderBottles = (t) => bottles.forEach((b) => { if (!b) return; const r = b.stage.getBoundingClientRect(); if (r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) b.render(t); });
if (!window.gsap) { const loop = (t) => { renderBottles(t / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

/* ---------- hero carousel + media (works with or without GSAP) ---------- */
const hero = $('#hero');
const heroCfg = enabled.find((s) => s.type === 'hero') || {};
const SECS = Math.max(2, Number(heroCfg.slideSeconds) || 4);
const items = $$('.hitem'), dots = $$('#hdots button'), slides = $$('.hslide');
let active = 0, mi = -1, timer = null, mstep = 0;
const single = heroCfg.showcase === 'single';
const POS = [{ x: 0, z: 0, s: 1, o: 1, ry: 0, zi: 4 }, { x: 62, z: -260, s: 0.62, o: 0.9, ry: -25, zi: 3 }, { x: 0, z: -480, s: 0.5, o: 0.55, ry: 0, zi: 1 }, { x: -62, z: -260, s: 0.62, o: 0.9, ry: 25, zi: 3 }];
function posFor(rel, n) {
  if (single) return rel === 0 ? POS[0] : { x: 0, z: -200, s: 0.7, o: 0, ry: 0, zi: 1 };
  if (n <= 4) return POS[rel === 0 ? 0 : rel === n - 1 ? 3 : rel === 1 ? 1 : 2];
  if (rel === 0) return POS[0]; if (rel === 1) return POS[1]; if (rel === n - 1) return POS[3];
  return { ...POS[2], o: rel === 2 ? 0.55 : 0 };
}
const setTr = (el, v, instant) => {
  if (window.gsap) gsap.to(el, { yPercent: -50, xPercent: -50 + v.x * 1.6, z: v.z, scale: v.s, opacity: v.o, rotateY: v.ry, duration: instant ? 0 : 1.1, ease: 'power3.inOut' });
  else { el.style.transform = `translate(${-50 + v.x * 1.6}%,-50%) translateZ(${v.z}px) rotateY(${v.ry}deg) scale(${v.s})`; el.style.opacity = v.o; el.style.transition = 'all 1s'; }
};
function showMedia(k) {
  if (!slides.length || k === mi) return;
  const old = slides[mi]; mi = k; const s = slides[k];
  if (old) { old.style.transition = 'opacity 1.2s'; old.style.opacity = 0; if (old.tagName === 'VIDEO') setTimeout(() => old.pause(), 1200); }
  if (s.tagName === 'VIDEO') { s.currentTime = 0; s.play().catch(() => {}); }
  if (window.gsap) { gsap.fromTo(s, { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 1.4, ease: 'power2.out' }); gsap.to(s, { scale: 1.06, duration: SECS + 2, ease: 'none', delay: 1.4 }); }
  else { s.style.transition = 'opacity 1.2s'; s.style.opacity = 1; }
}
function setActive(k, instant) {
  if (!items.length) return;
  const n = items.length; active = (k + n) % n; const p = PR[active];
  items.forEach((el, i) => { const v = posFor((i - active + n) % n, n); el.style.zIndex = v.zi; setTr(el, v, instant); });
  dots.forEach((d, i) => d.classList.toggle('on', i === active));
  hero.style.setProperty('--tint', p.colors?.tint || '#ffb3cf');
  const nm = $('#hNm'), pr = $('#hPr'), hb = $('#hBuy');
  nm.textContent = p.name; pr.textContent = rs(p.price);
  hb.innerHTML = useCart ? `<button class="btn btn-rose btn-sm" data-add="${p.id}">${I.bag}${esc(t('addToCart'))}</button>` : `<a class="btn btn-rose btn-sm" href="${waProd(p)}" target="_blank" rel="noopener">${I.wa}${esc(t('orderShort'))}</a>`;
  if (window.gsap && !instant) gsap.fromTo([nm, pr, hb], { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.05 });
  if (slides.length === n) showMedia(active);
}
function tick() { if (items.length) setActive(active + 1); if (slides.length && slides.length !== items.length) { mstep = (mstep + 1) % slides.length; showMedia(mstep); } }
const restart = () => { clearInterval(timer); if (items.length > 1 || slides.length > 1) timer = setInterval(tick, SECS * 1000); };
items.forEach((el, i) => { el.addEventListener('click', () => { setActive(i); restart(); }); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(i); restart(); } }); });
dots.forEach((d, i) => d.addEventListener('click', () => { setActive(i); restart(); }));
const hcar = $('#hcar');
if (hcar) { hcar.addEventListener('pointerenter', () => clearInterval(timer)); hcar.addEventListener('pointerleave', restart); }
if (items.length) setActive(0, true);
if (slides.length && slides.length !== items.length) showMedia(0); else if (!items.length && slides.length) showMedia(0);

/* ---------- products intro: cut the empty space around each mockup so all bottles show the same size ---------- */
// place the mockups so the whole row always fits inside its box (first bottle's left edge to last bottle's right edge),
// whatever the screen size; Spacing 100% = fill the box, lower = closer together
function layoutFan() {
  document.querySelectorAll('.fan').forEach((f) => {
    const imgs = [...f.querySelectorAll('img')], W = f.clientWidth, sp = Number(f.dataset.spread) || 1;
    if (!imgs.length || !W) return;
    const ws = imgs.map((im) => im.getBoundingClientRect().width || 0);
    if (imgs.length === 1) { imgs[0].style.left = W / 2 - imgs[0].offsetWidth / 2 + 'px'; return; }
    const a = ws[0] / 2, z = W - ws[ws.length - 1] / 2, mid = (a + z) / 2;
    imgs.forEach((im, i) => { const c = a + ((z - a) * i) / (imgs.length - 1); const x = Math.max(ws[i] / 2, Math.min(W - ws[i] / 2, mid + (c - mid) * Math.min(1, sp))); im.style.left = x - im.offsetWidth / 2 + 'px'; }); // centre at x, never past the box edges
  });
}
addEventListener('resize', () => layoutFan());
function trimFanImages() {
  document.querySelectorAll('.fan.eq img').forEach((im) => {
    const go = () => {
      try {
        const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H) return;
        const k = Math.min(1, 400 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, bg = [d[0], d[1], d[2], d[3]];
        const isBg = (i) => d[i + 3] < 20 || (bg[3] > 200 && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 12);
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (!isBg((yy * w + xx) * 4)) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
        if (x1 < 0) return;
        const sx = x0 / k, sy = y0 / k, sw = (x1 - x0 + 1) / k, sh = (y1 - y0 + 1) / k;
        if (sw > W * 0.97 && sh > H * 0.97) return; // nothing to cut
        const o = document.createElement('canvas'); o.width = Math.round(sw); o.height = Math.round(sh);
        o.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, o.width, o.height);
        o.toBlob((b) => { if (b) { im.addEventListener('load', layoutFan, { once: true }); im.src = URL.createObjectURL(b); } }, 'image/png');
      } catch (e) { /* photo from another site: keep it as it is */ }
    };
    if (im.complete && im.naturalWidth) go(); else im.addEventListener('load', go, { once: true });
  });
  document.querySelectorAll('.fan img').forEach((im) => (im.complete ? 0 : im.addEventListener('load', layoutFan, { once: true })));
  layoutFan();
}
/* ---------- animations ---------- */
let heroScroll = () => {};
const L = $('#loader');
if (!animOn) {
  L.remove(); restart();
  $$('.hslide').forEach((s, i) => { if (i === 0) s.style.opacity = 1; });
} else {
  gsap.registerPlugin(ScrollTrigger);
  let lenis = null;
  if (window.Lenis && AN.smoothScroll !== false) {
    lenis = new Lenis({ lerp: Math.max(0.05, Math.min(0.5, Number(AN.smoothness) || 0.14)), wheelMultiplier: 1.05 });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const h = a.getAttribute('href'); if (h.length < 2) return;
    const t = document.getElementById(h.slice(1)); if (!t) return;
    e.preventDefault(); lenis ? lenis.scrollTo(t, { offset: -10 }) : t.scrollIntoView({ behavior: 'smooth' });
  });
  gsap.ticker.add((t) => renderBottles(t));

  /* split hero title */
  const ht = $('#htitle');
  const splitNode = (n) => [...n.childNodes].forEach((c) => {
    if (c.nodeType === 3) {
      const f = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach((w) => { if (!w) return; if (/^\s+$/.test(w)) { f.append(w); return; } const s = document.createElement('span'); s.className = 'w'; [...w].forEach((ch) => { const x = document.createElement('span'); x.className = 'ch'; x.textContent = ch; s.append(x); }); f.append(s); });
      c.replaceWith(f);
    } else splitNode(c);
  });
  if (ht) splitNode(ht);

  /* hero floating + tilt */
  items.forEach((el, i) => gsap.to($('img', el), { y: -14, rotate: i % 2 ? 2 : -2, duration: 2.4 + i * 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
  if (hcar) {
    const tx = gsap.quickTo(hcar, 'rotationY', { duration: 0.9, ease: 'power3' }), ty = gsap.quickTo(hcar, 'rotationX', { duration: 0.9, ease: 'power3' });
    addEventListener('pointermove', (e) => { tx((e.clientX / innerWidth - 0.5) * 14); ty(-(e.clientY / innerHeight - 0.5) * 8); }, { passive: true });
  }

  /* loader + intro */
  const showRv = () => gsap.to('.h-rv', { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.12 });
  const intro = gsap.timeline({ paused: true });
  if (AN.loader !== false && L) {
    intro.to($('.in', L), { autoAlpha: 0, y: -30, duration: 0.5 }).to($('.t', L), { yPercent: -100, duration: 1, ease: 'power4.inOut' }, '<.2').to($('.b', L), { yPercent: 100, duration: 1, ease: 'power4.inOut' }, '<');
  } else L?.remove();
  if ($$('.ch').length) intro.from('.ch', { yPercent: 110, rotate: 8, duration: 0.9, ease: 'power4.out', stagger: 0.018 }, intro.duration() ? '-=.55' : 0);
  if ($('.hero .tag')) intro.from('.hero .tag', { autoAlpha: 0, y: 20, duration: 0.8 }, '<');
  intro.add(showRv, '-=.6');
  if ($$('.hitem .fl').length) intro.from('.hitem .fl', { y: 160, autoAlpha: 0, duration: 1.1, ease: 'back.out(1.5)', stagger: 0.08 }, '-=.6');
  intro.from('.nav', { y: -80, autoAlpha: 0, duration: 0.8, ease: 'power3.out' }, '<');
  intro.add(() => { L?.remove(); document.body.style.overflow = ''; lenis?.start(); gsap.delayedCall(1.1, () => { heroScroll(); ScrollTrigger.refresh(); }); ScrollTrigger.refresh(); restart(); });
  if (L && document.body.contains(L) && AN.loader !== false) {
    document.body.style.overflow = 'hidden'; lenis?.stop();
    const pct = $('#pct'), ld = { v: 0 };
    gsap.to($('img', L), { clipPath: 'inset(0 0% 0 0)', duration: 1.6, ease: 'power2.inOut' });
    gsap.to(ld, { v: 100, duration: 1.7, ease: 'power1.inOut', onUpdate: () => { pct.textContent = Math.round(ld.v) + '%'; }, onComplete: () => { const go = () => intro.play(); document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true }); } });
  } else intro.play();

  /* hero fades out while scrolling down. Made only after the intro has shown the hero products:
     made earlier, it took "hidden" as its starting point, so the products stayed invisible at the top
     and only showed faintly while scrolling. */
  let heroScrollMade = false;
  heroScroll = () => {
    if (!hero || heroScrollMade) return; heroScrollMade = true;
    gsap.set('.h-rv', { autoAlpha: 1, y: 0 });
    gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } })
      .fromTo('.hero-copy', { y: 0, autoAlpha: 1 }, { y: -120, autoAlpha: 0, ease: 'none' }, 0)
      .fromTo('.hcar-wrap', { y: 0, scale: 1, autoAlpha: 1 }, { y: -60, scale: 0.92, autoAlpha: 0.2, ease: 'none' }, 0)
      .fromTo('.hmedia', { yPercent: 0 }, { yPercent: 18, ease: 'none' }, 0);
  };

  /* sparkles */
  const cv = $('#spark');
  if (cv) {
    const cx = cv.getContext('2d'); let sp = [], run = true;
    const rsz = () => { cv.width = cv.offsetWidth * devicePixelRatio; cv.height = cv.offsetHeight * devicePixelRatio; sp = Array.from({ length: Math.min(60, cv.offsetWidth / 16) }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: (Math.random() * 2 + 0.6) * devicePixelRatio, s: Math.random() * 0.4 + 0.15, t: Math.random() * 6 })); };
    rsz(); addEventListener('resize', rsz);
    ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onToggle: (s) => { run = s.isActive; } });
    gsap.ticker.add(() => { if (!run) return; cx.clearRect(0, 0, cv.width, cv.height); sp.forEach((p) => { p.y -= p.s * devicePixelRatio; p.t += 0.04; if (p.y < 0) p.y = cv.height; const a = (Math.sin(p.t) + 1) / 2; cx.fillStyle = `rgba(${p.t % 2 > 1 ? '230,180,70' : '255,120,170'},${0.25 + a * 0.6})`; cx.beginPath(); cx.arc(p.x, p.y, p.r * (0.6 + a * 0.6), 0, 7); cx.fill(); }); });
  }

  /* progress + order bar */
  gsap.to('#prog', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
  const ob = $('#obar'); let inProd = false, obOn = false;
  const obSet = () => ob.classList.toggle('show', obOn && !inProd);
  const lastSec = $('#top > :last-child');
  ScrollTrigger.create({ trigger: hero || '#top', start: 'bottom 60%', endTrigger: lastSec || 'footer', end: 'top 80%', onToggle: (s) => { obOn = s.isActive; obSet(); } });
  if (prodSec) ScrollTrigger.create({ trigger: prodSec, start: 'top bottom', end: 'bottom top', onToggle: (s) => { inProd = s.isActive; obSet(); } });

  /* story */
  $$('.story').forEach((st) => {
    const big = $('.big', st);
    gsap.timeline({ scrollTrigger: { trigger: st, start: 'top top', end: 'bottom bottom', scrub: 1 } })
      .from($('.storyT', st), { autoAlpha: 0.15, y: 60, duration: 0.6 })
      .to($$('.pill', st), { width: '1.6em', duration: 1, stagger: 0.25, ease: 'power2.out' }, 0.2)
      .to($('.storyT', st), { scale: 0.9, autoAlpha: 0, duration: 0.8 }, 2)
      .set(big, { autoAlpha: 1 }, 2.1)
      .fromTo(big, { width: 200, height: 130, borderRadius: 28 }, { width: () => innerWidth * 0.94, height: () => innerHeight * 0.84, borderRadius: 40, duration: 1.4, ease: 'power2.inOut' }, 2.1)
      .fromTo($('.bc', big), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 3.1);
  });

  const mm = gsap.matchMedia();
  /* products (horizontal) */
  if (prodSec) {
    const pin = $('.prod-pin', prodSec), track = $('.track', prodSec), cnt = $('.cnt', prodSec), thumbs = $$('.thumbs button', prodSec);
    const COLS = [{ bg: getComputedStyle(prodSec).getPropertyValue('--bg').trim() || '#ffe8f1', acc: col.rose || '#ff5c93' }, ...PR.map((p) => ({ bg: p.colors?.bg || '#ffe8f1', acc: p.colors?.acc || '#ff5c93' }))];
    const lerp = (a, b, t) => { try { return gsap.utils.interpolate(a, b, t); } catch (e) { return t < 0.5 ? a : b; } };
    const setCol = (f) => { const i = Math.min(COLS.length - 2, Math.max(0, Math.floor(f))), t = f - i, a = COLS[i], b = COLS[i + 1]; prodSec.style.setProperty('--bg', lerp(a.bg, b.bg, t)); prodSec.style.setProperty('--acc', lerp(a.acc, b.acc, t)); const k = Math.round(f) - 1; pin.classList.toggle('show-ui', k >= 0); if (k >= 0) { cnt.textContent = String(k + 1).padStart(2, '0'); thumbs.forEach((x, j) => x.classList.toggle('on', j === k)); } };
    const spinFor = (b, p) => { b.spin = (p - 0.5) * Math.PI * 2.2; };
    mm.add('(min-width:861px)', () => {
      const dist = () => track.scrollWidth - innerWidth;
      const tw = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: prodSec, start: 'top top', end: () => '+=' + dist() * 1.2, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1, onUpdate: (s) => setCol(s.progress * PR.length),
        // snap: when scrolling stops between two panels, glide to the nearest whole panel
        snap: AN.snap !== false ? { snapTo: (v) => { const d = dist() || 1, stops = $$('.track > .panel', prodSec).map((el) => Math.min(1, el.offsetLeft / d)); return stops.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), 0); }, duration: { min: 0.25, max: 0.8 }, delay: 0.12, ease: 'power2.inOut', inertia: false } : false } });
      $$('.pcard', prodSec).forEach((c, i) => {
        const b = bottles[i];
        ScrollTrigger.create({ trigger: c, containerAnimation: tw, start: 'left right', end: 'right left', onUpdate: (s) => { if (b) spinFor(b, s.progress); } });
        gsap.fromTo($('.stage', c), { scale: 0.75, rotate: -6 }, { scale: 1, rotate: 0, ease: 'none', scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left right', end: 'left 20%', scrub: true } });
        gsap.fromTo($('.wm', c), { xPercent: -30 }, { xPercent: -70, ease: 'none', scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left right', end: 'right left', scrub: true } });
        gsap.from($$('.txt>*', c), { y: 50, autoAlpha: 0, stagger: 0.06, ease: 'power3.out', scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left 65%', end: 'left 15%', scrub: true } });
        gsap.from($$('.feat', c), { x: 80, autoAlpha: 0, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left 50%', end: 'left 5%', scrub: true } });
        gsap.from($('.arch', c), { scaleY: 0.2, autoAlpha: 0, ease: 'power2.out', scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left 95%', end: 'left 35%', scrub: true } });
      });
      gsap.from($$('.fan img', prodSec), { y: 120, autoAlpha: 0, stagger: 0.1, duration: 1, ease: 'back.out(1.4)', scrollTrigger: { trigger: prodSec, start: 'top 70%' } });
      thumbs.forEach((t, i) => t.addEventListener('click', () => { const st = tw.scrollTrigger, y = st.start + (st.end - st.start) * ((i + 1) / PR.length); lenis ? lenis.scrollTo(y) : scrollTo(0, y); }));
      setCol(0);
    });
    mm.add('(max-width:860px)', () => {
      $$('.pcard', prodSec).forEach((c, i) => {
        const b = bottles[i];
        ScrollTrigger.create({ trigger: c, start: 'top bottom', end: 'bottom top', onUpdate: (s) => { if (b) spinFor(b, s.progress); } });
        gsap.from($$('.txt>*,.feat', c), { y: 40, autoAlpha: 0, stagger: 0.07, scrollTrigger: { trigger: c, start: 'top 75%' } });
      });
    });
  }

  /* ingredients horizontal */
  $$('.ingr:not(.grid)').forEach((sec) => {
    mm.add('(min-width:861px)', () => {
      const row = $('.irow', sec), d = () => row.scrollWidth - innerWidth;
      if (d() <= 0) return;
      gsap.to(row, { x: () => -d(), ease: 'none', scrollTrigger: { trigger: sec, start: 'top top', end: () => '+=' + d(), pin: true, scrub: 0.8, invalidateOnRefresh: true } });
    });
  });

  gsap.utils.toArray('.rv:not(.h-rv)').forEach((e) => gsap.to(e, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: e, start: 'top 90%' } }));
  if ($('#giant')) gsap.from('#giant', { yPercent: 60, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: 'footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  addEventListener('load', () => ScrollTrigger.refresh());
}
}
