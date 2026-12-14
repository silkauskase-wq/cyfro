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

function lineFor(t) { return Array.from(String(t).trim()).length <= 8 ? 1.6 : 1.3; }

// Grąžina PNG (permatomas fonas, siūlo spalvos kontūrai) tikru dydžiu, nurodytu DPI.
function renderPNG(word, opts = {}) {
  const w = load();
  const text = clean(word).trim();
  if (!text) throw new Error('empty word');
  const seed = opts.seed != null && opts.seed !== '' ? Number(opts.seed) : undefined;
  const widthMM = opts.widthMM || autoWidth(text);
  // Thread line: 1.6 mm for short words, 1.3 mm (Printful min 1.27) for longer ones so letter counters stay open.
  const lineMM = opts.lineMM || lineFor(text);
  const gapMM = opts.gapMM == null ? 1 : opts.gapMM;
  const dpi = opts.dpi || 300;
  const color = opts.color || '#FFFFFF';
  // Printful center-chest embroidery area is 4" x 4" (101.6 mm): fit the cipher into a 100 x 100 mm box.
  // Re-render at a smaller width (not scaling the image) so the 1.6 mm line and 1 mm fold gaps stay true.
  const BOX = opts.maxMM || 100;
  let v = w.KyfroStitch.svg(text, { widthMM, seed, lineMM, gapMM });
  const k = Math.min(1, BOX / v.widthMM, BOX / v.heightMM);
  if (k < 1) v = w.KyfroStitch.svg(text, { widthMM: widthMM * k * 0.995, seed, lineMM, gapMM });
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
