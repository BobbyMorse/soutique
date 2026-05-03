// Cart stored in localStorage
const Cart = {
  KEY: 'soutique_cart',
  FAV_KEY: 'soutique_favs',

  getItems() { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); },
  saveItems(items) { localStorage.setItem(this.KEY, JSON.stringify(items)); },

  add(product) {
    const items = this.getItems();
    items.push({ ...product });
    this.saveItems(items);
    this._dispatch();
  },
  remove(index) {
    const items = this.getItems();
    items.splice(index, 1);
    this.saveItems(items);
    this._dispatch();
  },
  clear() { this.saveItems([]); this._dispatch(); },

  total() { return this.getItems().reduce((s, p) => s + p.price, 0); },
  count() { return this.getItems().length; },

  // Favs
  getFavs()       { return new Set(JSON.parse(localStorage.getItem(this.FAV_KEY) || '[]')); },
  isFav(id)       { return this.getFavs().has(id); },
  toggleFav(id)   {
    const f = this.getFavs();
    f.has(id) ? f.delete(id) : f.add(id);
    localStorage.setItem(this.FAV_KEY, JSON.stringify([...f]));
    this._dispatch();
  },

  // Subscribe to changes
  _listeners: [],
  onChange(fn) { this._listeners.push(fn); },
  _dispatch()  { this._listeners.forEach(fn => fn()); },
};

// ── Shared UI helpers ──────────────────────────────────────

function buildHeader(activePage = '') {
  // Sync badges after header renders
  setTimeout(() => {
    const cb = document.getElementById('cart-badge');
    const fb = document.getElementById('fav-badge');
    if (cb) { cb.textContent = Cart.count(); cb.classList.toggle('on', Cart.count() > 0); }
    if (fb) { const n = Cart.getFavs().size; fb.textContent = n; fb.classList.toggle('on', n > 0); }
  }, 0);
}

function syncBadges() {
  const cb = document.getElementById('cart-badge');
  const fb = document.getElementById('fav-badge');
  if (cb) { cb.textContent = Cart.count(); cb.classList.toggle('on', Cart.count() > 0); }
  if (fb) { const n = Cart.getFavs().size; fb.textContent = n; fb.classList.toggle('on', n > 0); }
}

Cart.onChange(syncBadges);

// ── Cart drawer ───────────────────────────────────────────

function openCart() {
  document.getElementById('cart-backdrop').classList.add('open');
  document.getElementById('cart-drawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderCartDrawer();
}
function closeCart() {
  document.getElementById('cart-backdrop').classList.remove('open');
  document.getElementById('cart-drawer').classList.remove('open');
  document.body.style.overflow = '';
}

function renderCartDrawer() {
  const items  = Cart.getItems();
  const body   = document.getElementById('cart-body');
  const foot   = document.getElementById('cart-foot');
  if (!body) return;
  if (!items.length) {
    body.innerHTML = '<div class="drawer-empty">Your cart is empty.<br>Browse the shop to get started!</div>';
    if (foot) foot.style.display = 'none';
    return;
  }
  body.innerHTML = items.map((p, i) => `
    <div class="ci">
      ${p.image ? `<img src="${p.image}" alt="${esc(p.title)}" onerror="this.style.display='none'">` : '<div class="ci-ph"></div>'}
      <div class="ci-info">
        <div class="ci-title">${esc(p.title)}</div>
        <div class="ci-meta">Size ${p.size}${p.brand ? ' · ' + esc(p.brand) : ''}</div>
        <div class="ci-price">$${p.price}</div>
      </div>
      <button class="ci-rm" onclick="Cart.remove(${i});renderCartDrawer();toast('Removed')">✕</button>
    </div>`).join('');
  const total = Cart.total();
  if (foot) {
    foot.style.display = 'block';
    const tn = document.getElementById('cart-total-val');
    const note = document.getElementById('cart-note');
    if (tn) tn.textContent = `$${total}`;
    if (note) {
      if (items.length >= 2) {
        const d = Math.round(total * .7);
        note.textContent = `30% bundle discount may apply — approx. $${d} on Poshmark`;
      } else {
        note.textContent = 'Add 1 more item to unlock 30% bundle discount!';
      }
    }
  }
}

Cart.onChange(renderCartDrawer);

// ── Toast ─────────────────────────────────────────────────

let _tt;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(_tt);
  _tt = setTimeout(() => el.classList.remove('show'), 2600);
}

// ── Shared card renderer ──────────────────────────────────

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function cardHTML(p, linkTo = 'product.html') {
  const badge = p.status === 'sold' ? '<span class="cbadge sold">Sold</span>'
    : p.status === 'nfs'  ? '<span class="cbadge nfs">Display Only</span>'
    : (p.cond === 'nwt' || p.cond === 'nwot') ? '<span class="cbadge nwt">NWT</span>' : '';
  const favOn = Cart.isFav(p.id) ? ' on' : '';
  const imgEl = p.image
    ? `<img src="${p.image}" alt="${esc(p.title)}" loading="lazy" onerror="this.style.display='none'">`
    : '<div class="ph">No photo</div>';
  return `
  <a class="card${p.status === 'sold' ? ' sold' : ''}" href="${linkTo}?id=${p.id}">
    <div class="card-img">${imgEl}${badge}
      <button class="fav-btn${favOn}" onclick="event.preventDefault();Cart.toggleFav(${p.id});this.classList.toggle('on')">♥</button>
    </div>
    <div class="card-body">
      ${p.brand ? `<div class="card-brand">${esc(p.brand)}</div>` : ''}
      <div class="card-title">${esc(p.title)}</div>
      <div class="card-foot">
        <div><span class="card-price">$${p.price}</span>${p.orig ? `<span class="card-orig">$${p.orig}</span>` : ''}</div>
        <span class="card-size">${p.size}</span>
      </div>
    </div>
  </a>`;
}

// ── Shared drawer HTML (inject into every page) ───────────

function injectCartDrawer() {
  document.body.insertAdjacentHTML('beforeend', `
    <div class="drawer-backdrop" id="cart-backdrop" onclick="closeCart()"></div>
    <div class="cart-drawer" id="cart-drawer">
      <div class="drawer-head">
        <h2>Cart</h2>
        <button class="hbtn" onclick="closeCart()">✕</button>
      </div>
      <div class="drawer-body" id="cart-body"></div>
      <div class="cart-foot" id="cart-foot" style="display:none">
        <div class="drawer-total"><span>Subtotal</span><span id="cart-total-val">$0</span></div>
        <div class="drawer-note" id="cart-note"></div>
        <a href="cart.html" class="btn btn-gold btn-full" style="margin-bottom:.5rem">Review Cart</a>
        <a href="https://poshmark.com/closet/soutique" target="_blank" class="btn btn-outline btn-full">Complete on Poshmark ↗</a>
      </div>
    </div>
    <div class="toast" id="toast"></div>`);
}
