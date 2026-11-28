/* CYFRÔ partnerių sekimas.
   Nuoroda: https://<svetainė>/?ref=KODAS (arba /custom?ref=KODAS).
   Kodas išsaugomas 30 dienų (paskutinis paspaustas laimi) ir siunčiamas kartu su užsakymu
   (shop.js -> /api/create-payment, laukas `ref`). Serveris priskiria užsakymą partneriui. */
(function () {
  'use strict';
  var KEY = 'cyfro-ref', DAYS = 30;
  function clean(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24); }
  try {
    var m = /[?&]ref=([^&#]+)/i.exec(location.search);
    if (m) {
      var code = clean(decodeURIComponent(m[1]));
      if (code) localStorage.setItem(KEY, JSON.stringify({ code: code, ts: Date.now() }));
      try { var u = new URL(location.href); u.searchParams.delete('ref'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {}
    }
  } catch (e) {}
  window.cyfroRef = function () {
    try {
      var r = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!r || !r.code) return '';
      if (Date.now() - r.ts > DAYS * 864e5) { localStorage.removeItem(KEY); return ''; }
      return clean(r.code);
    } catch (e) { return ''; }
  };
})();
