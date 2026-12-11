// Shopify užsakymas -> Printful užsakymas (tik šifro džemperiai)
const { clean } = require('./engine');
const { pf, variantFor, productFor, PLACEMENT, THREAD } = require('./printful');

const BASE = process.env.PUBLIC_BASE_URL || 'https://cyfro.vercel.app';

function prop(li, names) {
  for (const p of li.properties || []) if (names.includes(p.name)) return p.value;
  return null;
}
// Ready-made cipher hoodies: Shopify product id -> fixed word (and cipher variant, if any)
const FIXED = { '16344349737294': { word: 'FUCK OFF', seed: null },
  '16353074970958': { word: 'LETS LEAVE', seed: null },
  '16353075003726': { word: '69?', seed: null } };
function cipherItems(order) {
  return (order.line_items || []).map(li => {
    const fx = FIXED[String(li.product_id)];
    if (fx) return { li, word: fx.word, seed: fx.seed };
    return { li, word: prop(li, ['Cipher', 'Šifras']), seed: prop(li, ['Variant', 'Variantas']) };
  })
    .filter(x => x.word && clean(x.word).trim());
}
function fileUrl(word, seed) {
  return BASE + '/api/cipher?word=' + encodeURIComponent(clean(word).trim()) + (seed ? '&variant=' + encodeURIComponent(seed) : '');
}
function sizeOf(li) {
  // Variant title is the size (XXS…3XL); fall back to the "Size" option
  const v = (li.variant_title || '').split('/').map(s => s.trim()).find(Boolean);
  return v || prop(li, ['Size', 'Dydis']);
}
async function buildPrintfulOrder(order) {
  const items = cipherItems(order);
  if (!items.length) return null;
  const a = order.shipping_address || order.billing_address || {};
  const product = productFor(a.country_code);
  if (!product) return { noProduct: true, country: a.country_code };
  const order_items = [];
  for (const { li, word, seed } of items) {
    order_items.push({
      source: 'catalog',
      catalog_variant_id: await variantFor(sizeOf(li), product),
      quantity: li.quantity || 1,
      external_id: String(li.id),
      name: `CYFRÔ cipher: ${clean(word).trim()} (${sizeOf(li)})`,
      placements: [{
        placement: PLACEMENT,
        technique: 'embroidery',
        layers: [{ type: 'file', url: fileUrl(word, seed), layer_options: [{ name: 'thread_colors', value: [THREAD] }] }],
      }],
    });
  }
  return {
    external_id: String(order.id),
    shipping: process.env.PF_SHIPPING || 'STANDARD',
    recipient: {
      name: a.name || [a.first_name, a.last_name].filter(Boolean).join(' '),
      company: a.company || undefined,
      address1: a.address1, address2: a.address2 || undefined,
      city: a.city, state_code: a.province_code || undefined, country_code: a.country_code, zip: a.zip,
      phone: a.phone || order.phone || undefined, email: order.email || order.contact_email || undefined,
    },
    order_items,
  };
}
async function sendToPrintful(order) {
  const body = await buildPrintfulOrder(order);
  if (!body) return { skipped: true };
  if (body.noProduct) return { skipped: true, reason: 'No Printful product for this region yet (' + body.country + '): fulfil manually' };
  const r = await pf('POST', '/v2/orders', body);
  if (!r.ok) return { ok: false, status: r.status, error: r.data, body };
  const id = r.data && r.data.data && r.data.data.id;
  let confirmed = false;
  if (process.env.PF_AUTO_CONFIRM === '1' && id) {
    const c = await pf('POST', `/v2/orders/${id}/confirmation`);
    confirmed = c.ok;
  }
  return { ok: true, id, confirmed };
}
module.exports = { cipherItems, fileUrl, buildPrintfulOrder, sendToPrintful };
