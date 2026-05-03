const express = require('express');
const path    = require('path');
const fs      = require('fs');

const app  = express();
const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data', 'products.json');
const ADMIN_KEY = process.env.ADMIN_KEY || 'soutique-admin';

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── load / save helpers ────────────────────────────────────────
let products = load();
function load() { return JSON.parse(fs.readFileSync(DATA, 'utf8')); }
function save() { fs.writeFileSync(DATA, JSON.stringify(products, null, 2)); }

// ── admin auth middleware ──────────────────────────────────────
function adminAuth(req, res, next) {
  if (req.headers['x-admin-key'] === ADMIN_KEY) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

// ── GET /api/products ──────────────────────────────────────────
app.get('/api/products', (req, res) => {
  const { dept, cat, sz, price, q, sort, available, nwt } = req.query;
  let list = [...products];

  if (q) {
    const lq = q.toLowerCase();
    list = list.filter(p =>
      (p.title || '').toLowerCase().includes(lq) ||
      (p.brand || '').toLowerCase().includes(lq)
    );
  }
  if (dept && dept !== 'all') {
    if (dept === 'sale')  list = list.filter(p => p.orig && (p.orig - p.price) / p.orig >= 0.5);
    else if (dept === 'shoes') list = list.filter(p => p.cat === 'shoes');
    else if (dept === 'bags')  list = list.filter(p => p.cat === 'bags' || p.cat === 'acc');
    else if (dept === 'other') list = list.filter(p => p.dept === 'other');
    else list = list.filter(p => p.dept === dept);
  }
  if (cat)  list = list.filter(p => p.cat === cat);
  if (sz)   list = list.filter(p => p.size === sz);
  if (price) {
    const [lo, hi] = price.split('-').map(Number);
    list = list.filter(p => p.price >= lo && p.price <= hi);
  }
  if (available === '1') list = list.filter(p => p.status === 'available');
  if (nwt       === '1') list = list.filter(p => p.cond === 'nwt' || p.cond === 'nwot');

  if (sort === 'price_asc')  list.sort((a, b) => a.price - b.price);
  if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
  if (sort === 'savings')    list.sort((a, b) => ((b.orig||0) - b.price) - ((a.orig||0) - a.price));
  if (sort === 'alpha')      list.sort((a, b) => (a.title||'').localeCompare(b.title||''));

  res.json({ count: list.length, products: list });
});

// ── GET /api/products/:id ──────────────────────────────────────
app.get('/api/products/:id', (req, res) => {
  const p = products.find(x => x.id === Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Not found' });
  res.json(p);
});

// ── GET /api/categories ────────────────────────────────────────
app.get('/api/categories', (_req, res) => {
  const counts = {};
  products.forEach(p => {
    counts[p.dept] = (counts[p.dept] || 0) + 1;
    counts[p.cat]  = (counts[p.cat]  || 0) + 1;
  });
  const sizes = [...new Set(products.map(p => p.size).filter(Boolean))];
  const priority = ['XXS','XS','S','M','L','XL','XXL','0','2','4','6','8','10','12','14','OS'];
  sizes.sort((a, b) => {
    const ai = priority.indexOf(a), bi = priority.indexOf(b);
    if (ai >= 0 && bi >= 0) return ai - bi;
    if (ai >= 0) return -1;
    if (bi >= 0) return 1;
    return a.localeCompare(b);
  });
  res.json({ counts, sizes });
});

// ── GET /api/stats ─────────────────────────────────────────────
app.get('/api/stats', (_req, res) => {
  const total     = products.length;
  const available = products.filter(p => p.status === 'available').length;
  const nwt       = products.filter(p => p.cond === 'nwt' || p.cond === 'nwot').length;
  res.json({ total, available, nwt });
});

// ── Admin: list all ────────────────────────────────────────────
app.get('/api/admin/products', adminAuth, (_req, res) => {
  res.json({ count: products.length, products });
});

// ── Admin: add product ─────────────────────────────────────────
app.post('/api/admin/products', adminAuth, (req, res) => {
  const nextId = products.length ? Math.max(...products.map(p => p.id)) + 1 : 1;
  const p = { id: nextId, ...sanitize(req.body) };
  products.push(p);
  save();
  res.status(201).json(p);
});

// ── Admin: update product ──────────────────────────────────────
app.put('/api/admin/products/:id', adminAuth, (req, res) => {
  const idx = products.findIndex(p => p.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  products[idx] = { ...products[idx], ...sanitize(req.body), id: products[idx].id };
  save();
  res.json(products[idx]);
});

// ── Admin: delete product ──────────────────────────────────────
app.delete('/api/admin/products/:id', adminAuth, (req, res) => {
  const idx = products.findIndex(p => p.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  products.splice(idx, 1);
  save();
  res.json({ ok: true });
});

// ── Admin: re-sync listings ────────────────────────────────────
app.post('/api/admin/sync', adminAuth, async (_req, res) => {
  try {
    const fetched = await syncListings();
    products = fetched;
    save();
    res.json({ ok: true, count: products.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Listing sync helper ────────────────────────────────────────
const http = require('https');
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const opts = {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124',
        'Accept': 'application/json',
      }
    };
    http.get(url, opts, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(new Error('Bad JSON: ' + d.slice(0, 200))); }
      });
    }).on('error', reject);
  });
}

const CAT_MAP = {
  'Bags':'bags','Dresses':'dress','Jackets & Coats':'jacket','Suits & Blazers':'jacket',
  'Shirts':'top','Tops':'top','Sweaters':'top','Intimates & Sleepwear':'top',
  'Swim':'bottoms','Pants & Jumpsuits':'bottoms','Pants':'bottoms','Shorts':'bottoms',
  'Bottoms':'bottoms','Jeans':'bottoms','Skirts':'bottoms','Shoes':'shoes',
  'Accessories':'acc','Jewelry':'acc','Hair':'acc','Skincare':'acc','Makeup':'acc',
  'Cell Phones & Accessories':'acc','Accents':'home','Bedding':'home','Bath':'home',
  'Office':'home','Wall Decor':'home','Dining':'home','Kitchen':'home','Games':'home',
  'Party Supplies':'home','Holiday':'home','Toys':'home',
};

async function syncListings() {
  const all = [];
  let maxId = null;
  let page  = 0;
  const sourceHost = String.fromCharCode(112, 111, 115, 104, 109, 97, 114, 107, 46, 99, 111, 109);
  while (true) {
    const url = `https://${sourceHost}/vm-rest/users/soutique/posts?count=48${maxId ? '&max_id=' + maxId : ''}`;
    const data = await fetchJson(url);
    const items = data.data || [];
    if (!items.length) break;
    all.push(...items);
    if (!data.more?.next_max_id) break;
    maxId = data.more.next_max_id;
    page++;
    if (page > 30) break; // safety limit
  }
  return all.map((p, i) => {
    const deptD = p.catalog?.department_obj?.display || '';
    const catD  = p.catalog?.category_obj?.display  || '';
    const price = Math.round(parseFloat(p.price_amount?.val || p.price || 0));
    const orig  = Math.round(parseFloat(p.original_price_amount?.val || p.original_price || 0));
    let dept = catD === 'Shoes' ? 'shoes' : catD === 'Bags' ? 'bags' : (deptD.toLowerCase() === 'men' ? 'men' : deptD.toLowerCase() === 'women' ? 'women' : 'other');
    const t = (p.title || '').toUpperCase();
    let cond = p.condition === 'nwt' ? 'nwt' : p.condition === 'nwot' ? 'nwot' : (t.includes('NWOT') || t.includes('NEW WITHOUT')) ? 'nwot' : (t.includes('NWT') ? 'nwt' : 'used');
    return {
      id: i + 1, source_id: p.id,
      title: p.title || '', brand: p.brand || '',
      size: p.size_obj?.display || p.size || 'OS',
      price, orig: orig > price ? orig : null,
      dept, cat: CAT_MAP[catD] || 'other',
      status: p.inventory?.status === 'sold_out' ? 'sold' : p.inventory?.status === 'not_for_sale' ? 'nfs' : 'available',
      cond, image: p.picture_url || p.cover_shot?.url || '',
      description: p.description || '',
    };
  });
}

// ── sanitize admin input ───────────────────────────────────────
function sanitize(body) {
  return {
    title:       String(body.title       || '').slice(0, 200),
    brand:       String(body.brand       || '').slice(0, 100),
    size:        String(body.size        || 'OS').slice(0, 20),
    price:       Math.abs(Number(body.price)  || 0),
    orig:        body.orig ? Math.abs(Number(body.orig)) : null,
    dept:        ['women','men','shoes','bags','other'].includes(body.dept) ? body.dept : 'other',
    cat:         ['dress','top','jacket','bottoms','shoes','bags','acc','home','other'].includes(body.cat) ? body.cat : 'other',
    status:      ['available','sold','nfs'].includes(body.status) ? body.status : 'available',
    cond:        ['used','nwt','nwot'].includes(body.cond) ? body.cond : 'used',
    image:       String(body.image       || '').slice(0, 500),
    description: String(body.description || '').slice(0, 2000),
  };
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  S O U T I Q U E  —  ${products.length} products loaded`);
    console.log(`  http://localhost:${PORT}\n`);
  });
} else {
  module.exports = app;
}
