(function(){
  var DEFAULT_PRODUCTS = [
    { id: 'cyfro-fo', name: 'Unisex „F**K OFF“', price: 123, salePrice: null, description: 'Premium džemperis su gobtuvu ir siuvinėtu šifru „F**K OFF“. 500 g/m², laisvo kirpimo.', img: 'assets/p01-front.jpg', img2: 'assets/p01-side.jpg', sizes: ['XXS','XS','S','M','L','XL','XXL','3XL'] }
  ];
  var PRODUCTS = DEFAULT_PRODUCTS;
  var NLG = window.NEG_LANG === 'lv' ? 'lv' : (window.NEG_LANG === 'en' ? 'en' : 'lt');
  function L3(lt, lv, en){ return NLG === 'lv' ? lv : (NLG === 'en' ? en : lt); }
  // Stripe (kortelė / Apple Pay / Google Pay) rodomas tik jei įjungta. Visiems paleisti: STRIPE_PUBLIC = true.
  // Testavimui: atidaryk svetainę su ?stripe=on (įsimenama šioje naršyklėje), išjungti: ?stripe=off.
  var STRIPE_PUBLIC = true;
  var STRIPE_ON = STRIPE_PUBLIC;
  try{
    if(/[?&]stripe=on(&|$)/.test(location.search)) localStorage.setItem('ky-stripe', '1');
    if(/[?&]stripe=off(&|$)/.test(location.search)) localStorage.removeItem('ky-stripe');
    if(localStorage.getItem('ky-stripe') === '1') STRIPE_ON = true;
  }catch(e){}
  // Pristatymo / grąžinimo informacija (turi atitikti taisykles.html): LT iki 7 d. d., kitos ES šalys 7–14 d. d., custom +2–3 d. d.
  var TRUST = {
    s1: L3('Pristatymas Lietuvoje iki 7 darbo dienų', 'Piegāde 7–14 darba dienās', 'Delivery in 7–14 working days (EU)'),
    s2: L3('14 dienų grąžinimas', '14 dienu atgriešana', '14-day returns'),
    s3: STRIPE_ON ? L3('Saugus apmokėjimas kortele arba per Paysera', 'Droša apmaksa ar karti vai Paysera', 'Secure payment by card or via Paysera') : L3('Saugus apmokėjimas per Paysera', 'Droša apmaksa ar Paysera', 'Secure payment via Paysera'),
    pay: L3('Apmokama kortele, Apple Pay ar Google Pay (Stripe) arba per Paysera — banko pavedimu (SEB, Swedbank, Luminor ir kt.).',
            'Apmaksa ar karti, Apple Pay vai Google Pay (Stripe) vai caur Paysera — ar bankas pārskaitījumu (Swedbank, SEB, Citadele, Luminor u.c.).',
            'Pay by card, Apple Pay or Google Pay (Stripe), or via Paysera — by online bank transfer.'),
    deliv: L3('Lietuvoje pristatoma iki 7 darbo dienų, į kitas ES šalis – per 7–14. Individualiems dizainams pridėk 2–3 darbo dienas gamybai.',
              'Lietuvā piegāde ir līdz 7 darba dienām, uz citām ES valstīm — 7–14 darba dienās. Individuālajiem dizainiem pievieno 2–3 darba dienas ražošanai.',
              'Delivery in Lithuania takes up to 7 working days, to other EU countries 7–14. Custom designs need an extra 2–3 working days to make.'),
    ret: L3('Grąžinimas – per 14 dienų nuo gavimo, be priežasties. <a href="taisykles.html#grazinimas">Sąlygos</a>',
            'Atgriešana — 14 dienu laikā pēc saņemšanas, bez iemesla. <a href="taisykles.html#grazinimas">Noteikumi</a>',
            'Returns within 14 days of receiving, no reason needed. <a href="taisykles.html#grazinimas">Terms</a>')
  };
  [].forEach.call(document.querySelectorAll('[data-trust]'), function(e){ var v = TRUST[e.getAttribute('data-trust')]; if(v && NLG !== 'lt') e.innerHTML = v; });
  function fabricShort(){
    return L3('85 % organinė medvilnė · 500 g/m² · laisvo kirpimo', '85 % organiskā kokvilna · 500 g/m² · oversized', '85% organic cotton · 500 gsm · oversized');
  }

  var SHIPPING = { locker: 3.5, courier: 4.9, intl: 9.9 };
  var EU_COUNTRIES = [['AT','Austrija'],['BE','Belgija'],['BG','Bulgarija'],['HR','Kroatija'],['CY','Kipras'],['CZ','Čekija'],['DK','Danija'],['EE','Estija'],['FI','Suomija'],['FR','Prancūzija'],['DE','Vokietija'],['GR','Graikija'],['HU','Vengrija'],['IE','Airija'],['IT','Italija'],['LV','Latvija'],['LU','Liuksemburgas'],['MT','Malta'],['NL','Nyderlandai'],['PL','Lenkija'],['PT','Portugalija'],['RO','Rumunija'],['SK','Slovakija'],['SI','Slovėnija'],['ES','Ispanija'],['SE','Švedija']];
  var FREE_SHIPPING_AT = 150;        // Lietuva
  var FREE_SHIPPING_INTL_AT = 150;  // kitos ES šalys
  var CART_KEY = 'kyfro-cart-v1';

  // Užsienio pristatymas nemokamas nuo 110 € - atnaujiname viršutinę juostą ir pristatymo sąrašą
  // (LV/EN tekstus jau išvertė i18n.js; LT juosta lieka su 80 € Lietuvai).
  (function(){
    var T = null;
    var TB = null; /* nemokamo siuntimo riba visur 150 € */
    if(TB) [].forEach.call(document.querySelectorAll('.announce-track span'), function(e){ if(/−10/.test(e.textContent) && e.textContent.indexOf('−15') < 0) e.textContent = e.textContent.replace(/\s+$/, '') + TB; });
    if(!T) return;
    [].forEach.call(document.querySelectorAll('.announce-track span'), function(e){ if(T[0] && /9[.,]90/.test(e.textContent)) e.textContent = T[0]; });
    [].forEach.call(document.querySelectorAll('.info-grid li'), function(e){ if(/9[.,]90/.test(e.textContent)) e.textContent = e.textContent.replace(/\s+$/, '') + T[1]; });
  })();

  var grid = document.getElementById('product-grid');
  var selected = {};

  function euros(n){ return n.toFixed(2).replace('.', ',') + ' €'; }

  // Bendra svetainės akcija ("Rudens proga") - automatiškai atimama iš
  // KIEKVIENOS prekės kainos (jei admin panelėje tai prekei rankiniu būdu
  // nenustatyta sava akcijos kaina - tada ji turi pirmenybę). Baigus akciją,
  // tiesiog pakeisk šią reikšmę į 0.
  var SITE_DISCOUNT_EUR = 0;

  // Grąžina pilną kainos informaciją: reali (mokama) kaina, sena kaina
  // (jei taikoma nuolaida) ir nuolaidos procentas.
  function priceInfo(p){
    var price = Number(p && p.price) || 0;
    var manualSale = Number(p && p.salePrice) || 0;
    var sale = (manualSale > 0 && manualSale < price) ? manualSale : null;
    if(sale === null && p && p.isCustom) return { price: price, oldPrice: null, percent: 0 };
    if(sale === null && SITE_DISCOUNT_EUR > 0 && price - SITE_DISCOUNT_EUR > 0){
      sale = Math.round((price - SITE_DISCOUNT_EUR) * 100) / 100;
    }
    if(sale !== null && sale < price){
      return { price: sale, oldPrice: price, percent: Math.round((1 - sale / price) * 100) };
    }
    return { price: price, oldPrice: null, percent: 0 };
  }
  // Reali kaina, kuri turi būti rodoma ir imama apmokant.
  function effectivePrice(p){ return priceInfo(p).price; }

  function productById(id){
    for(var i=0;i<PRODUCTS.length;i++){ if(PRODUCTS[i].id === id) return PRODUCTS[i]; }
    return null;
  }

  // ---------- marškinėliai (kaip papildomas variantas prie džemperio) ----------
  // Prekė, kurios id yra čia, kortelėje gauna išskleidžiamą pasirinkimą
  // "Džemperis / Marškinėliai". Kaina bendra visiems marškinėliams (price -
  // pilna kaina; jei salePrice nenurodyta, taikoma bendra svetainės akcija).
  // Turi atitikti TOKIAS PAT reikšmes api/create-payment.js (ieškok "TEE").
  var TEE = {
    price: 33, salePrice: null,
    images: {}
  };
  // Marškinėlių nuotraukos: pirmiausia iš admin (prekės teeImg/teeImg2), kitaip senos fiksuotos (TEE.images).
  function teeImgs(p){
    if(!p) return null;
    if(p.teeImg) return { img: p.teeImg, img2: p.teeImg2 || p.teeImg };
    return TEE.images[p.id] || null;
  }
  function baseName(p){ return String(p.name).replace(/\s*\(unisex\)\s*$/i, ''); }
  // Grąžina "prekę" pagal variantą ('tee' arba tuščia = džemperis).
  function variantOf(p, v){
    var t = (v === 'tee') ? teeImgs(p) : null;
    if(!t) return p;
    return { id: p.id, name: baseName(p) + ' marškinėliai (unisex)', price: (Number(p.teePrice) > 0 ? Number(p.teePrice) : TEE.price), salePrice: (Number(p.teeSalePrice) > 0 ? Number(p.teeSalePrice) : TEE.salePrice),
             img: t.img, img2: t.img2, sizes: p.sizes, description: p.description, isTee: true };
  }
  // ---------- individualus dizainas ("Paslėpk savo tekstą", custom.html) ----------
  // Kaina tokia pati kaip įprastų prekių. Turi atitikti api/_shop.js "CUSTOM" ir custom.html.
  var CUSTOM = { hoodie: { price: 100, salePrice: null, name: 'siuvinėtas džemperis' }, tee: { price: 100, salePrice: null, name: 'marškinėliai' } };
  // Kainas keisti galima admin skiltyje (api/products?settings=1); čia - numatytosios, kol jos neužsikrovė.
  try{
    fetch('/api/products?settings=1', { cache: 'no-store' })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(d){
        var c = d && d.custom;
        if(!c) return;
        ['hoodie','tee'].forEach(function(k){
          if(c[k] && Number(c[k].price) > 0){
            CUSTOM[k].price = Number(c[k].price);
            CUSTOM[k].salePrice = (Number(c[k].salePrice) > 0 && Number(c[k].salePrice) < Number(c[k].price)) ? Number(c[k].salePrice) : null;
          }
        });
        renderCart();
      })
      .catch(function(){});
  }catch(e){}
  var SIZES_ALL = ['XXS','XS','S','M','L','XL','XXL','3XL'];
  // Spalvos : džemperiai - 6 sandėlyje esančios, marškinėliai - tik juoda ir balta.
  // Turi atitikti api/_shop.js (HOODIE_COLORS / TEE_COLORS) ir custom.html.
  var COLORS = [
    { n: 'Juoda', c: '#141312' }, { n: 'Pilka melanžinė', c: '#a9aaae' }, { n: 'Balta', c: '#f1f0ea' },
    { n: 'Raudona', c: '#b3202a' }, { n: 'Rožinė', c: '#efc3cf' }, { n: 'Žydra', c: '#8fb4d6' }
  ];
  var TEE_COLOR_NAMES = ['Juoda', 'Balta'];
  function colorsFor(variant){
    return COLORS.filter(function(c){ return variant === 'tee' ? TEE_COLOR_NAMES.indexOf(c.n) >= 0 : true; });
  }
  function customProduct(it){
    var m = /^custom-(hoodie|tee)$/.exec(String(it.productId));
    var c = it.custom;
    if(!m || !c || !c.preview) return null;
    var text = String(c.text || '').replace(/[^\p{L}\p{N} .,!?\-]/gu, '').slice(0, 16);
    return { id: it.productId, name: 'Custom „' + text + '“ ' + CUSTOM[m[1]].name, price: CUSTOM[m[1]].price, salePrice: CUSTOM[m[1]].salePrice,
             img: c.preview, img2: '', sizes: SIZES_ALL, description: '', isCustom: true };
  }
  function itemProduct(it){
    if(it.custom) return customProduct(it);
    var base = productById(it.productId);
    return base ? variantOf(base, it.variant) : null;
  }
  function itemCid(it){ return it.productId + (it.variant === 'tee' ? '-tee' : ''); }

  // ---------- medžiaga ir dydžių lentelė ----------
  // Visi Cyfrô džemperiai spausdinami ant to paties pagrindo (
  // Roller, STSU868), tad medžiagos info ir dydžių lentelė bendra visoms prekėms.
  var FABRIC_INFO = {
    composition: '85% organinė medvilnė (ring spun, šukuota), 15% perdirbtas poliesteris, iššukuota vidinė pusė, skalbtas audinys',
    weight: '500 g/m²',
    fit: 'Laisvas, platus ir trumpesnis kirpimas, nuleisti pečiai, dvigubas gobtuvas',
    care: 'Skalbti su panašios spalvos gaminiais, išvirkščią pusę. Nelyginti tiesiai ant siuvinėjimo.'
  };
  // Krūtinės apimtis (cm) jau paskaičiuota iš gamintojo "pusės krūtinės" matmens x2.
  var SIZE_CHART = {}; // TODO: dydžių lentelė (cm)
  function cm(n){ return String(n).replace('.', ',') + ' cm'; }

  // ---------- cart storage ----------
  function loadCart(){
    try{
      var raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : { items: [], shipMethod: 'locker' };
    }catch(e){ return { items: [], shipMethod: 'locker' }; }
  }
  function saveCart(){
    try{ localStorage.setItem(CART_KEY, JSON.stringify(cart)); }catch(e){}
    scheduleCartSync();
  }

  // ---------- krepšelio išsaugojimas serveryje (priminimui apie paliktą krepšelį) ----------
  // Kai pirkėjas jau įvedė el. paštą, krepšelio turinį išsaugome serveryje
  // (api/cart-save). Jei užsakymas neužbaigiamas, serveris vieną kartą nusiunčia
  // priminimą su nuoroda krepšeliui atkurti (api/cron-abandoned-carts).
  function newCartId(){
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function validEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim()); }
  var syncTimer = null;
  function scheduleCartSync(){
    try{
      if(!cart || !cart.buyer || !validEmail(cart.buyer.email)) return;
      if(cart.items.length === 0 && !cart.synced) return;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(function(){
        var hadItems = cart.items.length > 0;
        var payload = {
          cartId: cart.cartId, email: String(cart.buyer.email).trim(), name: cart.buyer.name || '',
          items: cart.items.map(function(it){ return { id: it.productId, size: it.size, qty: it.qty, variant: it.variant || '', color: it.color || undefined, custom: it.custom || undefined }; })
        };
        fetch('/api/cart-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true })
          .then(function(r){
            if(r.ok){
              cart.synced = hadItems;
              try{ localStorage.setItem(CART_KEY, JSON.stringify(cart)); }catch(e){}
            }
          })
          .catch(function(){});
      }, 1500);
    }catch(e){}
  }
  var cart = loadCart();
  if(!cart.shipMethod) cart.shipMethod = 'locker';
  if(!cart.buyer || typeof cart.buyer !== 'object'){
    cart.buyer = { name:'', phone:'', email:'', address:'', city:'', postalCode:'', parcelLocker:'', parcelProvider:'' };
  }
  if(typeof cart.buyer.parcelProvider === 'undefined') cart.buyer.parcelProvider = '';
  if(!/^[a-f0-9]{24}$/.test(cart.cartId || '')) cart.cartId = newCartId();

  // ---------- paštomatų sąrašas (Omniva / Venipak / DPD / Lietuvos paštas) ----------
  // Tikrą, atnaujintą sąrašą įkeliame iš assets/lockers.json (žr. README-DEPLOY.txt,
  // skyrių apie paštomatus) - kol jo nėra arba konkrečiam tiekėjui sąrašas tuščias,
  // automatiškai rodomas paprastas teksto laukas, kad pirkėjas vis tiek galėtų įvesti
  // paštomatą ranka.
  var LOCKER_PROVIDERS = [
    { key: 'omniva', label: 'Omniva' },
    { key: 'venipak', label: 'Venipak' },
    { key: 'dpd', label: 'DPD' },
    { key: 'lp', label: 'Lietuvos paštas' }
  ];
  var LOCKERS = {};
  fetch('assets/lockers.json', { cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : {}; })
    .then(function(data){
      LOCKERS = (data && typeof data === 'object') ? data : {};
      renderCart();
    })
    .catch(function(){ /* sąrašo nepavyko įkelti - liks teksto laukas */ });

  function addToCart(productId, size, variant, color){
    variant = (variant === 'tee') ? 'tee' : '';
    color = color || 'Juoda';
    for(var i=0;i<cart.items.length;i++){
      var it = cart.items[i];
      if(it.productId === productId && it.size === size && (it.variant || '') === variant && (it.color || 'Juoda') === color){ it.qty += 1; saveCart(); renderCart(); return; }
    }
    cart.items.push({ productId: productId, size: size, variant: variant, color: color, qty: 1 });
    saveCart();
    renderCart();

    var base = productById(productId);
    var p = base ? variantOf(base, variant) : null;
    if(p && typeof fbq === 'function'){
      fbq('track', 'AddToCart', {
        content_ids: [productId + (variant === 'tee' ? '-tee' : '')], content_type: 'product', content_name: p.name,
        value: effectivePrice(p), currency: 'EUR'
      });
    }
  }
  function changeQty(index, delta){
    var it = cart.items[index];
    if(!it) return;
    it.qty += delta;
    if(it.qty <= 0){ cart.items.splice(index,1); }
    saveCart();
    renderCart();
  }
  function removeItem(index){
    cart.items.splice(index,1);
    saveCart();
    renderCart();
  }

  // Komplekto nuolaida: 2+ to paties tipo (džemperiai ARBA marškinėliai) = -10 % nuo tų prekių sumos;
  // 3+ džemperiai = -15 %. Turi atitikti api/_shop.js "bundleDiscount".
  var BUNDLE_MIN_QTY = 99, BUNDLE_PERCENT = 0, HOODIE_TIER_QTY = 99, HOODIE_TIER_PERCENT = 0;
  // Sveikinimo kodas (-10 % pirmam užsakymui, žr. assets/welcome.js): netaikomas kartu su komplekto
  // nuolaida - taikoma didesnė. Turi atitikti api/_shop.js "WELCOME_PERCENT". Kodą tikrina serveris.
  var WELCOME_PERCENT = 10;
  function getWelcome(){
    try{
      var w = JSON.parse(localStorage.getItem('kyfro-welcome') || 'null');
      return (w && /^WELCOME-[A-Z2-9]{6}$/.test(String(w.code))) ? String(w.code) : '';
    }catch(e){ return ''; }
  }
  function totals(){
    var subtotal = 0, count = 0, sums = {}, qtys = {};
    cart.items.forEach(function(it){
      var p = itemProduct(it);
      if(!p) return;
      var line = effectivePrice(p) * it.qty;
      subtotal += line;
      count += it.qty;
      var k = p.isTee ? 'tee' : (/^custom-tee$/.test(String(it.productId)) ? 'tee' : 'hoodie');
      sums[k] = (sums[k] || 0) + line; qtys[k] = (qtys[k] || 0) + it.qty;
    });
    var discount = 0;
    Object.keys(sums).forEach(function(k){ var pct = (k === 'hoodie' && qtys[k] >= HOODIE_TIER_QTY) ? HOODIE_TIER_PERCENT : BUNDLE_PERCENT; if(qtys[k] >= BUNDLE_MIN_QTY) discount += Math.round(sums[k] * pct) / 100; });
    var welcomeApplied = false;
    if(getWelcome()){
      var wAmt = Math.round(subtotal * WELCOME_PERCENT) / 100;
      if(wAmt > discount){ discount = wAmt; welcomeApplied = true; }
    }
    discount = Math.round(discount * 100) / 100;
    var gross = subtotal;
    subtotal = Math.round((subtotal - discount) * 100) / 100;
    var freeAt = cart.shipMethod === 'intl' ? FREE_SHIPPING_INTL_AT : FREE_SHIPPING_AT;
    var freeShip = subtotal >= freeAt && subtotal > 0;
    var shipCost = freeShip ? 0 : SHIPPING[cart.shipMethod];
    var total = subtotal + (subtotal > 0 ? shipCost : 0);
    total = Math.round(total * 100) / 100;
    return { subtotal: subtotal, gross: gross, discount: discount, welcome: welcomeApplied, count: count, freeShip: freeShip, shipCost: shipCost, total: total };
  }

  // ---------- render product grid ----------
  function renderProducts(){
    grid.innerHTML = '';
    PRODUCTS.forEach(function(p){
      selected[p.id] = null;

      var card = document.createElement('article');
      card.className = 'card';

      var variant = '';   // '' = džemperis, 'tee' = marškinėliai
      var color = 'Juoda';
      var hasTee = !!teeImgs(p);
      var media = document.createElement('div');
      media.className = 'card-media';
      var img = document.createElement('img');
      img.className = 'img-main';
      img.src = p.img; img.alt = 'Cyfrô ' + p.name + ' džemperis'; img.loading = 'lazy';
      media.appendChild(img);

      var infoBtn = document.createElement('button');
      infoBtn.type = 'button'; infoBtn.className = 'info-btn'; infoBtn.textContent = 'i';
      infoBtn.setAttribute('aria-label', 'Dydžiai ir medžiaga - ' + p.name);
      infoBtn.addEventListener('click', function(ev){
        ev.stopPropagation();
        openInfoModal(p);
      });
      media.appendChild(infoBtn);

      var imgAlt = null;
      if(p.img2 || hasTee){
        imgAlt = document.createElement('img');
        imgAlt.src = p.img2 || p.img; imgAlt.alt = 'Cyfrô ' + p.name + ' džemperis, kitas rakursas';
        imgAlt.className = 'img-alt'; imgAlt.loading = 'lazy';
        media.appendChild(imgAlt);

        var dots = document.createElement('div');
        dots.className = 'media-dots';
        dots.innerHTML = '<span></span><span></span>';
        media.appendChild(dots);

        media.addEventListener('click', function(){
          media.classList.toggle('show-alt');
        });

        // Perbraukimas (swipe) kairėn/dešinėn telefone - natūralesnis būdas
        // pamatyti antrą nuotrauką nei paspaudimas, kurio ne visi iš karto
        // "atranda". Paprastas paspaudimas (be braukimo) ir toliau veikia
        // per 'click' listenerį aukščiau.
        var touchX = null, touchY = null;
        media.addEventListener('touchstart', function(ev){
          if(ev.target.closest('.info-btn')){ touchX = null; return; }
          var t = ev.touches[0];
          touchX = t.clientX; touchY = t.clientY;
        }, { passive: true });
        media.addEventListener('touchend', function(ev){
          if(touchX === null) return;
          var t = ev.changedTouches[0];
          var dx = t.clientX - touchX;
          var dy = t.clientY - touchY;
          touchX = null;
          if(Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)){
            media.classList.toggle('show-alt', dx < 0);
          }
        });
      }
      card.appendChild(media);

      var body = document.createElement('div');
      body.className = 'card-body';

      var titleRow = document.createElement('div');
      titleRow.className = 'card-title-row';
      titleRow.innerHTML = '<h3 style="cursor:pointer;"></h3><span class="price-slot"></span>';
      var titleEl = titleRow.querySelector('h3');
      var priceSlot = titleRow.querySelector('.price-slot');
      titleEl.addEventListener('click', function(){ if(!variant) openInfoModal(p); });
      body.appendChild(titleRow);

      // Išskleidžiamas pasirinkimas: Džemperis / Marškinėliai (su nuotrauka ir kaina)
      var picker = null, pickerThumb = null, pickerLabel = null, pickerOpts = [];
      if(hasTee){
        picker = document.createElement('div');
        picker.className = 'vpick';
        var pbtn = document.createElement('button');
        pbtn.type = 'button'; pbtn.className = 'vpick-btn';
        pbtn.setAttribute('aria-haspopup', 'listbox'); pbtn.setAttribute('aria-expanded', 'false');
        pickerThumb = document.createElement('img'); pickerThumb.alt = '';
        pickerLabel = document.createElement('span'); pickerLabel.className = 'vpick-label';
        var caret = document.createElement('span'); caret.className = 'vpick-caret'; caret.textContent = '▼';
        pbtn.appendChild(pickerThumb); pbtn.appendChild(pickerLabel); pbtn.appendChild(caret);
        var pmenu = document.createElement('div');
        pmenu.className = 'vpick-menu'; pmenu.setAttribute('role', 'listbox');
        [['', 'Džemperis'], ['tee', 'Marškinėliai']].forEach(function(o){
          var vp = variantOf(p, o[0]);
          var ob = document.createElement('button');
          ob.type = 'button'; ob.className = 'vpick-opt'; ob.setAttribute('role', 'option');
          ob.innerHTML = '<img alt="" src="' + vp.img + '"><span class="vpick-name">' + o[1] + '</span><span class="vpick-price">' + euros(effectivePrice(vp)) + '</span>';
          ob.addEventListener('click', function(ev){
            ev.stopPropagation();
            variant = o[0];
            picker.classList.remove('open'); pbtn.setAttribute('aria-expanded', 'false');
            applyVariant();
          });
          pickerOpts.push({ el: ob, v: o[0], label: o[1] });
          pmenu.appendChild(ob);
        });
        pbtn.addEventListener('click', function(ev){
          ev.stopPropagation();
          var willOpen = !picker.classList.contains('open');
          closeAllPickers();
          if(willOpen){ picker.classList.add('open'); pbtn.setAttribute('aria-expanded', 'true'); }
        });
        picker.appendChild(pbtn); picker.appendChild(pmenu);
        body.appendChild(picker);
      }

      var descEl = document.createElement('p');
      descEl.className = 'card-desc';
      body.appendChild(descEl);
      function setDesc(){
        var tx = p.description || (variant ? '' : fabricShort());
        descEl.textContent = tx;
        descEl.style.display = tx ? '' : 'none';
      }

      var sizesWrap = document.createElement('div');
      sizesWrap.className = 'sizes';
      (p.sizes || []).forEach(function(s){
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'size-btn'; b.textContent = s;
        b.setAttribute('aria-pressed','false');
        b.addEventListener('click', function(){
          sizesWrap.querySelectorAll('.size-btn').forEach(function(x){ x.setAttribute('aria-pressed','false'); });
          b.setAttribute('aria-pressed','true');
          selected[p.id] = s;
          hint.textContent = 'Dydis: ' + s;
          hint.classList.remove('show-error');
        });
        sizesWrap.appendChild(b);
      });
      body.appendChild(sizesWrap);

      // Spalvos pasirinkimas (džemperiams 6 spalvos, marškinėliams juoda / balta)
      var colorsWrap = document.createElement('div');
      colorsWrap.className = 'color-row';
      var colorLabel = document.createElement('div');
      colorLabel.className = 'color-label';
      var swWrap = document.createElement('div');
      swWrap.className = 'color-sw';
      colorsWrap.appendChild(colorLabel); colorsWrap.appendChild(swWrap);
      body.appendChild(colorsWrap);
      function renderColors(){
        var list = colorsFor(variant);
        if(!list.some(function(c){ return c.n === color; })) color = 'Juoda';
        colorLabel.textContent = 'Spalva: ' + color;
        swWrap.innerHTML = '';
        list.forEach(function(c){
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'sw'; b.title = c.n; b.setAttribute('aria-label', c.n);
          b.style.background = c.c;
          b.setAttribute('aria-pressed', String(c.n === color));
          b.addEventListener('click', function(){
            color = c.n;
            renderColors();
          });
          swWrap.appendChild(b);
        });
      }

      var infoLink = document.createElement('button');
      infoLink.type = 'button'; infoLink.className = 'info-link'; infoLink.textContent = 'Dydžių lentelė ir medžiaga';
      infoLink.addEventListener('click', function(){ openInfoModal(p); });
      body.appendChild(infoLink);

      var hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'Pasirink dydį';
      body.appendChild(hint);

      var addBtn = document.createElement('button');
      addBtn.type = 'button'; addBtn.className = 'btn'; addBtn.textContent = 'Į krepšelį';
      addBtn.addEventListener('click', function(){
        var size = selected[p.id];
        if(!size){ hint.textContent = 'Pirmiausia pasirink dydį'; hint.classList.add('show-error'); return; }
        addToCart(p.id, size, variant, color);
        openCart();
      });
      body.appendChild(addBtn);

      // Perjungia nuotraukas, pavadinimą, kainą pagal pasirinktą variantą.
      function applyVariant(){
        var vp = variantOf(p, variant);
        setDesc();
        renderColors();
        img.src = vp.img;
        img.alt = 'Cyfrô ' + vp.name;
        if(imgAlt){ imgAlt.src = vp.img2 || vp.img; imgAlt.alt = 'Cyfrô ' + vp.name + ', kitas rakursas'; }
        media.classList.remove('show-alt');
        titleEl.textContent = vp.name;
        var pi = priceInfo(vp);
        priceSlot.innerHTML = pi.oldPrice
          ? '<span class="price-wrap"><span class="price-old">' + euros(pi.oldPrice) + '</span><span class="price">' + euros(pi.price) + '</span><span class="price-pct">-' + pi.percent + '%</span></span>'
          : '<span class="price-wrap"><span class="price">' + euros(pi.price) + '</span></span>';
        // Džemperio medžiagos / dydžių lentelė marškinėliams netinka - slepiame.
        infoBtn.style.display = variant ? 'none' : '';
        infoLink.style.display = variant ? 'none' : '';
        titleEl.style.cursor = variant ? 'default' : 'pointer';
        if(picker){
          pickerThumb.src = vp.img;
          pickerLabel.textContent = variant ? 'Marškinėliai' : 'Džemperis';
          pickerOpts.forEach(function(o){ o.el.setAttribute('aria-selected', String(o.v === variant)); });
        }
      }
      renderColors();
      applyVariant();

      card.appendChild(body);
      grid.appendChild(card);
    });
  }
  function closeAllPickers(){
    document.querySelectorAll('.vpick.open').forEach(function(x){
      x.classList.remove('open');
      var b = x.querySelector('.vpick-btn'); if(b) b.setAttribute('aria-expanded', 'false');
    });
  }
  document.addEventListener('click', closeAllPickers);
  document.addEventListener('keydown', function(ev){ if(ev.key === 'Escape') closeAllPickers(); });

  // ---------- cart drawer ----------
  var overlay = document.getElementById('cart-overlay');
  var drawer = document.getElementById('cart-drawer');
  var itemsEl = document.getElementById('cart-items');
  var footerEl = document.getElementById('cart-footer');
  var badge = document.getElementById('cart-badge');

  var checkoutViewTracked = false;
  function openCart(){
    overlay.classList.add('open'); drawer.classList.add('open');
    // Fiksuojame, kad žmogus pamatė krepšelio/užsakymo formą - tai leidžia
    // matyti piltuvėlį tarp "AddToCart" ir "InitiateCheckout" (pastarasis
    // ugniasi tik po sėkmingos formos validacijos, žr. startPayseraCheckout).
    if(!checkoutViewTracked && cart.items.length > 0 && typeof fbq === 'function'){
      checkoutViewTracked = true;
      fbq('trackCustom', 'CheckoutStarted', {
        content_ids: cart.items.map(itemCid),
        content_type: 'product', num_items: totals().count, value: totals().total, currency: 'EUR'
      });
    }
  }
  function closeCart(){ overlay.classList.remove('open'); drawer.classList.remove('open'); }
  document.getElementById('cart-open').addEventListener('click', openCart);
  document.getElementById('cart-close').addEventListener('click', closeCart);
  overlay.addEventListener('click', closeCart);

  // ---------- prekės info langas (dydžiai, medžiaga) ----------
  var infoOverlay = document.getElementById('info-overlay');
  var infoModal = document.getElementById('info-modal');
  var infoTitleEl = document.getElementById('info-title');
  var infoBodyEl = document.getElementById('info-body');

  function openInfoModal(p){
    infoTitleEl.textContent = p.name;
    infoBodyEl.innerHTML = '';

    var fabricSection = document.createElement('div');
    fabricSection.className = 'info-section';
    fabricSection.innerHTML = '<h4>Medžiaga</h4><p>' + FABRIC_INFO.composition + ' · ' + FABRIC_INFO.weight + '<br>' + FABRIC_INFO.fit + '</p>';
    infoBodyEl.appendChild(fabricSection);

    var careSection = document.createElement('div');
    careSection.className = 'info-section';
    careSection.innerHTML = '<h4>Priežiūra</h4><p>' + FABRIC_INFO.care + '</p>';
    infoBodyEl.appendChild(careSection);

    var sizeSection = document.createElement('div');
    sizeSection.className = 'info-section';
    var rowsHtml = (p.sizes || []).map(function(s){
      var row = SIZE_CHART[s];
      if(!row) return '';
      return '<tr><td>' + s + '</td><td>' + cm(row.chest) + '</td><td>' + cm(row.length) + '</td><td>' + cm(row.sleeve) + '</td></tr>';
    }).join('');
    if(!rowsHtml){ sizeSection.innerHTML = '<h4>Dydžių lentelė</h4><p>XXS–3XL, laisvas kirpimas. Tiksli dydžių lentelė bus įkelta netrukus.</p>'; infoBodyEl.appendChild(sizeSection); infoOverlay.classList.add('open'); infoModal.classList.add('open'); return; }
    sizeSection.innerHTML =
      '<h4>Dydžių lentelė</h4>' +
      '<table class="size-table"><thead><tr><th>Dydis</th><th>Krūtinės apimtis</th><th>Ilgis</th><th>Rankovė</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody></table>' +
      '<p class="size-fine">Matavimai pateikti laisvoje (neištemptoje) padėtyje, ±2 cm paklaida galima dėl rankinio matavimo. Jei dvejoji tarp dviejų dydžių, rekomenduojame rinktis didesnį.</p>';
    infoBodyEl.appendChild(sizeSection);

    infoOverlay.classList.add('open');
    infoModal.classList.add('open');
  }
  function closeInfoModal(){
    infoOverlay.classList.remove('open');
    infoModal.classList.remove('open');
  }
  document.getElementById('info-close').addEventListener('click', closeInfoModal);
  infoOverlay.addEventListener('click', closeInfoModal);

  // ---------- pirkėjo / pristatymo duomenų laukai ----------
  function buyerField(labelText, key, inputType, placeholder){
    var wrap = document.createElement('div');
    wrap.className = 'field buyer-field';
    var l = document.createElement('label');
    l.textContent = labelText;
    var i = document.createElement('input');
    i.type = inputType || 'text';
    i.value = cart.buyer[key] || '';
    if(placeholder) i.placeholder = placeholder;
    i.addEventListener('input', function(){ cart.buyer[key] = i.value; saveCart(); });
    wrap.appendChild(l); wrap.appendChild(i);
    return wrap;
  }

  function buyerCountryField(){
    var wrap = document.createElement('div');
    wrap.className = 'field buyer-field';
    var l = document.createElement('label');
    l.textContent = 'Šalis';
    var sel = document.createElement('select');
    var first = document.createElement('option');
    first.value = ''; first.textContent = 'Pasirinkite šalį';
    sel.appendChild(first);
    EU_COUNTRIES.forEach(function(c){
      var o = document.createElement('option');
      o.value = c[0]; o.textContent = c[1];
      sel.appendChild(o);
    });
    sel.value = cart.buyer.country || '';
    sel.addEventListener('change', function(){ cart.buyer.country = sel.value; saveCart(); });
    wrap.appendChild(l); wrap.appendChild(sel);
    return wrap;
  }

  function buildBuyerFields(){
    var wrap = document.createElement('div');
    wrap.className = 'buyer-fields';

    var heading = document.createElement('div');
    heading.className = 'buyer-fields-heading';
    heading.textContent = 'Pristatymo duomenys';
    wrap.appendChild(heading);

    wrap.appendChild(buyerField('Vardas Pavardė', 'name'));
    wrap.appendChild(buyerField('Telefono nr.', 'phone', 'tel', '+370...'));
    wrap.appendChild(buyerField('El. paštas', 'email', 'email'));
    var note = document.createElement('div');
    note.className = 'buyer-note';
    note.textContent = 'Jei neužbaigsi užsakymo, vieną kartą priminsime el. paštu.';
    wrap.appendChild(note);

    if(cart.shipMethod === 'courier'){
      wrap.appendChild(buyerField('Adresas (gatvė, namas, butas)', 'address'));
      wrap.appendChild(buyerField('Miestas', 'city'));
      wrap.appendChild(buyerField('Pašto kodas', 'postalCode'));
    } else if(cart.shipMethod === 'intl'){
      wrap.appendChild(buyerCountryField());
      wrap.appendChild(buyerField('Adresas (gatvė, namas, butas)', 'address'));
      wrap.appendChild(buyerField('Miestas', 'city'));
      wrap.appendChild(buyerField('Pašto kodas', 'postalCode'));
    } else {
      wrap.appendChild(buildLockerField());
    }

    return wrap;
  }

  // Paštomato pasirinkimas: tiekėjo mygtukai (Omniva/Venipak/DPD/Lietuvos paštas)
  // + paieška to tiekėjo paštomatų sąraše. Jei konkrečiam tiekėjui sąrašo dar
  // nėra (LOCKERS[key] tuščias/neįkeltas), automatiškai lieka laisvo teksto laukas.
  function buildLockerField(){
    var wrap = document.createElement('div');
    wrap.className = 'field buyer-field locker-field';

    var l = document.createElement('label');
    l.textContent = 'Pageidaujamas paštomatas';
    wrap.appendChild(l);

    var providerRow = document.createElement('div');
    providerRow.className = 'ship-methods locker-providers';
    LOCKER_PROVIDERS.forEach(function(prov){
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ship-method locker-provider-btn';
      b.textContent = prov.label;
      b.setAttribute('aria-pressed', String(cart.buyer.parcelProvider === prov.key));
      b.addEventListener('click', function(){
        cart.buyer.parcelProvider = prov.key;
        cart.buyer.parcelLocker = '';
        saveCart(); renderCart();
      });
      providerRow.appendChild(b);
    });
    wrap.appendChild(providerRow);

    var activeKey = cart.buyer.parcelProvider;
    var list = activeKey && Array.isArray(LOCKERS[activeKey]) ? LOCKERS[activeKey] : [];

    if(!activeKey){
      var hint = document.createElement('p');
      hint.className = 'locker-hint';
      hint.textContent = 'Pirmiausia pasirink siuntų tiekėją.';
      wrap.appendChild(hint);
    } else if(list.length > 0){
      var searchWrap = document.createElement('div');
      searchWrap.className = 'locker-search-wrap';

      var input = document.createElement('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('spellcheck', 'false');
      input.placeholder = 'Rašyk miestą ar gatvę ir pasirink iš sąrašo';
      input.value = cart.buyer.parcelLocker || '';
      searchWrap.appendChild(input);

      var results = document.createElement('div');
      results.className = 'locker-results';
      results.style.display = 'none';
      searchWrap.appendChild(results);

      var norm = function(s){
        return String(s || '').toLowerCase()
          .normalize('NFD').replace(/\p{Diacritic}/gu, '');
      };
      var labelOf = function(loc){ return [loc.name, loc.address, loc.city].filter(Boolean).join(', '); };
      var MAX_RESULTS = 30;

      var hideResults = function(){ results.style.display = 'none'; results.innerHTML = ''; };

      var showResults = function(query){
        var q = norm(query).trim();
        if(q.length < 2){ hideResults(); return; }
        var matches = [];
        for(var i = 0; i < list.length && matches.length < MAX_RESULTS; i++){
          if(norm(labelOf(list[i])).indexOf(q) !== -1) matches.push(list[i]);
        }
        results.innerHTML = '';
        if(matches.length === 0){
          var empty = document.createElement('div');
          empty.className = 'locker-results-empty';
          empty.textContent = 'Nieko nerasta - įrašyk tiksliau arba palik kaip tekstą.';
          results.appendChild(empty);
        } else {
          matches.forEach(function(loc){
            var item = document.createElement('button');
            item.type = 'button';
            item.className = 'locker-result-item';
            item.textContent = labelOf(loc);
            item.addEventListener('mousedown', function(e){ e.preventDefault(); });
            item.addEventListener('click', function(){
              input.value = labelOf(loc);
              cart.buyer.parcelLocker = input.value;
              saveCart();
              hideResults();
            });
            results.appendChild(item);
          });
        }
        results.style.display = 'block';
      };

      input.addEventListener('input', function(){
        cart.buyer.parcelLocker = input.value;
        saveCart();
        showResults(input.value);
      });
      input.addEventListener('focus', function(){ showResults(input.value); });
      input.addEventListener('blur', function(){ setTimeout(hideResults, 150); });

      wrap.appendChild(searchWrap);
    } else {
      var input2 = document.createElement('input');
      input2.type = 'text';
      input2.placeholder = 'pvz. Taikos pr. 1, Kaunas';
      input2.value = cart.buyer.parcelLocker || '';
      input2.addEventListener('input', function(){ cart.buyer.parcelLocker = input2.value; saveCart(); });
      wrap.appendChild(input2);

      var note = document.createElement('p');
      note.className = 'locker-hint';
      note.textContent = 'Šio tiekėjo sąrašo kol kas nėra - įrašyk paštomatą ranka.';
      wrap.appendChild(note);
    }

    return wrap;
  }

  // Patikrina, ar užpildyti visi pristatymui būtini laukai. Grąžina klaidos
  // tekstą arba null, jei viskas gerai.
  function buyerFieldsError(){
    var b = cart.buyer;
    if(!b.name || !b.name.trim()) return 'Įrašykite vardą ir pavardę.';
    if(!b.phone || !b.phone.trim()) return 'Įrašykite telefono numerį.';
    if(!b.email || !b.email.trim() || b.email.indexOf('@') === -1) return 'Įrašykite galiojantį el. paštą.';
    if(cart.shipMethod === 'intl'){
      if(!b.country || !EU_COUNTRIES.some(function(c){ return c[0] === b.country; })) return 'Pasirinkite šalį.';
      if(!b.address || !b.address.trim()) return 'Įrašykite pristatymo adresą.';
      if(!b.city || !b.city.trim()) return 'Įrašykite miestą.';
      if(!b.postalCode || !b.postalCode.trim()) return 'Įrašykite pašto kodą.';
    } else if(cart.shipMethod === 'courier'){
      if(!b.address || !b.address.trim()) return 'Įrašykite pristatymo adresą.';
      if(!b.city || !b.city.trim()) return 'Įrašykite miestą.';
      if(!b.postalCode || !b.postalCode.trim()) return 'Įrašykite pašto kodą.';
    } else {
      if(!b.parcelProvider) return 'Pasirinkite siuntų tiekėją (Omniva, Venipak, DPD ar Lietuvos paštas).';
      if(!b.parcelLocker || !b.parcelLocker.trim()) return 'Įrašykite, kurį paštomatą pageidaujate.';
    }
    return null;
  }

  function renderCart(){
    var t = totals();
    badge.textContent = String(t.count);

    itemsEl.innerHTML = '';
    if(cart.items.length === 0){
      var empty = document.createElement('p');
      empty.className = 'cart-empty';
      empty.textContent = 'Krepšelis tuščias.';
      itemsEl.appendChild(empty);
    } else {
      cart.items.forEach(function(it, idx){
        var p = itemProduct(it);
        if(!p) return;
        var row = document.createElement('div');
        row.className = 'cart-item';

        var thumb = document.createElement('img');
        thumb.src = p.img; thumb.alt = p.name;
        row.appendChild(thumb);

        var info = document.createElement('div');
        info.className = 'cart-item-info';

        var top = document.createElement('div');
        top.className = 'cart-item-top';
        top.innerHTML = '<span class="cart-item-name">' + p.name + '</span><span class="cart-item-price">' + euros(effectivePrice(p) * it.qty) + '</span>';
        info.appendChild(top);

        var size = document.createElement('div');
        size.className = 'cart-item-size';
        size.textContent = 'Dydis: ' + it.size + ' · ' + ((it.custom && it.custom.color) || it.color || 'Juoda');
        info.appendChild(size);

        var qtyRow = document.createElement('div');
        qtyRow.className = 'qty-row';

        var minus = document.createElement('button');
        minus.type = 'button'; minus.className = 'qty-btn'; minus.textContent = '−';
        minus.addEventListener('click', function(){ changeQty(idx, -1); });

        var val = document.createElement('span');
        val.className = 'qty-val'; val.textContent = String(it.qty);

        var plus = document.createElement('button');
        plus.type = 'button'; plus.className = 'qty-btn'; plus.textContent = '+';
        plus.addEventListener('click', function(){ changeQty(idx, 1); });

        var remove = document.createElement('button');
        remove.type = 'button'; remove.className = 'remove-btn'; remove.textContent = 'Pašalinti';
        remove.addEventListener('click', function(){ removeItem(idx); });

        qtyRow.appendChild(minus); qtyRow.appendChild(val); qtyRow.appendChild(plus); qtyRow.appendChild(remove);
        info.appendChild(qtyRow);

        row.appendChild(info);
        itemsEl.appendChild(row);
      });
    }

    footerEl.innerHTML = '';
    if(cart.items.length > 0){
      var shipWrap = document.createElement('div');
      shipWrap.className = 'ship-methods';

      ['locker','courier','intl'].forEach(function(method){
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'ship-method';
        b.setAttribute('aria-pressed', String(cart.shipMethod === method));
        b.innerHTML = (method === 'locker' ? 'Paštomatas' : method === 'courier' ? 'Kurjeris' : 'Į užsienį (ES)') +
          '<span class="m-price">' + euros(SHIPPING[method]) + '</span>';
        b.addEventListener('click', function(){ cart.shipMethod = method; saveCart(); renderCart(); });
        shipWrap.appendChild(b);
      });
      footerEl.appendChild(shipWrap);

      footerEl.appendChild(buildBuyerFields());

      var t2 = totals();
      if(false && t2.discount <= 0){
        var bn = document.createElement('div');
        bn.className = 'free-note';
        bn.textContent = 'Paimk 2 džemperius arba 2 marškinėlius – papildomai −10 % nuo tų prekių sumos';
        footerEl.appendChild(bn);
      }
      if(!t2.freeShip && cart.shipMethod !== 'intl'){
        var note = document.createElement('div');
        note.className = 'free-note';
        note.textContent = 'Iki nemokamo pristatymo trūksta ' + euros(FREE_SHIPPING_AT - t2.subtotal);
        footerEl.appendChild(note);
      } else if(!t2.freeShip && cart.shipMethod === 'intl' && t2.subtotal > 0){
        var inote = document.createElement('div');
        inote.className = 'free-note';
        var left = euros(FREE_SHIPPING_INTL_AT - t2.subtotal);
        var nl = window.NEG_LANG;
        inote.textContent = nl === 'lv' ? ('Līdz bezmaksas piegādei pietrūkst ' + left)
          : (nl === 'en' ? ('Free shipping: ' + left + ' to go') : ('Iki nemokamo siuntimo į užsienį trūksta ' + left));
        footerEl.appendChild(inote);
      }

      var subRow = document.createElement('div');
      subRow.className = 'totals-row';
      subRow.innerHTML = '<span>Prekės</span><span>' + euros(t2.gross) + '</span>';
      footerEl.appendChild(subRow);

      if(t2.discount > 0){
        var discRow = document.createElement('div');
        discRow.className = 'totals-row';
        var wl = window.NEG_LANG;
        var discLabel = t2.welcome
          ? (wl === 'lv' ? 'Sveiciena atlaide (−10 %)' : (wl === 'en' ? 'Welcome discount (−10 %)' : 'Sveikinimo nuolaida (−10 %)'))
          : 'Nuolaida (2+ vnt.)';
        discRow.innerHTML = '<span>' + discLabel + '</span><span>−' + euros(t2.discount) + '</span>';
        footerEl.appendChild(discRow);
      }

      var shipRow = document.createElement('div');
      shipRow.className = 'totals-row';
      shipRow.innerHTML = '<span>Pristatymas</span><span>' + (t2.freeShip ? 'Nemokamas' : euros(t2.shipCost)) + '</span>';
      footerEl.appendChild(shipRow);

      var totalRow = document.createElement('div');
      totalRow.className = 'totals-row total';
      totalRow.innerHTML = '<span>Viso</span><span>' + euros(t2.total) + '</span>';
      footerEl.appendChild(totalRow);

      var hasCustom = cart.items.some(function(it){ return !!it.custom; });
      var dn = document.createElement('div');
      dn.className = 'trust-note';
      var dTime = cart.shipMethod === 'intl' ? L3('7–14 darbo dienų', '7–14 darba dienas', '7–14 working days') : L3('iki 7 darbo dienų', 'līdz 7 darba dienām', 'up to 7 working days');
      dn.innerHTML = '<b>' + L3('Pristatymas', 'Piegāde', 'Delivery') + ':</b> ' + dTime +
        (hasCustom ? ' + ' + L3('2–3 darbo dienos individualaus dizaino gamybai', '2–3 darba dienas individuālā dizaina ražošanai', '2–3 working days to make your custom design') : '') +
        '<br>' + (STRIPE_ON ? L3('14 dienų grąžinimas · Saugus apmokėjimas kortele arba per Paysera', '14 dienu atgriešana · Droša apmaksa ar karti vai Paysera', '14-day returns · Secure payment by card or via Paysera') : L3('14 dienų grąžinimas · Saugus apmokėjimas per Paysera', '14 dienu atgriešana · Droša apmaksa ar Paysera', '14-day returns · Secure payment via Paysera'));
      footerEl.appendChild(dn);

      var payErr = document.createElement('div');
      payErr.className = 'pay-error'; payErr.style.display = 'none';
      footerEl.appendChild(payErr);

      var payBtn = document.createElement('button');
      payBtn.type = 'button';
      payBtn.className = 'btn';
      if(STRIPE_ON){
        payBtn.textContent = L3('Mokėti kortele / Apple Pay / Google Pay', 'Maksāt ar karti / Apple Pay / Google Pay', 'Pay by card / Apple Pay / Google Pay');
        payBtn.addEventListener('click', function(){ startPayseraCheckout(payBtn, payErr, 'stripe'); });
        footerEl.appendChild(payBtn);
        var payBtn2 = document.createElement('button');
        payBtn2.type = 'button';
        payBtn2.className = 'btn ghost'; payBtn2.style.marginTop = '8px';
        payBtn2.textContent = 'Apmokėti su Paysera';
        payBtn2.addEventListener('click', function(){ startPayseraCheckout(payBtn2, payErr, 'paysera'); });
        footerEl.appendChild(payBtn2);
      } else {
        payBtn.textContent = 'Apmokėti su Paysera';
        payBtn.addEventListener('click', function(){ startPayseraCheckout(payBtn, payErr); });
        footerEl.appendChild(payBtn);
      }
    }
  }

  var payBusy = false;
  function startPayseraCheckout(btn, errEl, provider){
    if(payBusy) return;
    errEl.style.display = 'none';

    var buyerErr = buyerFieldsError();
    if(buyerErr){
      errEl.style.display = 'block';
      errEl.textContent = buyerErr;
      return;
    }

    var t0 = totals();
    if(typeof fbq === 'function'){
      fbq('track', 'InitiateCheckout', {
        content_ids: cart.items.map(itemCid),
        content_type: 'product', num_items: t0.count, value: t0.total, currency: 'EUR'
      });
    }

    var originalText = btn.textContent;
    payBusy = true;
    btn.disabled = true;
    btn.textContent = 'Kraunama...';

    var payload = {
      items: cart.items.map(function(it){ return { id: it.productId, size: it.size, qty: it.qty, variant: it.variant || '', color: it.color || undefined, custom: it.custom || undefined }; }),
      shipping: cart.shipMethod,
      buyer: cart.buyer,
      cartId: cart.cartId,
      lang: NLG,
      welcome: getWelcome() || undefined,
      provider: provider === 'stripe' ? 'stripe' : undefined,
      ref: (typeof window.cyfroRef === 'function' && window.cyfroRef()) || undefined
    };

    fetch('/api/create-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function(r){ return r.json().then(function(data){ return { ok: r.ok, data: data }; }); })
      .then(function(res){
        if(!res.ok || !res.data || !res.data.url){
          var apiErr = new Error((res.data && res.data.error) || 'Nepavyko sukurti mokėjimo');
          apiErr.welcomeInvalid = !!(res.data && res.data.welcomeInvalid);
          throw apiErr;
        }
        // Prieš išeinant į Paysera, pasižymime šio užsakymo duomenis, kad
        // grįžus (jei apmokėjimas pavyks) galėtume nusiųsti 'Purchase' Meta
        // pikselio įvykį - žr. žemiau, prie "?order=success" tikrinimo.
        try{
          localStorage.setItem('kyfro-pending-purchase', JSON.stringify({
            reference: res.data.reference,
            content_ids: cart.items.map(itemCid),
            num_items: t0.count, value: t0.total, currency: 'EUR'
          }));
        }catch(e){}
        window.location.href = res.data.url;
      })
      .catch(function(err){
        if(err && err.welcomeInvalid){
          // Kodas nebegalioja (panaudotas ar klaidingas) - pašaliname ir perskaičiuojame krepšelį.
          try{ localStorage.removeItem('kyfro-welcome'); }catch(e){}
          renderCart();
          payBusy = false;
          var pe = footerEl.querySelector('.pay-error');
          if(pe){
            var l2 = window.NEG_LANG;
            pe.style.display = 'block';
            pe.textContent = l2 === 'lv' ? 'Atlaides kods vairs nav derīgs — summa pārrēķināta. Spied „Apmaksāt“ vēlreiz.'
              : (l2 === 'en' ? 'The discount code is no longer valid — the total was updated. Press pay again.'
              : 'Nuolaidos kodas nebegalioja – suma perskaičiuota. Paspausk „Apmokėti“ dar kartą.');
          }
          return;
        }
        payBusy = false;
        btn.disabled = false;
        btn.textContent = originalText;
        errEl.style.display = 'block';
        errEl.textContent = 'Nepavyko pradėti apmokėjimo. Bandykite dar kartą arba susisiekite su mumis. (' + (err && err.message ? err.message : 'klaida') + ')';
      });
  }

  renderCart();
  // Gavus sveikinimo kodą (assets/welcome.js) - atnaujiname krepšelį.
  window.addEventListener('kyfro-welcome', function(){ renderCart(); });

  // Prekes atvaizduojame TIK KARTĄ - kai turime naujausius duomenis (arba kai
  // aišku, kad jų negausime laiku), kad puslapio įkėlimo metu nebūtų matoma
  // sena/numatytoji prekių versija prieš tikrąją (tas "blyksėjimas").
  var productsRendered = false;
  function renderProductsOnce(list){
    if(productsRendered) return;
    productsRendered = true;
    if(Array.isArray(list) && list.length > 0){
      PRODUCTS = list;
      pruneStaleCartItems();
    }
    renderProducts();
    renderCart();
  }

  // Jei admin panelėje prekė buvo ištrinta ir sukurta iš naujo (gauna naują
  // vidinį ID), o pirkėjo telefone jau buvo įdėta SENA jos versija - tokia
  // "negyva" krepšelio eilutė vėliau sukeldavo apmokėjimo klaidą "Neteisinga
  // prekė krepšelyje". Čia tokias eilutes tyliai pašaliname, kai turime
  // tikrą, gyvą prekių sąrašą.
  function pruneStaleCartItems(){
    var validIds = {};
    PRODUCTS.forEach(function(p){ validIds[p.id] = true; });
    var before = cart.items.length;
    cart.items = cart.items.filter(function(it){
      if(it && it.custom) return /^custom-(hoodie|tee)$/.test(String(it.productId)) && !!it.custom.preview;
      return validIds[it && it.productId] && !(it.variant === 'tee' && !teeImgs(PRODUCTS.filter(function(p){ return p.id === it.productId; })[0]));
    });
    if(cart.items.length !== before) saveCart();
  }

  function loadProducts(){
    fetch('/api/products')
      .then(function(r){ return r.ok ? r.json() : Promise.reject(new Error('bad response')); })
      .then(function(data){ renderProductsOnce(data); })
      .catch(function(){ renderProductsOnce(DEFAULT_PRODUCTS); /* serveris/duomenys dar nesukonfigūruoti */ });
  }
  loadProducts();
  // Jei serverio atsakymas užtrunka (lėtas ryšys), po 1.2s rodome bent
  // numatytąsias prekes, kad puslapis neliktų tuščias per ilgai.
  setTimeout(function(){ renderProductsOnce(DEFAULT_PRODUCTS); }, 1200);

  // Sugrįžus iš Paysera su sėkmingu apmokėjimu (?order=success), nusiunčiame
  // Meta pikselio 'Purchase' įvykį pagal prieš tai (startPayseraCheckout)
  // pasižymėtus šio užsakymo duomenis, ir išvalome krepšelį.
  //
  // SVARBU: jei apmokėjimas NEPAVYKO arba buvo atšauktas (?order=failed /
  // ?order=cancelled), anksčiau localStorage įrašas likdavo "pakibęs" -
  // jei tas pats žmogus tame pačiame telefone/naršyklėje vėliau kada nors
  // atsidarytų nuorodą su "?order=success" (pvz. iš seno bookmark'o, istorijos,
  // ar tiesiog pakeitęs adresą), būtų nusiųstas KLAIDINGAS 'Purchase' įvykis
  // Meta - nors realaus apmokėjimo nebūta. Dabar tokiu atveju įrašą iškart
  // išvalome, nelaukdami sėkmės.
  (function(){
    var params = new URLSearchParams(location.search);
    var orderStatus = params.get('order');
    if(orderStatus === 'failed' || orderStatus === 'cancelled'){
      try{ localStorage.removeItem('kyfro-pending-purchase'); }catch(e){}
      return;
    }
    if(orderStatus !== 'success') return;
    try{
      var raw = localStorage.getItem('kyfro-pending-purchase');
      if(raw){
        var pending = JSON.parse(raw);
        var hasValidData = pending && Array.isArray(pending.content_ids) &&
          pending.content_ids.length > 0 && Number(pending.value) > 0;
        if(hasValidData && typeof fbq === 'function'){
          fbq('track', 'Purchase', {
            content_ids: pending.content_ids, content_type: 'product',
            num_items: pending.num_items, value: pending.value, currency: pending.currency || 'EUR'
          });
        }
        localStorage.removeItem('kyfro-pending-purchase');
      }
    }catch(e){}
    cart.items = [];
    cart.cartId = newCartId();   // naujas krepšelis po sėkmingo užsakymo
    cart.synced = false;
    saveCart();
    renderCart();
  })();

  // Atėjus iš "Paslėpk savo tekstą" puslapio (custom.html) - iškart atidarome krepšelį.
  if(location.hash === '#krepselis'){
    try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){}
    setTimeout(openCart, 500);
  }

  // Iššokantis langas "-10 % pirmam užsakymui" (įkeliamas atskirai).
  (function(){
    /* Kyfro: sveikinimo langas kol kas išjungtas */
  })();

  // Atidarius nuorodą iš priminimo laiško (?cart=<id>) - atkuriame krepšelį.
  (function(){
    var id = new URLSearchParams(location.search).get('cart');
    if(!id || !/^[a-f0-9]{24}$/.test(id)) return;
    fetch('/api/cart-get?id=' + id)
      .then(function(r){ return r.json(); })
      .then(function(d){
        try{ history.replaceState(null, '', location.pathname); }catch(e){}
        if(!d || !d.items || !d.items.length) return;
        cart.items = d.items.map(function(it){ return { productId: it.id, size: it.size, variant: it.variant || '', color: it.color || undefined, qty: it.qty, custom: it.custom || undefined }; });
        cart.cartId = id;
        if(d.email && !cart.buyer.email) cart.buyer.email = d.email;
        if(d.name && !cart.buyer.name) cart.buyer.name = d.name;
        saveCart();
        renderCart();
        setTimeout(openCart, 700);
      })
      .catch(function(){});
  })();
})();
