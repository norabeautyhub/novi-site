// Site content (draft / published) + default content and products used on first run.
const { q, one } = require('./db');

const IMG = '/site/img/';

const DEFAULT_CONTENT = {
  theme: {
    colors: { page: '#fff0f5', rose: '#ff5c93', roseDark: '#e0306f', gold: '#c99a2e', goldLight: '#fff1b8', goldDark: '#9a7012', ink: '#3b1530', ink2: '#6e4560' },
    fonts: { heading: 'Playfair Display', body: 'Poppins', script: 'Great Vibes', brand: 'Cinzel' },
    logo: IMG + 'logo.webp',
    customCursor: true,
  },
  seo: {
    title: 'NOVI — Be The Queen of Beauty',
    description: 'Herbal wellness blends from NOVI, delivered island-wide in Sri Lanka with cash on delivery.',
    shareImage: '',
  },
  contact: {
    brandLine: 'A Novi Productions (Pvt) Ltd brand. Wellness and beauty, delivered with love.',
    whatsapp: '+94715423409',
    phone: '+94715423409',
    email: 'info@novitechwa.com',
    address: '405/L Nagahawela Road,\nKotikawatta, Angoda,\nSri Lanka',
  },
  ordering: {
    mode: 'both', // cart | whatsapp | both
    currency: 'LKR',
    deliveryFee: 350,
    freeOver: 0,
    codNote: 'Cash on delivery, island-wide',
    thankYou: 'Thank you! We received your order and will call or WhatsApp you to confirm.',
  },
  animations: { enabled: true, smoothScroll: true, smoothness: 0.14, loader: true, sparkles: true },
  sections: [
    {
      id: 'hero', type: 'hero', enabled: true,
      tag: 'Be the queen of beauty',
      title: 'Glow from *within,* shine every day',
      text: 'Herbal wellness blends from NOVI — made for your everyday routine and delivered to your door anywhere in Sri Lanka.',
      button1: { label: 'Shop the collection', href: '#products' },
      button2: { label: 'Chat on WhatsApp', href: 'whatsapp' },
      layout: 'left', // left | right | center
      showcase: 'carousel', // carousel | single | none
      slideSeconds: 4,
      media: [
        { type: 'image', url: IMG + 'hero-1.webp' },
        { type: 'image', url: IMG + 'hero-2.webp' },
        { type: 'image', url: IMG + 'hero-3.webp' },
        { type: 'image', url: IMG + 'hero-4.webp' },
      ],
      overlay: 0.85,
    },
    { id: 'marquee', type: 'marquee', enabled: true, items: ['Be the queen of beauty', 'Herbal blends', 'Island-wide delivery', 'Cash on delivery', 'Order on WhatsApp'] },
    {
      id: 'story', type: 'story', enabled: true, navLabel: 'Our story',
      text: 'Real beauty {1} begins with how you *feel* {2} — inside {3} and out.',
      images: [IMG + 'ayuslim.webp', IMG + 'ing-ginger.webp', IMG + 'keto.webp'],
      cardText: 'Thoughtful herbal blends, gold-standard care, and a little sparkle in every bottle.',
    },
    {
      id: 'products', type: 'products', enabled: true, navLabel: 'Products',
      kicker: 'our collection', title: 'Pick your glow-up',
      text: 'Four blends, one routine. Scroll to turn each bottle and read its label all the way round.',
      layout: 'scroll', // scroll | grid
      use3d: true,
      sampleNote: 'Sample products and prices for preview.',
    },
    {
      id: 'ingredients', type: 'ingredients', enabled: true, navLabel: 'Ingredients',
      kicker: "from nature's kitchen", title: 'Ingredients you already know', layout: 'scroll',
      items: [
        { image: IMG + 'ing-greentea.webp', name: 'Green Tea', text: 'A classic leaf, naturally rich in catechins.' },
        { image: IMG + 'ing-garcinia.webp', name: 'Garcinia', text: 'The tangy goraka fruit Sri Lankan kitchens love.' },
        { image: IMG + 'ing-greencoffee.webp', name: 'Green Coffee', text: 'Unroasted coffee beans with natural polyphenols.' },
        { image: IMG + 'ing-ginger.webp', name: 'Ginger', text: 'Warming root used in herbal blends for generations.' },
        { image: IMG + 'ing-garlic.webp', name: 'Garlic', text: 'A pantry staple with a long herbal tradition.' },
        { image: IMG + 'ing-chili.webp', name: 'Capsicum', text: 'The gentle heat of chili, in extract form.' },
        { image: IMG + 'ing-pepper.webp', name: 'Black Pepper', text: 'Helps round out the blend — and adds warmth.' },
      ],
    },
    {
      id: 'why', type: 'why', enabled: true, navLabel: 'Why NOVI',
      title: 'Why women *love* NOVI', columns: 4,
      items: [
        { icon: 'truck', title: 'Island-wide delivery', text: 'We deliver to your door anywhere in Sri Lanka, with cash on delivery.', color: '#ffe1ec' },
        { icon: 'chat', title: 'Order in a minute', text: 'Add to cart or tap WhatsApp — we handle the rest.', color: '#fff1cc' },
        { icon: 'leaf', title: 'Herbal blends', text: 'Formulas built around ingredients you already know and trust.', color: '#e5f8e9' },
        { icon: 'user', title: 'Real people, real help', text: 'Questions about use? Our team answers on WhatsApp.', color: '#f1e2ff' },
      ],
    },
    {
      id: 'order', type: 'order', enabled: true, navLabel: 'Order',
      title: 'Ready to glow?',
      subtitle: 'ඔබේ order එක දැන්ම කරන්න — දිවයින පුරා ගෙදරටම.',
      showProducts: true,
    },
  ],
  footer: {
    giantText: 'NOVI',
    disclaimer: 'Sample products, images and prices are shown for preview. Food supplements are not intended to diagnose, treat, cure or prevent any disease and do not replace a balanced diet. Not recommended for pregnant or nursing women or children. If you have a medical condition or take medication, consult your doctor before use.',
    copyright: '© 2026 Novi Productions (Pvt) Ltd.',
  },
};

