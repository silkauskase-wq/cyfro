/* CYFRÔ — pagrindinio puslapio dekoracijos. Nekeičia krepšelio, kainų, apmokėjimo ar prekių duomenų.
   Viskas apgaubta try/catch, kad klaida čia niekada nesugadintų parduotuvės. */
(function(){
  'use strict';
  var reduce = false;
  try{ reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  var CH = '01ABCDEF#%<>/\\_=+*';
  var HX = '0123456789ABCDEF01';
  function rnd(n){ return Math.floor(Math.random() * n); }
  function pad(n, l){ n = String(n); while(n.length < (l || 2)) n = '0' + n; return n; }

  var timers = new WeakMap();
  function scramble(el, finalText, ms, done){
    if(!el) return;
    if(reduce){ el.textContent = finalText; if(done) done(); return; }
    var t0 = performance.now(), len = finalText.length;
    var prev = timers.get(el); if(prev) cancelAnimationFrame(prev);
    function frame(now){
      var p = Math.min(1, (now - t0) / (ms || 700)), fixed = Math.floor(p * len), out = '';
      for(var i = 0; i < len; i++){ var c = finalText.charAt(i); out += (i < fixed || c === ' ') ? c : CH.charAt(rnd(CH.length)); }
      el.textContent = out;
      if(p < 1) timers.set(el, requestAnimationFrame(frame)); else { el.textContent = finalText; if(done) done(); }
    }
    timers.set(el, requestAnimationFrame(frame));
  }
  function hexOf(s, n){ var o = []; for(var i = 0; i < Math.min(n, s.length); i++) o.push(s.charCodeAt(i).toString(16).toUpperCase()); return o.join(' '); }
  function hash4(s){ var h = 2166136261; for(var i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0).toString(16).toUpperCase() + '0000').slice(0, 4); }

  /* ---------- krentantis kodas ---------- */
  function initRain(){
    var cv = document.getElementById('rain'); if(!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), hero = cv.parentNode;
    var small = window.innerWidth < 700, size = small ? 11 : 12, gap = small ? 22 : 17;
    var cols = [], W = 0, H = 0, running = false, last = 0, vis = true;
    function resize(){
      W = hero.clientWidth; H = hero.clientHeight; cv.width = W; cv.height = H;
      ctx.font = size + 'px "JetBrains Mono", monospace';
      var n = Math.ceil(W / gap); cols = [];
      for(var i = 0; i < n; i++) cols.push({ y: -rnd(H), v: .6 + Math.random() * 1.1 });
      ctx.clearRect(0, 0, W, H);
    }
    function step(now){
      if(!running) return;
      requestAnimationFrame(step);
      if(now - last < 55) return; last = now;
      ctx.fillStyle = 'rgba(5,5,5,.14)'; ctx.fillRect(0, 0, W, H);
      for(var i = 0; i < cols.length; i++){
        var c = cols[i];
        ctx.fillStyle = Math.random() > .93 ? 'rgba(200,255,120,.95)' : 'rgba(156,255,61,' + (.25 + Math.random() * .3) + ')';
        ctx.fillText(HX.charAt(rnd(HX.length)), i * gap, c.y);
        c.y += size * c.v;
        if(c.y > H + 40 && Math.random() > .975){ c.y = -10; c.v = .6 + Math.random() * 1.1; }
      }
    }
    function start(){ if(running || reduce || !vis || document.hidden) return; running = true; requestAnimationFrame(step); }
    function stop(){ running = false; }
    resize();
    if(reduce){ ctx.fillStyle = 'rgba(156,255,61,.35)'; for(var k = 0; k < cols.length * 6; k++) ctx.fillText(HX.charAt(rnd(HX.length)), rnd(cols.length) * gap, rnd(H)); return; }
    var rt; window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(function(){ stop(); resize(); start(); }, 200); });
    document.addEventListener('visibilitychange', function(){ document.hidden ? stop() : start(); });
    if('IntersectionObserver' in window) new IntersectionObserver(function(en){ vis = en[0].isIntersecting; vis ? start() : stop(); }).observe(hero);
    start();
  }

  /* ---------- hero: boot seka, šūkis, laikrodis ---------- */
  function initHero(){
    var hero = document.querySelector('.k-hero'); if(!hero) return;
    var tag = document.getElementById('heroTag'), boot = document.querySelectorAll('.boot li'), h1 = hero.querySelector('h1');
    if(tag && tag.getAttribute('data-final')) scramble(tag.querySelector('.t'), tag.getAttribute('data-final'), 1100);
    var d = reduce ? 0 : 1000;
    for(var i = 0; i < boot.length; i++){
      (function(li, idx){ setTimeout(function(){ li.classList.add('on'); var s = li.querySelector('.s'); if(s && s.getAttribute('data-final')) scramble(s, s.getAttribute('data-final'), 600); }, d + idx * 650); })(boot[i], i);
    }
    if(!reduce){
      hero.classList.add('scan');
      if(h1){
        setTimeout(function(){ h1.classList.add('glitch'); setTimeout(function(){ h1.classList.remove('glitch'); }, 180); }, 900);
        h1.addEventListener('mouseenter', function(){ h1.classList.add('glitch'); setTimeout(function(){ h1.classList.remove('glitch'); }, 220); });
      }
    }
    var clock = document.getElementById('clock'), sess = document.getElementById('sess');
    if(sess) sess.textContent = '0x' + hash4(String(Date.now()) + Math.random());
    function tick(){ if(!clock) return; var n = new Date(); clock.textContent = 'UTC ' + pad(n.getUTCHours()) + ':' + pad(n.getUTCMinutes()) + ':' + pad(n.getUTCSeconds()); }
    tick(); setInterval(function(){ if(!document.hidden) tick(); }, 1000);
  }

  /* ---------- manifestas ---------- */
  function initManifesto(){
    var lines = document.querySelectorAll('.mf-line'); if(!lines.length) return;
    if(!('IntersectionObserver' in window) || reduce){ for(var i = 0; i < lines.length; i++) lines[i].classList.add('in'); return; }
    var io = new IntersectionObserver(function(en){
      en.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); var n = e.target.querySelector('.n'); if(n) scramble(n, n.getAttribute('data-final') || n.textContent, 500); io.unobserve(e.target); } });
    }, { threshold: .6, rootMargin: '0px 0px -10% 0px' });
    for(var j = 0; j < lines.length; j++) io.observe(lines[j]);
  }

  /* ---------- prekių kortelės -> „užšifruoti failai“ ---------- */
  function decorate(card, idx, total){
    if(card.getAttribute('data-k')) return;
    var media = card.querySelector('.card-media'), h3 = card.querySelector('h3'); if(!media || !h3) return;
    card.setAttribute('data-k', '1');
    var word = String(h3.textContent || 'FAILAS').trim(), id = 'CYF-' + hash4(word);
    var bar = document.createElement('div'); bar.className = 'file-bar'; bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span>FAILAS ' + pad(idx + 1) + '/' + pad(total) + '</span><span class="st">UŽŠIFRUOTA</span>';
    media.appendChild(bar);
    var st = bar.querySelector('.st');
    var row = document.createElement('div'); row.className = 'decrypt-row';
    var ids = document.createElement('div'); ids.className = 'ids';
    var b = document.createElement('b'); b.textContent = id + ' // UŽŠIFRUOTA';
    var hx = document.createElement('span'); hx.textContent = 'KODAS ' + hexOf(word.toUpperCase(), 6);
    ids.appendChild(b); ids.appendChild(hx);
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'decrypt-btn'; btn.textContent = 'IŠŠIFRUOTI'; btn.setAttribute('aria-pressed', 'false');
    row.appendChild(ids); row.appendChild(btn);
    card.insertBefore(row, media.nextSibling);
    function sync(){
      var on = media.classList.contains('show-alt');
      card.classList.toggle('is-decrypted', on); btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'UŽŠIFRUOTI' : 'IŠŠIFRUOTI';
      if(on){ st.textContent = 'IŠŠIFRUOTA'; scramble(b, id + ' // ŽINUTĖ: ' + word.toUpperCase(), 650); }
      else { st.textContent = 'UŽŠIFRUOTA'; scramble(b, id + ' // UŽŠIFRUOTA', 450); }
    }
    btn.addEventListener('click', function(ev){ ev.stopPropagation(); media.classList.toggle('show-alt'); });
    new MutationObserver(function(){ var on = media.classList.contains('show-alt'); if(on !== card.classList.contains('is-decrypted')) sync(); }).observe(media, { attributes: true, attributeFilter: ['class'] });
  }
  function initArchive(){
    var grid = document.getElementById('product-grid'); if(!grid) return;
    var counter = document.querySelectorAll('[data-k-count]');
    function run(){ try{
      var cards = grid.querySelectorAll(':scope > .card');
      for(var i = 0; i < cards.length; i++) decorate(cards[i], i, cards.length);
      for(var j = 0; j < counter.length; j++) counter[j].textContent = pad(cards.length);
    }catch(e){} }
    new MutationObserver(run).observe(grid, { childList: true }); run();
  }

  /* ---------- terminalas: gyvas Kyfro šifras ---------- */
  function initTerm(){
    var cv = document.getElementById('termCanvas'); if(!cv || !window.KyfroCipher) return;
    var x = cv.getContext('2d'), words = ['MYLIU', 'CYFRÔ', 'LABAS', 'TĖTI'], wi = 0, M = null, lastP = 0, t0 = performance.now(), run = true;
    var inEl = document.getElementById('termIn'), outEl = document.getElementById('termOut'), stEl = document.getElementById('termState');
    function rebuild(){
      var w = words[wi]; M = KyfroCipher.build(w, { size: 200, color: '#9cff3d' });
      if(inEl) scramble(inEl, w, 500);
      if(outEl) outEl.textContent = hexOf(w, 6) + ' → ▚▞▚▞';
    }
    function fit(){ var r = Math.min(2, window.devicePixelRatio || 1); cv.width = cv.clientWidth * r; cv.height = cv.clientHeight * r; }
    function frame(now){
      paint(now);
      if(run) requestAnimationFrame(frame);
    }
    function paint(now){
      var p = ((now - t0) / 5200) % 1, f = reduce ? (p < .5 ? 0 : 1) : Math.min(1, Math.max(0, 1.25 * (.5 - .5 * Math.cos(p * 2 * Math.PI)) - .05));
      if(p < lastP){ wi = (wi + 1) % words.length; rebuild(); } lastP = p;
      if(stEl) stEl.textContent = f > .95 ? 'iššifruota' : 'užšifruota';
      var W = cv.width, H = cv.height; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      if(M){ var dw = Math.min(W * .7, H * .9 * M.W / M.H), dh = dw * M.H / M.W; KyfroCipher.draw(x, M, f, (W - dw) / 2, (H - dh) / 2, dw); }
    }
    KyfroCipher.ready().then(function(){ fit(); rebuild(); requestAnimationFrame(frame); });
    window.addEventListener('resize', function(){ fit(); paint(performance.now()); });
    if('IntersectionObserver' in window) new IntersectionObserver(function(e){ var v = e[0].isIntersecting; if(v && !run){ run = true; requestAnimationFrame(frame); } run = v; }).observe(cv);
  }

  function initNav(){
    var links = document.querySelectorAll('.k-nav a[href^="#"]'); if(!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    [].forEach.call(links, function(a){ var s = document.querySelector(a.getAttribute('href')); if(s) map[s.id] = a; });
    var io = new IntersectionObserver(function(en){
      en.forEach(function(e){ if(e.isIntersecting){ [].forEach.call(links, function(a){ a.classList.remove('on'); }); if(map[e.target.id]) map[e.target.id].classList.add('on'); } });
    }, { rootMargin: '-40% 0px -55% 0px' });
    for(var k in map) io.observe(document.getElementById(k));
  }

  function go(){ [initHero, initRain, initManifesto, initArchive, initTerm, initNav].forEach(function(f){ try{ f(); }catch(e){} }); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
