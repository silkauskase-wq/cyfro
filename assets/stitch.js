/* Cyfro siuvinėjimo failas (.DST, Tajima) tiesiai iš šifratoriaus.
   Šifro forma -> kontūrai (marching squares) -> atlasinis (satin) dygsnis už kontūro
   su apatiniu (underlay) dygsniu -> DST. 1 vienetas = 0,1 mm.
   API: KyfroStitch.make(text, { widthMM, seed, satinMM, gapMM }) ->
        { dst: Uint8Array, stitches: [[x,y,flag]], widthMM, heightMM, count }
   Reikia cipher.js (KyfroCipher.build). */
(function (root) {
  'use strict';
  var STITCH = 0, JUMP = 1, TRIM = 2, END = 3;

  /* ---------- kontūrai ---------- */
  function contours(mask, W, H) {
    function inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] ? 1 : 0; }
    var next = new Map();
    function key(px, py) { return px * 100003 + py; }  // taškai dvigubomis koordinatėmis
    function add(p, q, cx, cy) {
      // orientuojam taip, kad vidus būtų dešinėje (y žemyn)
      var dx = q[0] - p[0], dy = q[1] - p[1], ex = cx - p[0], ey = cy - p[1];
      if (dx * ey - dy * ex < 0) { var t = p; p = q; q = t; }
      next.set(key(p[0], p[1]), q);
    }
    for (var y = -1; y < H; y++) for (var x = -1; x < W; x++) {
      var a = inside(x, y), b = inside(x + 1, y), c = inside(x + 1, y + 1), d = inside(x, y + 1);
      var k = a * 8 + b * 4 + c * 2 + d;
      if (k === 0 || k === 15) continue;
      var X = 2 * x, Y = 2 * y;
      var T = [X + 1, Y], R = [X + 2, Y + 1], B = [X + 1, Y + 2], L = [X, Y + 1];
      var A = [X, Y], Bc = [X + 2, Y], C = [X + 2, Y + 2], D = [X, Y + 2];
      if (k === 10) { add(L, T, A[0], A[1]); add(R, B, C[0], C[1]); continue; }
      if (k === 5) { add(T, R, Bc[0], Bc[1]); add(B, L, D[0], D[1]); continue; }
      var e = [];
      if (a !== b) e.push(T); if (b !== c) e.push(R); if (c !== d) e.push(B); if (d !== a) e.push(L);
      var ref = a ? A : b ? Bc : c ? C : D;
      add(e[0], e[1], ref[0], ref[1]);
    }
    var loops = [];
    next.forEach(function (q, k0) {
      if (!next.has(k0)) return;
      var loop = [], k = k0, guard = 0;
      while (next.has(k) && guard++ < 1e6) {
        var n = next.get(k); next.delete(k);
        loop.push([n[0] / 2, n[1] / 2]);
        k = key(n[0], n[1]);
      }
      if (loop.length > 8) loops.push(loop);
    });
    return loops;
  }

  function rdp(pts, eps) {
    if (pts.length < 3) return pts;
    var keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    var st = [[0, pts.length - 1]];
    while (st.length) {
      var s = st.pop(), i0 = s[0], i1 = s[1], a = pts[i0], b = pts[i1];
      var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, best = -1, bi = -1;
      for (var i = i0 + 1; i < i1; i++) {
        var d = Math.abs(dx * (pts[i][1] - a[1]) - dy * (pts[i][0] - a[0])) / L;
        if (d > best) { best = d; bi = i; }
      }
      if (best > eps) { keep[bi] = 1; st.push([i0, bi], [bi, i1]); }
    }
    return pts.filter(function (_, i) { return keep[i]; });
  }

  // tolygiai išdėlioti taškai uždaru kontūru kas `step`
  function resample(loop, step) {
    var pts = loop.concat([loop[0]]), out = [], carry = 0;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = carry;
      while (t < L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += step; }
      carry = t - L;
    }
    return out;
  }
  function perimeter(loop) { var p = 0; for (var i = 0; i < loop.length; i++) { var a = loop[i], b = loop[(i + 1) % loop.length]; p += Math.hypot(b[0] - a[0], b[1] - a[1]); } return p; }

  // išorinė normalė (vidus dešinėje -> išorė kairėje), suvidurkinta per kaimynus
  function normals(pts, span) {
    var n = pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = pts[(i - span + n) % n], b = pts[(i + span) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      out.push([dy / L, -dx / L]);
    }
    return out;
  }

  // atviros linijos versijos (be apsisukimo)
  function resampleOpen(line, step) {
    var out = [], carry = 0;
    for (var i = 0; i < line.length - 1; i++) {
      var a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = carry;
      while (t < L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += step; }
      carry = t - L;
    }
    out.push(line[line.length - 1].slice());
    return out;
  }
  function normalsOpen(pts, span) {
    var n = pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - span)], b = pts[Math.min(n - 1, i + span)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      out.push([dy / L, -dx / L]);
    }
    return out;
  }
  function lengthOpen(l) { var p = 0; for (var i = 1; i < l.length; i++) p += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return p; }

  // Kontūrą perkerpa ties lenkimo linijomis: horizontalūs kraštai ties tarpu išmetami,
  // todėl juostų kontūrai lieka atviri ir vizualiai tęsiasi per tarpą.
  function splitAtCuts(loop, cutYs) {
    function onCut(p) { for (var i = 0; i < cutYs.length; i++) if (Math.abs(p[1] - cutYs[i]) < 0.3) return cutYs[i]; return null; }
    var n = loop.length, isCut = [], any = false;
    for (var i = 0; i < n; i++) {
      var a = onCut(loop[i]), b = onCut(loop[(i + 1) % n]);
      isCut.push(a !== null && a === b); if (isCut[i]) any = true;
    }
    if (!any) return [{ pts: loop, closed: true }];
    var start = isCut.indexOf(true), out = [], cur = null;
    for (var k = 1; k <= n; k++) {
      var i = (start + k) % n;
      if (isCut[i]) { if (cur && cur.length > 1) out.push({ pts: cur, closed: false }); cur = null; }
      else { if (!cur) cur = [loop[i]]; cur.push(loop[(i + 1) % n]); }
    }
    if (cur && cur.length > 1) out.push({ pts: cur, closed: false });
    return out;
  }

  // Chaikin glotninimas: nuima pikselių laiptelius, kad atlaso kraštas būtų lygus
  function chaikin(pts, closed, it) {
    for (var r = 0; r < it; r++) {
      var out = [], n = pts.length;
      if (!closed) out.push(pts[0]);
      for (var i = 0; i < (closed ? n : n - 1); i++) {
        var a = pts[i], b = pts[(i + 1) % n];
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      if (!closed) out.push(pts[n - 1]);
      pts = out;
    }
    return pts;
  }

  /* ---------- dygsniai ---------- */
  /* Tarpas tarp raidžių: kuo mažesnis, bet kad gretimų raidžių siūlo linijos nesusilietų
     (linija + ~1 mm laisvos medžiagos). Grąžina dalį nuo raidės aukščio. */
  function spacingFor(text, widthMM, lineMM, seed) {
    var sp = 0.11;
    for (var it = 0; it < 3; it++) {
      var pr = root.KyfroCipher.build(text, { size: 200, seed: seed, spacing: sp });
      if (!pr) return sp;
      var Umm = 200 * widthMM / Math.max(1, bbox(pr.shape).w);
      sp = Math.max(0.11, ((lineMM || 1.6) + 1.0) / Umm);
    }
    return Math.min(sp, 0.3);
  }

  /* ---------- vektorinis failas (SVG) ----------
     Matoma siūlo linija (kontūras aplink raides) kaip užpildytos formos, tikru dydžiu milimetrais.
     Ties lenkimo linijomis – tarpas, kaip ir DST faile. */
  function svg(text, opts) {
    opts = opts || {};
    var widthMM = opts.widthMM || 100, lineMM = opts.lineMM || 1.6;
    var SP = opts.spacing != null ? opts.spacing : spacingFor(text, opts.widthMM || 100, opts.lineMM || opts.satinMM || 1.6, opts.seed);
    var probe = root.KyfroCipher.build(text, { size: 200, seed: opts.seed, spacing: SP });
    if (!probe) throw new Error('Nėra teksto');
    var bb = bbox(probe.shape);
    var SC = 20;  // 1 px = 0,05 mm (dvigubai tiksliau nei DST)
    var size = Math.round(200 * (widthMM * SC) / Math.max(1, bb.w));
    var M = root.KyfroCipher.build(text, { size: size, seed: opts.seed, spacing: SP });
    var sh = M.shape, W = sh.width, H = sh.height, data = sh.getContext('2d').getImageData(0, 0, W, H).data;
    var S = new Uint8Array(W * H), i;
    for (i = 0; i < W * H; i++) S[i] = data[4 * i + 3] > 127 ? 1 : 0;
    // smulkūs formos trupiniai (< 1 mm²) išmetami – siūlu jų neišsiuvinėsi
    var lab = new Int32Array(W * H), stack = [];
    for (i = 0; i < W * H; i++) if (S[i] && !lab[i]) {
      var comp = [i]; lab[i] = 1; stack.push(i);
      while (stack.length) { var k = stack.pop(), x = k % W, y = (k - x) / W;
        [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(function (q) { if (q[0] >= 0 && q[0] < W && q[1] >= 0 && q[1] < H) { var j = q[1] * W + q[0]; if (S[j] && !lab[j]) { lab[j] = 1; stack.push(j); comp.push(j); } } }); }
      if (comp.length < SC * SC) comp.forEach(function (j) { S[j] = 0; });
    }
    // siūlo linija = formos kontūras į išorę lineMM storio (atstumo transformacija)
    // tikslus euklidinis atstumas (Felzenszwalb), kad lenkimai būtų apvalūs, ne kampuoti
    var INF = 1e20, D = new Float64Array(W * H), x, y;
    function edt1(f, n) {
      var d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), k = 0, q, s2;
      v[0] = 0; z[0] = -INF; z[1] = INF;
      for (q = 1; q < n; q++) {
        do { var r = v[k]; s2 = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); } while (s2 <= z[k] && --k >= 0);
        k++; v[k] = q; z[k] = s2; z[k + 1] = INF;
      }
      for (k = 0, q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
      return d;
    }
    var col = new Float64Array(H), row = new Float64Array(W), r1;
    function edt2(T, inside) {
      for (i = 0; i < W * H; i++) T[i] = (S[i] ? !inside : inside) ? 0 : INF;
      for (x = 0; x < W; x++) { for (y = 0; y < H; y++) col[y] = T[y * W + x]; r1 = edt1(col, H); for (y = 0; y < H; y++) T[y * W + x] = r1[y]; }
      for (y = 0; y < H; y++) { for (x = 0; x < W; x++) row[x] = T[y * W + x]; r1 = edt1(row, W); for (x = 0; x < W; x++) T[y * W + x] = r1[x]; }
    }
    var Din = new Float64Array(W * H);
    edt2(D, false);   // atstumas nuo formos (išorėje)
    edt2(Din, true);  // atstumas iki krašto (viduje)
    // linija centruota ant raidės krašto: pusė į išorę, pusė į vidų
    var mask = new Uint8Array(W * H), h2 = (lineMM * SC / 2) * (lineMM * SC / 2);
    for (i = 0; i < W * H; i++) mask[i] = (S[i] ? Din[i] <= h2 : D[i] <= h2) ? 1 : 0;
    var gap = Math.max(0, (opts.gapMM == null ? 1 : opts.gapMM) * SC);
    if (gap > 0) [M.bandTop, M.bandBot].forEach(function (yc) {
      var r0 = Math.max(0, Math.round(yc - gap / 2)), r1 = Math.min(H, Math.round(yc + gap / 2));
      for (var yy = r0; yy < r1; yy++) mask.fill(0, yy * W, yy * W + W);
    });
    var loops = contours(mask, W, H).map(function (l) { return rdp(chaikin(l, true, 3), 0.5); })
      .filter(function (l) {
        if (l.length < 3 || perimeter(l) < 12) return false;
        var A = 0; for (var i = 0; i < l.length; i++) { var p = l[i], q = l[(i + 1) % l.length]; A += p[0] * q[1] - q[0] * p[1]; }
        return Math.abs(A) / perimeter(l) > 6;   // išmetami ploni likučiai (< ~0,6 mm storio), kurių siūlu neišsiuvinėsi
      });
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    loops.forEach(function (l) { l.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); });
    var f = function (v) { return (v / SC).toFixed(2).replace(/\.?0+$/, ''); };
    var d = loops.map(function (l) { return 'M' + l.map(function (p) { return f(p[0] - x0) + ' ' + f(p[1] - y0); }).join('L') + 'Z'; }).join('');
    var wmm = (x1 - x0) / SC, hmm = (y1 - y0) / SC;
    var out = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + wmm.toFixed(2) + 'mm" height="' + hmm.toFixed(2) + 'mm" viewBox="0 0 ' + wmm.toFixed(2) + ' ' + hmm.toFixed(2) + '">\n' +
      '<!-- CYFRO sifras: ' + String(text).replace(/--/g, '- -').replace(/[<>&]/g, '') + ' | ' + wmm.toFixed(1) + ' x ' + hmm.toFixed(1) + ' mm | linija ' + lineMM + ' mm | lenkimo tarpai ' + (gap / SC) + ' mm -->\n' +
      '<path fill="#000000" fill-rule="evenodd" d="' + d + '"/>\n</svg>\n';
    return { svg: out, widthMM: wmm, heightMM: hmm };
  }

  function make(text, opts) {
    opts = opts || {};
    var widthMM = opts.widthMM || 100;
    var SP = opts.spacing != null ? opts.spacing : spacingFor(text, opts.widthMM || 100, opts.lineMM || opts.satinMM || 1.6, opts.seed);
    var probe = root.KyfroCipher.build(text, { size: 200, seed: opts.seed, spacing: SP });
    if (!probe) throw new Error('Nėra teksto');
    // dydis taip, kad formos plotis ≈ widthMM (1 px = 0,1 mm)
    var bb = bbox(probe.shape);
    var size = Math.round(200 * (widthMM * 10) / Math.max(1, bb.w));
    var M = root.KyfroCipher.build(text, { size: size, seed: opts.seed, spacing: SP });
    var sh = M.shape, W = sh.width, H = sh.height, data = sh.getContext('2d').getImageData(0, 0, W, H).data;
    var mask = new Uint8Array(W * H);
    for (var i = 0; i < W * H; i++) mask[i] = data[4 * i + 3] > 127 ? 1 : 0;

    // Lenkimo linijos: 4 juostos (viršutinis tekstas | hieroglifas | hieroglifas | apatinis tekstas).
    // Ties juostų sandūra paliekamas tarpas be dygsnių, kad medžiaga lankstytųsi.
    var gap = Math.max(0, (opts.gapMM == null ? 1 : opts.gapMM) * 10), cutYs = [], bands = [];
    if (gap > 0) {
      [M.bandTop, M.bandBot].forEach(function (yc) {
        var r0 = Math.max(0, Math.round(yc - gap / 2)), r1 = Math.min(H, Math.round(yc + gap / 2));
        for (var yy = r0; yy < r1; yy++) mask.fill(0, yy * W, yy * W + W);
        cutYs.push(r0 - 0.5, r1 - 0.5); bands.push([r0 - 0.5, r1 - 0.5]);
      });
    }
    // atlaso kraštas negali įlįsti į lenkimo tarpą
    function clampY(yBase, y) {
      for (var b = 0; b < bands.length; b++) {
        var g0 = bands[b][0], g1 = bands[b][1];
        if (yBase <= g0 && y > g0) return g0;
        if (yBase >= g1 && y < g1) return g1;
      }
      return y;
    }

    var satin = Math.max(opts.satinMM || 1.6, 0.038 * M.U / 10) * 10;  // vienetais (0,1 mm)
    var density = (opts.densityMM || 0.3) * 10;   // tankus atlasas: dygsnis kas 0,3 mm
    var pieces = [];
    contours(mask, W, H).forEach(function (l) {
      splitAtCuts(l, cutYs).forEach(function (pc) {
        if (pc.closed) { var c = rdp(chaikin(pc.pts, true, 3), 1.2); if (c.length > 3 && perimeter(c) > 30) pieces.push({ closed: true, pts: resample(c, density), und: resample(c, 25) }); }
        else { var o = rdp(chaikin(pc.pts, false, 3), 1.2); if (o.length > 1 && lengthOpen(o) > 8) pieces.push({ closed: false, pts: resampleOpen(o, density), und: resampleOpen(o, 25) }); }
      });
    });
    pieces.forEach(function (pc) {
      var sp2 = Math.max(2, Math.round(8 / density));  // normalė vidurkinama per ~1,6 mm
      if (pc.closed) { pc.nn = normals(pc.pts, sp2); pc.un = normals(pc.und, 1); }
      else { pc.nn = normalsOpen(pc.pts, sp2); pc.un = normalsOpen(pc.und, 1); }
    });

    // tvarka: artimiausias kaimynas
    var stitches = [], cur = [0, 0], first = true, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    var left = pieces.slice();
    var seq = [];
    function rot(a, j) { return a.slice(j).concat(a.slice(0, j)); }
    while (left.length) {
      var bi = 0, bj = 0, bd = 1e18, brev = false;
      for (var li = 0; li < left.length; li++) {
        var P = left[li];
        if (P.closed) {
          for (var pj = 0; pj < P.und.length; pj++) { var d = Math.hypot(P.und[pj][0] - cur[0], P.und[pj][1] - cur[1]); if (d < bd) { bd = d; bi = li; bj = pj; brev = false; } }
        } else {
          var e0 = P.und[0], e1 = P.und[P.und.length - 1];
          var d0 = Math.hypot(e0[0] - cur[0], e0[1] - cur[1]), d1 = Math.hypot(e1[0] - cur[0], e1[1] - cur[1]);
          if (d0 < bd) { bd = d0; bi = li; bj = 0; brev = false; }
          if (d1 < bd) { bd = d1; bi = li; bj = 0; brev = true; }
        }
      }
      var Q = left.splice(bi, 1)[0];
      if (Q.closed && bj) {
        var f = bj / Q.und.length, pk = Math.round(f * Q.pts.length) % Q.pts.length;
        Q = { closed: true, und: rot(Q.und, bj), un: rot(Q.un, bj), pts: rot(Q.pts, pk), nn: rot(Q.nn, pk) };
      }
      if (!Q.closed && brev) {
        // apsukus kryptį normalės išlieka tos pačios (išorė lieka išore)
        Q = { closed: false, und: Q.und.slice().reverse(), un: Q.un.slice().reverse(), pts: Q.pts.slice().reverse(), nn: Q.nn.slice().reverse() };
      }
      seq.push(Q); cur = Q.closed ? Q.und[0] : Q.pts[0];
    }

    function push(x, y, f) {
      stitches.push([x, y, f]);
      if (f === STITCH) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
    }
    seq.forEach(function (P) {
      var pts = P.pts, nn = P.nn, und = P.und, un = P.un, off = 0, zz = satin >= 14;
      function sp(q, n, d) { return [q[0] + n[0] * d, clampY(q[1], q[1] + n[1] * d)]; }
      // perėjimas: nukirpti ir peršokti
      if (!first) push(0, 0, TRIM);
      var s0 = sp(und[0], un[0], off); push(s0[0], s0[1], JUMP);
      first = false;
      if (P.closed) {
        // apatinis dygsnis per juostos vidurį
        for (var u = 1; u <= und.length; u++) { var k = u % und.length, a = sp(und[k], un[k], off); push(a[0], a[1], STITCH); }
        // zigzag pagrindas (pakelia atlasą, kad būtų standus ir iškilus)
        if (zz) for (var z0 = 0; z0 <= und.length * 2; z0++) { var kz = (z0 >> 1) % und.length, zp = sp(und[kz], un[kz], z0 % 2 ? satin * 0.35 : -satin * 0.35); push(zp[0], zp[1], STITCH); }
        // atlasinis zigzagas: kontūras (truputį į vidų) <-> išorinis kraštas
        for (var s = 0; s <= pts.length; s++) {
          var q = pts[s % pts.length], n = nn[s % pts.length], z = s % 2 === 0 ? sp(q, n, -satin / 2) : sp(q, n, satin / 2);
          push(z[0], z[1], STITCH);
        }
      } else {
        // atvira linija: apatinis dygsnis pirmyn, atlasas atgal (baigiasi ten, kur prasidėjo)
        for (var u2 = 1; u2 < und.length; u2++) { var b = sp(und[u2], un[u2], off); push(b[0], b[1], STITCH); }
        var back = true;
        if (zz) { for (var z1 = (und.length - 1) * 2 + 1; z1 >= 0; z1--) { var kk = z1 >> 1, zq = sp(und[kk], un[kk], z1 % 2 ? satin * 0.35 : -satin * 0.35); push(zq[0], zq[1], STITCH); } back = false; }
        for (var t = 0; t < pts.length; t++) {
          var s2 = back ? pts.length - 1 - t : t;
          var z2 = t % 2 === 0 ? sp(pts[s2], nn[s2], -satin / 2) : sp(pts[s2], nn[s2], satin / 2);
          push(z2[0], z2[1], STITCH);
        }
      }
    });
    push(0, 0, TRIM);
    // centruojam ties (0,0)
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    stitches.forEach(function (s) { if (s[2] !== TRIM) { s[0] -= cx; s[1] -= cy; } });
    var gapsMM = bands.map(function (g) { return [(g[0] - cy) / 10, (g[1] - cy) / 10]; });
    var dst = writeDST(stitches, 'CYFRO ' + String(text).toUpperCase().slice(0, 10));
    return { dst: dst, stitches: stitches, widthMM: (maxX - minX) / 10, heightMM: (maxY - minY) / 10, count: stitches.filter(function (s) { return s[2] === STITCH; }).length, gapsMM: gapsMM };
  }

  function bbox(c) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, x0 = c.width, x1 = -1;
    for (var y = 0; y < c.height; y++) for (var x = 0; x < c.width; x++) if (d[4 * (y * c.width + x) + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    return { w: x1 - x0 + 1 };
  }

  /* ---------- DST rašymas (kaip pyembroidery) ---------- */
  function rec(x, y, flag) {
    y = -y;
    var b0 = 0, b1 = 0, b2 = 0;
    if (flag === END) return [0, 0, 0xF3];
    if (flag === JUMP) b2 |= 0x80;
    b2 |= 0x03;
    if (x > 40) { b2 |= 4; x -= 81; } if (x < -40) { b2 |= 8; x += 81; }
    if (x > 13) { b1 |= 4; x -= 27; } if (x < -13) { b1 |= 8; x += 27; }
    if (x > 4) { b0 |= 4; x -= 9; } if (x < -4) { b0 |= 8; x += 9; }
    if (x > 1) { b1 |= 1; x -= 3; } if (x < -1) { b1 |= 2; x += 3; }
    if (x > 0) { b0 |= 1; x -= 1; } if (x < 0) { b0 |= 2; x += 1; }
    if (y > 40) { b2 |= 32; y -= 81; } if (y < -40) { b2 |= 16; y += 81; }
    if (y > 13) { b1 |= 32; y -= 27; } if (y < -13) { b1 |= 16; y += 27; }
    if (y > 4) { b0 |= 32; y -= 9; } if (y < -4) { b0 |= 16; y += 9; }
    if (y > 1) { b1 |= 128; y -= 3; } if (y < -1) { b1 |= 64; y += 3; }
    if (y > 0) { b0 |= 128; y -= 1; } if (y < 0) { b0 |= 64; y += 1; }
    if (x !== 0 || y !== 0) throw new Error('DST žingsnis per didelis');
    return [b0, b1, b2];
  }
  function writeDST(st, name) {
    var recs = [], xx = 0, yy = 0, count = 0, minX = 0, minY = 0, maxX = 0, maxY = 0;
    function move(tx, ty, flag) {
      // ilgus judesius skaidom į ≤12,1 mm šuolius / dygsnius
      var dx = Math.round(tx) - xx, dy = Math.round(ty) - yy;
      var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 121));
      var px = xx, py = yy;
      for (var i = 1; i <= n; i++) {
        var nx = xx + Math.round(dx * i / n), ny = yy + Math.round(dy * i / n);
        recs.push(rec(nx - px, ny - py, flag)); count++; px = nx; py = ny;
      }
      xx = px; yy = py;
      if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (yy < minY) minY = yy; if (yy > maxY) maxY = yy;
    }
    st.forEach(function (s) {
      if (s[2] === TRIM) { recs.push(rec(2, 2, JUMP), rec(-4, -4, JUMP), rec(2, 2, JUMP)); count += 3; }
      else move(s[0], s[1], s[2] === JUMP ? JUMP : STITCH);
    });
    recs.push(rec(0, 0, END)); count++;
    function pad(n, w) { n = String(n); while (n.length < w) n = ' ' + n; return n; }
    var head = 'LA:' + (name + '                ').slice(0, 16) + '\r' +
      'ST:' + pad(count, 7) + '\r' + 'CO:' + pad(0, 3) + '\r' +
      '+X:' + pad(Math.abs(maxX), 5) + '\r' + '-X:' + pad(Math.abs(minX), 5) + '\r' +
      // DST Y ašis aukštyn: +Y = viršus (mūsų minY)
      '+Y:' + pad(Math.abs(minY), 5) + '\r' + '-Y:' + pad(Math.abs(maxY), 5) + '\r' +
      'AX:' + (xx >= 0 ? '+' : '-') + pad(Math.abs(xx), 5) + '\r' + 'AY:' + (-yy >= 0 ? '+' : '-') + pad(Math.abs(yy), 5) + '\r' +
      'MX:+' + pad(0, 5) + '\r' + 'MY:+' + pad(0, 5) + '\r' + 'PD:******\r';
    var out = new Uint8Array(512 + recs.length * 3), i;
    for (i = 0; i < 512; i++) out[i] = 0x20;
    for (i = 0; i < head.length; i++) out[i] = head.charCodeAt(i) & 0xFF;
    out[head.length] = 0x1A;
    recs.forEach(function (r, j) { out[512 + 3 * j] = r[0]; out[513 + 3 * j] = r[1]; out[514 + 3 * j] = r[2]; });
    return out;
  }

  root.KyfroStitch = { make: make, writeDST: writeDST, svg: svg, spacingFor: spacingFor };
})(window);