const DEFAULT_PRODUCTS = [
  { sku: 'KETO-60', name: 'Keto Super Burn', price: 4950, old_price: 5900, data: { kicker: 'NOVI · DAY TIME', lead: 'A daytime blend with green tea, green coffee, garcinia and black pepper — made to go with your active day.', chips: ['60 capsules', '30 servings', 'Day time'], features: ['Green tea & green coffee', 'Garcinia (kokum) extract', '2 capsules daily with meals'], colors: { bg: '#effbe0', acc: '#6fb80a', c1: '#a8e04a', c2: '#e4fbbf', tint: '#c6f07a' }, image: IMG + 'keto.webp', label: IMG + 'tex-keto.jpg', bottle: { body: '#141414', cap: '#0c0c0c', capMetal: 0, front: 0.47 } } },
  { sku: 'AYUSLIM-90', name: 'Ayuslim 10X', price: 3750, old_price: 4400, data: { kicker: 'HERB LIFE · 5 HERBS', lead: 'Five familiar ingredients — garcinia, karapincha, green tea, green coffee bean and black pepper — in one capsule.', chips: ['90 capsules', '5 herbs', 'Daily'], features: ['Karapincha & garcinia', 'Green coffee bean', 'No sugar added'], colors: { bg: '#e3f8ea', acc: '#2aa84f', c1: '#62d389', c2: '#d2f7de', tint: '#8fe3a9' }, image: IMG + 'ayuslim.webp', label: IMG + 'tex-ayuslim.jpg', bottle: { body: '#f2f2f2', cap: '#c9ccd2', capMetal: 0.75, front: 0.47 } } },
  { sku: 'MEGAMASS-60', name: 'Mega Mass', price: 5450, old_price: 6200, data: { kicker: 'WEIGHT GAINER · 500MG', lead: 'A weight-gain support formula with whey protein, creatine, oats and vitamin B complex.', chips: ['60 capsules', '500 mg each', 'Morning & night'], features: ['Whey protein concentrate', 'Creatine & L-glutamine', '1 capsule twice a day'], colors: { bg: '#fff1d1', acc: '#d99512', c1: '#f2bf4e', c2: '#fff0c2', tint: '#ffd166' }, image: IMG + 'megamass.webp', label: IMG + 'tex-megamass.jpg', bottle: { body: '#141414', cap: '#0c0c0c', capMetal: 0, front: 0.39 } } },
  { sku: 'ARANYA-90', name: 'Aranya Fat Burn', price: 2500, old_price: 2950, data: { kicker: '7-IN-1 HERBAL BLEND', lead: 'A natural Ayurvedic-style formula with garcinia, green coffee, green tea, ginger, garlic, black pepper and curry leaves.', chips: ['90 capsules', '7-in-1', 'Ayurvedic'], features: ['Ginger, garlic & pepper', 'Curry leaves & green tea', '2 capsules, twice daily'], colors: { bg: '#e8f4e4', acc: '#1f8146', c1: '#6cbf7f', c2: '#d9f0d6', tint: '#9fd8a8' }, image: IMG + 'aranya.webp', label: IMG + 'tex-aranya.jpg', bottle: { body: '#f6f6f6', cap: '#fafafa', capMetal: 0, front: 0.49 } } },
];

