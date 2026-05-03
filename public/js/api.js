// Thin wrapper around the Express API
const API = {
  async getProducts(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') qs.set(k, v); });
    const res = await fetch(`/api/products?${qs}`);
    return res.json();
  },
  async getProduct(id) {
    const res = await fetch(`/api/products/${id}`);
    if (!res.ok) return null;
    return res.json();
  },
  async getCategories() {
    const res = await fetch('/api/categories');
    return res.json();
  },
  async getStats() {
    const res = await fetch('/api/stats');
    return res.json();
  }
};
