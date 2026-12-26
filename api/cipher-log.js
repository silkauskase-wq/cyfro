// Anoniminis šifrų žodžių žurnalas (žodis, dydis, šalis, laikas). Be vardų, el. pašto ir IP.
// POST  /api/cipher-log  {event, word, size, country}  – siunčia parduotuvė, kai pirkėjas spaudžia „Add to cart“.
// GET   /api/cipher-log?key=CHECK_KEY[&days=14][&format=json] – sąrašas savininkui.
const { put, list, get } = require('@vercel/blob');

const ORIGINS = /^https:\/\/((www\.)?wearcyfro\.com|[a-z0-9-]+\.myshopify\.com)$/;
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

function cors(req, res) {
  const o = req.headers.origin || '';
  if (ORIGINS.test(o)) res.setHeader('Access-Control-Allow-Origin', o);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

async function readAll(days) {
  const since = Date.now() - days * 864e5, out = [];
  let cursor;
  do {
    const r = await list({ prefix: 'log/', cursor, limit: 1000 });
    for (const b of r.blobs) {
      const ts = +(b.pathname.split('/').pop().split('-')[0]);
      if (ts && ts >= since) out.push(b.pathname);
    }
    cursor = r.hasMore ? r.cursor : null;
  } while (cursor && out.length < 2000);
  out.sort().reverse();
  const rows = await Promise.all(out.slice(0, 500).map(async p => {
    try { const g = await get(p, { access: 'private' }); return JSON.parse(await new Response(g.stream).text()); } catch (e) { return null; }
  }));
  return rows.filter(Boolean);
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'POST') {
    if (!ORIGINS.test(req.headers.origin || '')) return res.status(403).end();
    const b = await readBody(req);
    const word = clip(b.word, 24);
    if (!word) return res.status(400).end();
    const row = {
      t: new Date().toISOString(),
      event: ['add', 'try'].includes(b.event) ? b.event : 'add',
      word,
      size: clip(b.size, 8),
      country: clip(b.country, 2).toUpperCase(),
    };
    const id = Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    try {
      await put(`log/${row.t.slice(0, 10)}/${id}.json`, JSON.stringify(row), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    } catch (e) { console.error('cipher-log put failed', e && e.message); return res.status(500).end(); }
    return res.status(204).end();
  }
  if (req.method === 'GET') {
    const q = req.query || {};
    if (!process.env.CHECK_KEY || q.key !== process.env.CHECK_KEY) return res.status(401).send('no');
    const days = Math.min(90, Math.max(1, +q.days || 14));
    const rows = await readAll(days);
    if (q.format === 'json') return res.status(200).json(rows);
    const counts = {};
    rows.forEach(r => { counts[r.word] = (counts[r.word] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CYFRÔ šifrų žurnalas</title>
<style>body{font:14px/1.5 system-ui,sans-serif;background:#000;color:#e8f5e9;margin:20px}h1{font-size:20px}table{border-collapse:collapse;width:100%;max-width:720px;margin:12px 0 28px}td,th{border-bottom:1px solid #16241b;padding:6px 8px;text-align:left}th{color:#3ddc84;font-weight:600}</style>
<h1>CYFRÔ šifrų žurnalas · paskutinės ${days} d. · ${rows.length} įrašų</h1>
<h2>Dažniausi žodžiai</h2><table><tr><th>Žodis</th><th>Kartai</th></tr>${top.map(([w, n]) => `<tr><td>${esc(w)}</td><td>${n}</td></tr>`).join('')}</table>
<h2>Visi įrašai</h2><table><tr><th>Laikas (UTC)</th><th>Žodis</th><th>Dydis</th><th>Šalis</th></tr>${rows.map(r => `<tr><td>${esc(r.t.slice(0, 16).replace('T', ' '))}</td><td>${esc(r.word)}</td><td>${esc(r.size)}</td><td>${esc(r.country)}</td></tr>`).join('')}</table>`);
  }
  return res.status(405).end();
};