async function seed() {
  const has = await one("SELECT name FROM site_content WHERE name='published'");
  if (!has) {
    const s = JSON.stringify(DEFAULT_CONTENT);
    await q("INSERT INTO site_content (name,data) VALUES ('published',?),('draft',?)", [s, s]);
  }
  const pc = await one('SELECT COUNT(*) c FROM products');
  if (!pc.c) {
    let i = 0;
    for (const p of DEFAULT_PRODUCTS) {
      await q('INSERT INTO products (sku,name,price,old_price,active,sort_order,data) VALUES (?,?,?,?,1,?,?)', [p.sku, p.name, p.price, p.old_price, i++, JSON.stringify(p.data)]);
    }
  }
}

async function getContent(name = 'published') {
  const r = await one('SELECT data, updated_at FROM site_content WHERE name=?', [name]);
  if (!r) return { data: DEFAULT_CONTENT, updated_at: null };
  return { data: JSON.parse(r.data), updated_at: r.updated_at };
}

async function saveDraft(data, userId) {
  await q("INSERT INTO site_content (name,data,updated_by,updated_at) VALUES ('draft',?,?,NOW()) ON DUPLICATE KEY UPDATE data=VALUES(data), updated_by=VALUES(updated_by), updated_at=NOW()", [JSON.stringify(data), userId]);
}

async function publish(userId) {
  const d = await one("SELECT data FROM site_content WHERE name='draft'");
  if (!d) return;
  await q("UPDATE site_content SET data=?, updated_by=?, updated_at=NOW() WHERE name='published'", [d.data, userId]);
  await q('INSERT INTO site_revisions (data,user_id) VALUES (?,?)', [d.data, userId]);
  await q('DELETE FROM site_revisions WHERE id NOT IN (SELECT id FROM (SELECT id FROM site_revisions ORDER BY id DESC LIMIT 30) t)');
}

function productRow(r) {
  const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  return { id: r.id, sku: r.sku, name: r.name, price: Number(r.price), old_price: r.old_price == null ? null : Number(r.old_price), active: !!r.active, sort_order: r.sort_order, ...data };
}
async function listProducts({ activeOnly = false } = {}) {
  const rows = await q(`SELECT * FROM products ${activeOnly ? 'WHERE active=1' : ''} ORDER BY sort_order, id`);
  return rows.map(productRow);
}

module.exports = { DEFAULT_CONTENT, seed, getContent, saveDraft, publish, listProducts, productRow };
