// Diagnostika (apsaugota raktu): ?key=...  &test=ŽODIS (sukuria ir ištrina bandomąjį juodraštį)
const { pf, variants, PRODUCT, COLOR, PLACEMENT, REGION } = require('../lib/printful');
const { buildPrintfulOrder } = require('../lib/order');
module.exports = async (req, res) => {
  const q = req.query || {};
  if (!process.env.CHECK_KEY || q.key !== process.env.CHECK_KEY) return res.status(401).send('no');
  const out = { env: { token: !!process.env.PRINTFUL_TOKEN, webhookSecret: !!process.env.SHOPIFY_WEBHOOK_SECRET, storeId: process.env.PF_STORE_ID || null, autoConfirm: process.env.PF_AUTO_CONFIRM === '1', product: PRODUCT, color: COLOR, placement: PLACEMENT } };
  try {
    if (process.env.PRINTFUL_TOKEN) { const s = await pf('GET', '/v2/stores'); out.stores = { status: s.status, data: s.data && (s.data.data || s.data) }; }
    if (q.regions) { const r = await pf('GET', '/v2/catalog-products/' + PRODUCT + '/availability'); out.availability = { status: r.status, sample: JSON.stringify(r.data).slice(0, 3000) }; }
    const p = await pf('GET', `/v2/catalog-products/${PRODUCT}?selling_region_name=${q.region || REGION}`);
    if (!p.ok) out.productError = p.data;
    const d = p.data && p.data.data || {};
    out.product = { status: p.status, name: d.name, techniques: d.techniques, placements: (d.placements || []).map(x => ({ placement: x.placement, technique: x.technique, layers: x.layers, options: x.placement_options })) };
    const vs = await variants();
    out.colors = [...new Set(vs.map(v => v.color))];
    out.sizes = vs.filter(v => String(v.color).toLowerCase() === COLOR.toLowerCase()).map(v => ({ size: v.size, id: v.id }));
    if (q.guides) { const g = await pf('GET', `/v2/catalog-products/${PRODUCT}/mockup-templates?placements=${PLACEMENT}`); out.guides = { status: g.status, sample: JSON.stringify(g.data).slice(0, 1500) }; }
    if (q.test && process.env.PRINTFUL_TOKEN) {
      const fake = { id: 'test-' + Date.now(), email: 'test@example.com', shipping_address: { name: 'Test CYFRO', address1: 'Laisvės al. 1', city: 'Kaunas', country_code: 'LT', zip: '44001' },
        line_items: [{ id: 1, quantity: 1, variant_title: q.size || 'M', properties: [{ name: 'Cipher', value: q.test }] }] };
      const body = await buildPrintfulOrder(fake);
      const r = await pf('POST', '/v2/orders', body);
      out.test = { status: r.status, response: r.data, body };
      const id = r.data && r.data.data && r.data.data.id;
      if (id && !q.keep) { const del = await pf('DELETE', `/v2/orders/${id}`); out.test.deleted = del.status; }
    }
  } catch (e) { out.error = String(e.message || e); }
  res.status(200).json(out);
};
