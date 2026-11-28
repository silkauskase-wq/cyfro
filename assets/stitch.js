/* Cyfro siuvinėjimo failas (.DST, Tajima) tiesiai iš šifratoriaus.
   Šifro forma -> kontūrai (marching squares) -> atlasinis (satin) dygsnis už kontūro
   su apatiniu (underlay) dygsniu -> DST. 1 vienetas = 0,1 mm.
   API: KyfroStitch.make(text, { widthMM, seed, satinMM }) ->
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

  /* ---------- dygsniai ---------- */
  function make(text, opts) {
    opts = opts || {};
    var widthMM = opts.widthMM || 90;
    var probe = root.KyfroCipher.build(text, { size: 200, seed: opts.seed });
    if (!probe) throw new Error('Nėra teksto');
    // dydis taip, kad formos plotis ≈ widthMM (1 px = 0,1 mm)
    var bb = bbox(probe.shape);
    var size = Math.round(200 * (widthMM * 10) / Math.max(1, bb.w));
    var M = root.KyfroCipher.build(text, { size: size, seed: opts.seed });
    var sh = M.shape, W = sh.width, H = sh.height, data = sh.getContext('2d').getImageData(0, 0, W, H).data;
    var mask = new Uint8Array(W * H);
    for (var i = 0; i < W * H; i++) mask[i] = data[4 * i + 3] > 127 ? 1 : 0;

    var satin = Math.max(opts.satinMM || 1.2, 0.038 * M.U / 10) * 10;  // vienetais (0,1 mm)
    var density = (opts.densityMM || 0.4) * 10;
    var loops = contours(mask, W, H)
      .map(function (l) { return rdp(l, 0.9); })
      .filter(function (l) { return l.length > 3 && perimeter(l) > 30; });

    // tvarka: artimiausias kaimynas
    var stitches = [], cur = [0, 0], first = true, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    var left = loops.slice();
    var seq = [];
    while (left.length) {
      var bi = 0, bj = 0, bd = 1e18;
      for (var li = 0; li < left.length; li++) for (var pj = 0; pj < left[li].length; pj += 4) {
        var d = Math.hypot(left[li][pj][0] - cur[0], left[li][pj][1] - cur[1]);
        if (d < bd) { bd = d; bi = li; bj = pj; }
      }
      var L = left.splice(bi, 1)[0]; L = L.slice(bj).concat(L.slice(0, bj));
      seq.push(L); cur = L[0];
    }

    function push(x, y, f) {
      stitches.push([x, y, f]);
      if (f === STITCH) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
    }
    seq.forEach(function (loop) {
      var pts = resample(loop, density), nn = normals(pts, 2);
      var und = resample(loop, 25), un = normals(und, 1), off = satin / 2;
      // perėjimas: nukirpti ir peršokti
      if (!first) push(0, 0, TRIM);
      push(und[0][0] + un[0][0] * off, und[0][1] + un[0][1] * off, JUMP);
      first = false;
      // apatinis dygsnis per juostos vidurį
      for (var u = 1; u <= und.length; u++) { var k = u % und.length; push(und[k][0] + un[k][0] * off, und[k][1] + un[k][1] * off, STITCH); }
      // atlasinis zigzagas: kontūras (truputį į vidų) <-> išorinis kraštas
      for (var s = 0; s <= pts.length; s++) {
        var q = pts[s % pts.length], n = nn[s % pts.length];
        if (s % 2 === 0) push(q[0] - n[0] * 1, q[1] - n[1] * 1, STITCH);
        else push(q[0] + n[0] * satin, q[1] + n[1] * satin, STITCH);
      }
    });
    push(0, 0, TRIM);
    // centruojam ties (0,0)
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    stitches.forEach(function (s) { if (s[2] !== TRIM) { s[0] -= cx; s[1] -= cy; } });
    var dst = writeDST(stitches, 'CYFRO ' + String(text).toUpperCase().slice(0, 10));
    return { dst: dst, stitches: stitches, widthMM: (maxX - minX) / 10, heightMM: (maxY - minY) / 10, count: stitches.filter(function (s) { return s[2] === STITCH; }).length };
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

  root.KyfroStitch = { make: make, writeDST: writeDST };
})(window);
