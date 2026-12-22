/* Kyfro šifratorius — vienas šifro stilius, raidės tik kontūrais (siuvinėjimui).
   Principas toks pat kaip Negrazhu: tekstas perpjaunamas per vidurį, tarp pusių
   įterpiama juosta su linijomis. Suglaudus medžiagą (juostą paslėpus) žodis vėl matosi.
   API: KyfroCipher.build(text, opts) -> { art, W, H, bandTop, bandBot, U }
        KyfroCipher.draw(ctx, model, fold, w, h, colors)
        KyfroCipher.exportPNG(text, opts) -> Promise<Blob>  (permatomas fonas, tik kontūrai) */
(function (root) {
  'use strict';
  var FONT = 'Anton';

  function cv(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function rng(seed) {
    var t = seed >>> 0;
    return function () {
      t = (t + 0x6D2B79F5) | 0;
      var x = Math.imul(t ^ (t >>> 15), 1 | t);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashText(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // Vienos eilutės nepermatomų pikselių atkarpos [x0, x1)
  function runs(c, y, minW) {
    var d = c.getContext('2d').getImageData(0, y, c.width, 1).data, out = [], s = -1;
    for (var x = 0; x <= c.width; x++) {
      var on = x < c.width && d[4 * x + 3] > 127;
      if (on && s < 0) s = x;
      if (!on && s >= 0) { if (x - s >= minW) out.push({ x0: s, x1: x }); s = -1; }
    }
    return out;
  }

  /* Vienintelis stilius: „siūlas“ — kiekvienas raidės pjūvis tęsiasi lygia linija
     (tokio pat pločio kaip raidės brūkšnys) ir baigiasi apvaliu galu. Kaimyniniai
     brūkšniai kartais sujungiami švelnia arka. Jokių papildomų figūrų. */
  function extend(ctx, seg, next, depth, dir, r, U) {
    var w = seg.x1 - seg.x0, cx = (seg.x0 + seg.x1) / 2;
    ctx.save();
    ctx.scale(1, dir);
    var p = new Path2D();
    var kind = r();
    if (next && next.x0 - seg.x1 < 0.55 * U && kind < 0.42) {
      // arka į kaimyninį brūkšnį
      var nx = (next.x0 + next.x1) / 2, nw = next.x1 - next.x0;
      var sw = Math.max(Math.min(w, nw) * 0.92, 0.05 * U);
      var dd = depth * (0.82 + 0.18 * r());
      p.moveTo(cx, -1); p.lineTo(cx, dd * 0.25);
      p.bezierCurveTo(cx, dd * 1.05, nx, dd * 1.05, nx, dd * 0.25);
      p.lineTo(nx, -1);
      ctx.lineWidth = sw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.stroke(p);
      ctx.restore();
      return 2; // kaimynas jau panaudotas
    }
    var L = depth * (0.55 + 0.45 * r());
    var tilt = (r() - 0.5) * 0.5 * U * (kind > 0.8 ? 1 : 0);
    var bw = Math.max(w, 0.05 * U);
    if (bw > 0.34 * U) {
      // platus pjūvis: du lygiagretūs siūlai
      var a = seg.x0 + bw * 0.22, b = seg.x1 - bw * 0.22, sw2 = Math.max(bw * 0.24, 0.05 * U);
      ctx.lineWidth = sw2; ctx.lineCap = 'round';
      ctx.fillRect(seg.x0, -1, bw, Math.min(L * 0.28, 0.12 * U) + 1);
      [a, b].forEach(function (x, k) {
        var q = new Path2D(); q.moveTo(x, 0); q.lineTo(x, L * (k ? 0.78 : 1) - sw2 / 2); ctx.stroke(q);
      });
    } else {
      ctx.lineWidth = bw; ctx.lineCap = 'round';
      p.moveTo(cx, -1); p.lineTo(cx, L * 0.45);
      p.quadraticCurveTo(cx, L * 0.8, cx + tilt, L - bw / 2);
      ctx.stroke(p);
    }
    ctx.restore();
    return 1;
  }

  function dilate(src, rad, color) {
    var out = cv(src.width, src.height), o = out.getContext('2d');
    var steps = Math.max(16, Math.ceil(rad * 2.2));
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      o.drawImage(src, Math.cos(a) * rad, Math.sin(a) * rad);
    }
    o.drawImage(src, 0, 0);
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = color; o.fillRect(0, 0, out.width, out.height);
    return out;
  }

  // Tik kontūras: išplėsta forma minus pati forma
  function outline(shape, lw, color) {
    var ring = dilate(shape, lw, color), g = ring.getContext('2d');
    g.globalCompositeOperation = 'destination-out';
    var inner = dilate(shape, 0.0001, '#000');
    g.drawImage(inner, 0, 0);
    return ring;
  }

  function build(text, opts) {
    opts = opts || {};
    text = String(text || '').toUpperCase();
    if (!text.trim()) return null;
    var U = opts.size || 220;                 // raidės aukštis pikseliais
    var lineW = (opts.lineW || 0.038) * U;    // kontūro storis
    var seed = opts.seed != null ? opts.seed : hashText(text);
    var r = rng(seed * 31 + 7);
    var spacing = (opts.spacing == null ? 0.11 : opts.spacing) * U;   // tarpas tarp raidžių

    var m = cv(10, 10).getContext('2d');
    m.font = U + 'px "' + FONT + '"';
    var chars = Array.from(text), ws = chars.map(function (ch) { return m.measureText(ch).width; });
    var asc = m.measureText('H').actualBoundingBoxAscent || 0.72 * U;
    var tw = ws.reduce(function (a, b) { return a + b; }, 0) + spacing * (chars.length - 1);
    var PAD = Math.ceil(0.35 * U + lineW * 2);
    var mask = cv(tw + 2 * PAD, asc * 1.3 + 2 * PAD), mx = mask.getContext('2d');
    mx.font = m.font; mx.fillStyle = '#fff'; mx.textBaseline = 'alphabetic';
    var base = PAD + asc, x = PAD;
    chars.forEach(function (ch, i) { mx.fillText(ch, x, base); x += ws[i] + spacing; });

    var top = PAD, cut = Math.round(top + asc * (opts.cut || 0.5));
    var G = Math.round(asc * (opts.gap || 1.15));     // juostos aukštis
    var spacer = 0.2;                                 // tuščias tarpas juostos viduryje
    var depth = G * (1 - spacer) / 2;

    var W = mask.width, H = mask.height + G;
    var shape = cv(W, H), s = shape.getContext('2d');
    s.drawImage(mask, 0, 0, W, cut, 0, 0, W, cut);
    s.drawImage(mask, 0, cut, W, mask.height - cut, 0, cut + G, W, mask.height - cut);
    s.fillStyle = '#fff'; s.strokeStyle = '#fff';

    var minW = Math.max(2, 0.03 * U);
    var tSeg = runs(mask, cut - 1, minW), bSeg = runs(mask, cut, minW);
    [[tSeg, cut, 1], [bSeg, cut + G, -1]].forEach(function (cfg) {
      var segs = cfg[0], y = cfg[1], dir = cfg[2];
      for (var i = 0; i < segs.length;) {
        s.save(); s.translate(0, y);
        var used = extend(s, segs[i], segs[i + 1], depth, dir, r, U);
        s.restore();
        i += used;
      }
    });
    // juostos kraštuose niekas neturi išlįsti už ribų
    s.clearRect(0, cut + depth + 0.5 * lineW, W, Math.max(0, G - 2 * depth - lineW));

    if (opts.shapeOnly) return { shape: shape, W: W, H: H, bandTop: cut, bandBot: cut + G, U: U };
    var art = outline(shape, lineW, opts.color || '#fff');
    return { art: art, shape: shape, W: W, H: H, bandTop: cut, bandBot: cut + G, U: U, asc: asc, PAD: PAD };
  }

  /* BENDRA dydžio taisyklė (parduotuvės peržiūra, siuvėjo failai, Printful):
     visas siuvinys su linija telpa į 100 mm pločio ir 60 mm aukščio plotą. Tarpai tarp raidžių
     visur skaičiuojami pagal standartinę 1,3 mm liniją, kad šifras visur būtų toks pats.
     Grąžina: spacing, widthMM (formos plotis be linijos), lineW (linijos storis raidės aukščio dalimis),
     modelMM (viso modelio su paraštėmis plotis mm), outW / outH (siuvinio dydis su linija). */
  var FIT = { maxW: 100, maxH: 60, line: 1.3 };
  function inkBox(c) {
    var W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (d[4 * (y * W + x) + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function fit(text, seed, lineMM) {
    lineMM = lineMM || FIT.line;
    var sp = 0.11, S, b;
    function width(line) { return Math.min(FIT.maxW - 0.5 - line, (FIT.maxH - 0.5 - line) * b.w / b.h); }
    for (var i = 0; i < 4; i++) {
      S = build(text, { size: 200, seed: seed, spacing: sp, shapeOnly: true });
      b = S && inkBox(S.shape);
      if (!b) return null;
      if (i === 3) break;
      var next = Math.min(0.3, Math.max(0.11, Math.round((FIT.line + 1) * b.w / (200 * width(FIT.line)) * 1000) / 1000));
      if (next === sp) break;
      sp = next;
    }
    var w = width(lineMM), mm = w / b.w;   // mm viename 200 px brėžinio taške
    return { spacing: sp, widthMM: w, lineW: lineMM / (200 * mm), modelMM: S.W * mm, outW: w + lineMM, outH: b.h * mm + lineMM };
  }

  // Piešia modelį su suglaudimu (fold 0..1) į nurodytą stačiakampį
  function draw(ctx, M, fold, dx, dy, dw) {
    if (!M) return;
    var k = dw / M.W, G = M.bandBot - M.bandTop, vis = G * (1 - fold), hide = (G - vis) / 2;
    var off = hide * k;
    ctx.save();
    ctx.translate(dx, dy + off);
    ctx.scale(k, k);
    ctx.drawImage(M.art, 0, 0, M.W, M.bandTop, 0, 0, M.W, M.bandTop);
    if (vis > 0.5) ctx.drawImage(M.art, 0, M.bandTop + hide, M.W, vis, 0, M.bandTop, M.W, vis);
    ctx.drawImage(M.art, 0, M.bandBot, M.W, M.H - M.bandBot, 0, M.bandTop + vis, M.W, M.H - M.bandBot);
    if (fold > 0.01) {
      var y = M.bandTop + vis / 2, e = 0.3 * M.U * fold;
      var g = ctx.createLinearGradient(0, y - e, 0, y + e);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,' + (0.22 * fold) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, y - e, M.W, 2 * e);
    }
    ctx.restore();
  }

  // Siuvinėjimo failas: permatomas fonas, tik kontūrai, apkarpytas, ~1200 px pločio.
  function exportPNG(text, opts) {
    opts = opts || {};
    var target = opts.width || 1200;
    var probe = build(text, { size: 200, seed: opts.seed, spacing: opts.spacing });
    if (!probe) return Promise.reject(new Error('Nėra teksto'));
    var size = Math.round(200 * target / probe.W);
    var M = build(text, { size: size, seed: opts.seed, spacing: opts.spacing, color: opts.color || '#000000' });
    var c = M.art, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    var x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (var y = 0; y < c.height; y++) for (var x = 0; x < c.width; x++) {
      if (d[4 * (y * c.width + x) + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    var m = 12, out = cv(x1 - x0 + 1 + 2 * m, y1 - y0 + 1 + 2 * m);
    out.getContext('2d').drawImage(c, x0 - m, y0 - m, out.width, out.height, 0, 0, out.width, out.height);
    return new Promise(function (res) { out.toBlob(function (b) { res({ blob: b, canvas: out }); }, 'image/png'); });
  }

  function ready() {
    return (document.fonts && document.fonts.load) ? document.fonts.load('100px "' + FONT + '"', 'KYFRO') : Promise.resolve();
  }

  root.KyfroCipher = { build: build, fit: fit, draw: draw, exportPNG: exportPNG, ready: ready };
})(window);
