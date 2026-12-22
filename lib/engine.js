// Šifro generavimas serveryje: tas pats cipher.js + stitch.js kaip svetainėje,
// tik su @napi-rs/canvas vietoje naršyklės drobės.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas, GlobalFonts, Path2D } = require('@napi-rs/canvas');

let ctx = null;
function load() {
  if (ctx) return ctx;
  const fdir = path.join(__dirname, 'fonts');
  for (const f of fs.readdirSync(fdir)) if (f.endsWith('.ttf')) GlobalFonts.registerFromPath(path.join(fdir, f), 'Anton');
  const window = {
    document: {
      createElement: () => createCanvas(1, 1),
      fonts: { load: () => Promise.resolve([]), ready: Promise.resolve() },
    },
  };
  window.window = window;
  const sandbox = { window, document: window.document, Math, Array, Uint8Array, Int32Array, Float64Array, Uint8ClampedArray, Promise, Path2D, console };
  vm.createContext(sandbox);
  const adir = path.join(__dirname, '..', 'assets');
  // Server only needs the shape (not the preview outline, which costs ~1.5 GB of canvas copies)
  let src = fs.readFileSync(path.join(adir, 'cipher.js'), 'utf8');
  const hook = "var art = outline(shape, lineW, opts.color || '#fff');";
  if (!src.includes(hook)) throw new Error('cipher.js changed: outline hook not found');
  src = src.replace(hook, "var art = root.__noArt ? null : outline(shape, lineW, opts.color || '#fff');");
  window.__noArt = true;
  vm.runInContext(src, sandbox, { filename: 'cipher.js' });
  vm.runInContext(fs.readFileSync(path.join(adir, 'stitch.js'), 'utf8'), sandbox, { filename: 'stitch.js' });
  ctx = window;
  return ctx;
}

const MAX = 16;
function clean(v) {
  return Array.from(String(v || '').toUpperCase().replace(/[^\p{L}\p{N} ?!.,:;'"„“”‘’\-–—&@#*+\/()%€$=<>]/gu, '')).slice(0, MAX).join('');
}
function autoWidth(t) { const n = Array.from(t).length; return n <= 8 ? 100 : Math.min(125, Math.round(100 + (n - 8) * 2.5)); }

// Siūlo linija: 1,3 mm visiems žodžiams (Printful minimumas 1,27 mm). Turi sutapti su LW parduotuvės temoje (cyfro-sifratorius, cyfro-siuvejui).
function lineFor() { return 1.3; }

// Šifro formos aukščio ir pločio santykis
function shapeRatio(w, text, seed) {
  const c = w.KyfroCipher.build(text, { size: 100, seed, spacing: 0.11 }).shape, W = c.width, H = c.height;
  const d = c.getContext('2d').getImageData(0, 0, W, H).data;
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[4 * (y * W + x) + 3] > 127) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? 1 : (y1 - y0 + 1) / (x1 - x0 + 1);
}

// Grąžina PNG (permatomas fonas, siūlo spalvos kontūrai) tikru dydžiu, nurodytu DPI.
function renderPNG(word, opts = {}) {
  const w = load();
  const text = clean(word).trim();
  if (!text) throw new Error('empty word');
  const seed = opts.seed != null && opts.seed !== '' ? Number(opts.seed) : undefined;
  const widthMM = opts.widthMM || autoWidth(text);
  const lineMM = opts.lineMM || lineFor(text);
  const gapMM = opts.gapMM == null ? 1 : opts.gapMM;
  const dpi = opts.dpi || 300;
  const color = opts.color || '#FFFFFF';
  // Printful center-chest embroidery area is 4" x 4" (101.6 mm): fit the cipher into a 100 x 100 mm box.
  // Re-render at a smaller width (not scaling the image) so the line and 1 mm fold gaps stay true.
  const BOX = opts.maxMM || 100;
  // Trumpas žodis (pvz. „I“) 100 mm pločio būtų ~1 m aukščio ir pritrūktų atminties: aukštį pasitikrinam mažu brėžiniu.
  const r = shapeRatio(w, text, seed);
  const startMM = widthMM * r > BOX * 1.3 ? BOX * 1.1 / r : widthMM;
  let v = w.KyfroStitch.svg(text, { widthMM: startMM, seed, lineMM, gapMM });
  const k = Math.min(1, BOX / v.widthMM, BOX / v.heightMM);
  if (k < 1) v = w.KyfroStitch.svg(text, { widthMM: startMM * k * 0.995, seed, lineMM, gapMM });
  const d = (v.svg.match(/ d="([^"]+)"/) || [])[1];
  const pxPerMM = dpi / 25.4, pad = Math.round(1 * pxPerMM);
  const W = Math.ceil(v.widthMM * pxPerMM) + 2 * pad, H = Math.ceil(v.heightMM * pxPerMM) + 2 * pad;
  const c = createCanvas(W, H), g = c.getContext('2d');
  g.translate(pad, pad); g.scale(pxPerMM, pxPerMM);
  g.fillStyle = color;
  g.fill(new Path2D(d), 'evenodd');
  return { png: c.toBuffer('image/png'), widthMM: v.widthMM, heightMM: v.heightMM, text, width: W, height: H, svg: v.svg };
}

module.exports = { lineFor, renderPNG, clean, autoWidth };
