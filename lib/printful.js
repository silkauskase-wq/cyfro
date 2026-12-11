// Printful API v2 pagalbinės funkcijos
const API = 'https://api.printful.com';
const PRODUCT = Number(process.env.PF_PRODUCT_ID || 1658);          // Unisex Sculpted Heavyweight Hoodie (Stanley/Stella STSU278)
const COLOR = process.env.PF_COLOR || 'Black';
const PLACEMENT = process.env.PF_PLACEMENT || 'embroidery_chest_center';
const THREAD = process.env.PF_THREAD || '#FFFFFF';
const REGION = process.env.PF_REGION || 'worldwide';

function headers() {
  const h = { 'Content-Type': 'application/json' };
  if (process.env.PRINTFUL_TOKEN) h.Authorization = 'Bearer ' + process.env.PRINTFUL_TOKEN;
  if (process.env.PF_STORE_ID) h['X-PF-Store-Id'] = process.env.PF_STORE_ID;
  return h;
}
async function pf(method, path, body) {
  const r = await fetch(API + path, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
  return { status: r.status, ok: r.ok, data };
}

let variantCache = null;
async function variants() {
  if (variantCache) return variantCache;
  const out = [];
  let offset = 0;
  for (let i = 0; i < 10; i++) {
    const r = await pf('GET', `/v2/catalog-products/${PRODUCT}/catalog-variants?limit=100&offset=${offset}&selling_region_name=${REGION}`);
    if (!r.ok) throw new Error('catalog variants ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 300));
    const list = r.data.data || [];
    out.push(...list);
    if (list.length < 100) break;
    offset += 100;
  }
  variantCache = out;
  return out;
}
async function variantFor(size) {
  let s = String(size || '').trim().toUpperCase();
  const alias = { XXL: '2XL', XXXL: '3XL', '2XS': 'XXS' };
  if (alias[s]) s = alias[s];
  const list = await variants();
  const v = list.find(x => String(x.size).toUpperCase() === s && String(x.color).toLowerCase() === COLOR.toLowerCase());
  if (!v) throw new Error(`No Printful variant for size "${s}" color "${COLOR}"`);
  return v.id;
}

module.exports = { pf, variants, variantFor, PRODUCT, COLOR, PLACEMENT, THREAD, REGION };
