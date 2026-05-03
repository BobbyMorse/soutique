// Convert soutique_listings.json (raw marketplace API) → data/products.json
const fs = require('fs');
const path = require('path');

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../soutique_listings.json'), 'utf8'));

const CAT_MAP = {
  'Bags': 'bags',
  'Dresses': 'dress',
  'Jackets & Coats': 'jacket',
  'Suits & Blazers': 'jacket',
  'Shirts': 'top',
  'Tops': 'top',
  'Sweaters': 'top',
  'Intimates & Sleepwear': 'top',
  'Swim': 'bottoms',
  'Pants & Jumpsuits': 'bottoms',
  'Pants': 'bottoms',
  'Shorts': 'bottoms',
  'Bottoms': 'bottoms',
  'Jeans': 'bottoms',
  'Skirts': 'bottoms',
  'Shoes': 'shoes',
  'Accessories': 'acc',
  'Jewelry': 'acc',
  'Hair': 'acc',
  'Skincare': 'acc',
  'Makeup': 'acc',
  'Cell Phones & Accessories': 'acc',
  'Accents': 'home',
  'Bedding': 'home',
  'Bath': 'home',
  'Office': 'home',
  'Wall Decor': 'home',
  'Dining': 'home',
  'Kitchen': 'home',
  'Games': 'home',
  'Party Supplies': 'home',
  'Holiday': 'home',
  'Toys': 'home',
};

function mapDept(deptDisplay, catDisplay) {
  if (catDisplay === 'Shoes') return 'shoes';
  if (catDisplay === 'Bags') return 'bags';
  const d = (deptDisplay || '').toLowerCase();
  if (d === 'women') return 'women';
  if (d === 'men')   return 'men';
  return 'other';
}

function mapCat(catDisplay) {
  return CAT_MAP[catDisplay] || 'other';
}

function mapStatus(invStatus) {
  if (invStatus === 'sold_out')     return 'sold';
  if (invStatus === 'not_for_sale') return 'nfs';
  return 'available';
}

function mapCond(cond, title) {
  if (cond === 'nwt') return 'nwt';
  if (cond === 'nwot') return 'nwot';
  // Infer from title when API condition is missing/generic
  const t = (title || '').toUpperCase();
  if (t.includes('NWT') && !t.includes('NWOT')) return 'nwt';
  if (t.includes('NWOT') || t.includes('NEW WITHOUT TAGS')) return 'nwot';
  return 'used';
}

const products = raw.map((p, i) => {
  const deptDisplay = p.catalog?.department_obj?.display || p.department || '';
  const catDisplay  = p.catalog?.category_obj?.display  || p.category  || '';
  const price = Math.round(parseFloat(p.price_amount?.val || p.price || 0));
  const orig  = Math.round(parseFloat(p.original_price_amount?.val || p.original_price || 0));
  const sizeDisplay = p.size_obj?.display || p.size || 'OS';

  return {
    id:     i + 1,
    source_id: p.id,
    title:  p.title || '',
    brand:  p.brand || '',
    size:   sizeDisplay,
    price,
    orig:   orig > price ? orig : null,
    dept:   mapDept(deptDisplay, catDisplay),
    cat:    mapCat(catDisplay),
    status: mapStatus(p.inventory?.status),
    cond:   mapCond(p.condition, p.title),
    image:  p.picture_url || p.cover_shot?.url || '',
    description: p.description || '',
  };
});

const outPath = path.join(__dirname, '../data/products.json');
fs.writeFileSync(outPath, JSON.stringify(products, null, 2));
console.log(`Written ${products.length} products to ${outPath}`);

// Summary
const depts = {}, cats = {}, statuses = {};
products.forEach(p => {
  depts[p.dept]   = (depts[p.dept]   || 0) + 1;
  cats[p.cat]     = (cats[p.cat]     || 0) + 1;
  statuses[p.status] = (statuses[p.status] || 0) + 1;
});
console.log('Departments:', depts);
console.log('Categories:', cats);
console.log('Statuses:', statuses);
