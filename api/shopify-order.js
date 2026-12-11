// Shopify webhook "Order creation" -> Printful užsakymas su sugeneruotu šifro failu
const crypto = require('crypto');
const { sendToPrintful } = require('../lib/order');

function raw(req) {
  return new Promise((ok, fail) => { const b = []; req.on('data', c => b.push(c)); req.on('end', () => ok(Buffer.concat(b))); req.on('error', fail); });
}
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('POST only');
  const body = await raw(req);
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET || '';
  const sig = req.headers['x-shopify-hmac-sha256'] || '';
  const calc = crypto.createHmac('sha256', secret).update(body).digest('base64');
  if (!secret || !sig || sig.length !== calc.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(calc)))
    return res.status(401).send('bad signature');
  let order; try { order = JSON.parse(body.toString('utf8')); } catch (e) { return res.status(400).send('bad json'); }
  try {
    const r = await sendToPrintful(order);
    console.log('order', order.name, JSON.stringify(r).slice(0, 2000));
    // Printful refuses duplicate external_id: Shopify retries then are harmless
    return res.status(200).json(r);
  } catch (e) {
    console.error('order', order && order.name, e);
    return res.status(500).json({ error: String(e.message || e) });
  }
};
module.exports.config = { api: { bodyParser: false } };
