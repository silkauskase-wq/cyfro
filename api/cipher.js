// GET /api/cipher?word=HABIBI&variant=123 -> siuvinėjimo PNG (300 DPI, tikras dydis, permatomas fonas)
module.exports = async (req, res) => {
  try {
    const { renderPNG } = require('../lib/engine');
    const q = req.query || {};
    const r = renderPNG(q.word || q.zodis, {
      seed: q.variant || q.variantas,
      widthMM: q.w ? Number(q.w) : undefined,
      lineMM: q.line ? Number(q.line) : undefined,
      gapMM: q.gap != null ? Number(q.gap) : undefined,
      color: q.color ? '#' + String(q.color).replace(/[^0-9a-f]/gi, '').slice(0, 6) : (process.env.PF_THREAD || '#FFFFFF'),
      dpi: q.dpi ? Math.min(600, Number(q.dpi)) : 300,
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Cipher-Size-MM', r.widthMM.toFixed(1) + 'x' + r.heightMM.toFixed(1));
    res.status(200).send(r.png);
  } catch (e) {
    res.status(400).json({ error: String(e && e.stack || e) });
  }
};
