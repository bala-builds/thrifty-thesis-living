// Thrifty Thesis Living — data layer
// Reads products/content from the Apps Script endpoint (JSONP), caches them for
// instant paint, queues order/query submissions offline, posts them when possible.
// Works with zero config: falls back to built-in demo data until TTL_API is set.

const TTL_API = 'https://thrifty-thesis-api.contact-invgen.workers.dev'; // <- paste the deployed Apps Script /exec URL here

const TTL_DEFAULTS = {
  products: [
    {id:'p1', name:'Memory Book — Small', category:'books', price:749, badge:'Best seller', note:'Perfect for notes, quotes, photos and little memories.', image:'memory-book-small.jpg'},
    {id:'p2', name:'Memory Book — Medium', category:'books', price:1249, badge:'Most popular', note:'More space for captions, photos and full stories.', image:'memory-book-medium.jpg'},
    {id:'p3', name:'Memory Book — Large', category:'books', price:1799, badge:'Premium', note:'Best for big stories — long letters, lots of photos.', image:'memory-book-large.jpg'},
    {id:'p4', name:'Customized Keychain', category:'keychains', price:749, badge:'Made to order', note:'Turn your favourite moments into everyday keepsakes. Personalized keychains made with love, just for you.', image:'keychain.jpg'},
    {id:'p5', name:'Magic Mirror', category:'mirrors', price:1299, badge:'Lights up', note:'Compact, elegant and personalized — a little magic to keep in your pocket or bag.', image:'magic-mirror.jpg'},
  ],
  content: {
    whatsapp: '919999999999',
    whatsapp_display: '+91 99999 99999',
    instagram: '@thriftythesisliving',
    email: 'thriftythesisliving@gmail.com',
    location: 'Gandhi Bazaar, Stall 14 — near the flower shops',
    about_story: "Thrifty Thesis Living began as a small stall with a big idea: to turn everyday moments into timeless keepsakes. Each piece is made by hand, with care, for the people who make life special.",
    faqs: "[{\"q\": \"How do I place an order?\", \"a\": \"Add your items to your order, fill in your name, phone number and customisation notes, and place the order. Send it to us on WhatsApp when prompted — we confirm every order personally.\"}, {\"q\": \"How long does it take to dispatch?\", \"a\": \"Most pieces are ready in 3–5 days. Memory books with lots of photos can take a little longer — we tell you the exact date when we confirm your order.\"}, {\"q\": \"Can I request a custom design?\", \"a\": \"Yes — that is our favourite kind of order. Tell us your idea in the customisation note when you order, or message us through the contact form and we will work it out together.\"}, {\"q\": \"Do you take bulk or event orders?\", \"a\": \"We do — birthdays, weddings and housewarmings are our favourite. Message us through the contact form below with your date and quantity and we will work it out together.\"}, {\"q\": \"What if I want to make changes after ordering?\", \"a\": \"Message us on WhatsApp with your order ID as soon as possible. Since every piece is made by hand, we can usually adjust names, dates and photos before we start crafting.\"}]",
    reviews: "[{\"quote\": \"The memory book I ordered was absolutely beautiful. So well handmade and full of love!\", \"name\": \"Aishwarya\", \"stars\": 5}, {\"quote\": \"The keychain was the perfect gift. Amazing quality and super cute!\", \"name\": \"Rohan\", \"stars\": 5}, {\"quote\": \"The magic mirror is so elegant! Loved the packaging and attention to detail.\", \"name\": \"Sneha\", \"stars\": 5}]",
  },
};

const TTL = window.TTL = (() => {
  const CACHE_KEY = 'ttl_store_cache_v1';
  const QUEUE_KEY = 'ttl_pending_v1';
  let cbSeq = 0;

  function jsonp(params, timeoutMs = 12000) {
    return new Promise((resolve, reject) => {
      if (!TTL_API) return reject(new Error('no api'));
      const cb = 'ttlJsonp' + (++cbSeq);
      const s = document.createElement('script');
      const to = setTimeout(() => { cleanup(); reject(new Error('timeout')); }, timeoutMs);
      function cleanup() { try { delete window[cb]; } catch(e) { window[cb] = undefined; } s.remove(); clearTimeout(to); }
      window[cb] = data => { cleanup(); resolve(data); };
      s.onerror = () => { cleanup(); reject(new Error('network')); };
      const qs = Object.entries(params).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      s.src = `${TTL_API}?callback=${cb}&${qs}`;
      document.head.appendChild(s);
    });
  }

  // fetch-first GET (Apps Script redirects are followed natively); JSONP as fallback
  async function apiGet(params) {
    const qs = Object.entries(params).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    try {
      const r = await fetch(`${TTL_API}?${qs}`, { redirect: 'follow' });
      if (r.ok) return await r.json();
    } catch(e) {}
    return jsonp(params);
  }

  function readCache() {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c && c.products) return c; } catch(e) {}
    return null;
  }
  function csOn(content) { return !!(content && String(content.coming_soon) === 'on'); }
  function applyCs(content) { try { document.documentElement.dataset.cs = csOn(content) ? 'on' : 'off'; } catch(e) {} }
  function writeCache(data) {
    applyCs(data.content);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({products:data.products, content:data.content, features:data.features||null, at:Date.now()})); } catch(e) {}
  }

  // resolves fast with cache/defaults, then revalidates in the background
  async function load({onRefresh} = {}) {
    const cached = readCache();
    applyCs(cached && cached.content);
    const first = cached || { products: [], content: {}, features: null }; // never show made-up prices before real data
    if (TTL_API) {
      apiGet({action:'getData'}).then(data => {
        if (data && data.ok) {
          writeCache(data);
          if (onRefresh) onRefresh({products:data.products, content:data.content, features:data.features});
        }
      }).catch(() => {});
    }
    return first;
  }

  async function refresh() {
    const data = await apiGet({action:'getData'});
    if (data && data.ok) { writeCache(data); return {products:data.products, content:data.content, features:data.features}; }
    throw new Error(data && data.error || 'getData failed');
  }

  // ---- submission queue (orders + queries) ----
  function queue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY)) || []; } catch(e) { return []; } }
  function saveQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch(e) {} }

  function postOnce(item) {
    if (!TTL_API) return Promise.reject(new Error('no api'));
    return fetch(TTL_API, {
      method: 'POST', mode: 'no-cors',
      headers: {'Content-Type': 'text/plain;charset=utf-8'},
      body: JSON.stringify(item),
    });
  }

  async function submit(action, fields) {
    const item = {action, ...fields, _at: new Date().toISOString()};
    if (!TTL_API) { const q = queue(); q.push(item); saveQueue(q); return {queued:true}; }
    try { await postOnce(item); return {sent:true}; }
    catch(e) { const q = queue(); q.push(item); saveQueue(q); return {queued:true}; }
  }

  // Fresh read of the shop state (never the cache). known=false means we could not check.
  async function freshState() {
    try { const d = await apiGet({action:'getData'}); if (d && d.ok) { writeCache(d); return { known: true, on: csOn(d.content) }; } } catch(e) {}
    return { known: false, on: false };
  }
  function comingSoon() { const c = readCache(); return csOn(c && c.content); }

  // Place an order and read the shop's answer. status: accepted | refused | unknown
  async function submitOrderConfirmed(fields) {
    const item = { action: 'submitOrder', ...fields, _at: new Date().toISOString() };
    try {
      const d = await postJSON(item);
      if (d && d.ok) return { status: 'accepted' };
      return { status: 'refused', paused: /paused/i.test((d && d.error) || ''), error: (d && d.error) || 'refused' };
    } catch(e) { return { status: 'unknown' }; }
  }
  // Keep an order we could not confirm, to retry later with the same order id (held, never deleted).
  function holdOrder(fields) { const q = queue(); q.push({ action: 'submitOrder', ...fields, _at: new Date().toISOString() }); saveQueue(q); }

  async function flushQueue() {
    const q = queue(); if (!q.length || !TTL_API) return 0;
    if (comingSoon()) return 0; // ordering paused: hold queued orders, do not send or delete
    const remaining = [];
    let sent = 0;
    for (const item of q) {
      try {
        if (item.action === 'submitOrder') {
          const d = await postJSON(item);
          if (d && d.ok) sent++; else remaining.push(item);   // refused: keep held
        } else { await postOnce(item); sent++; }
      } catch(e) { remaining.push(item); }
    }
    saveQueue(remaining);
    return sent;
  }

  // ---- admin (token-checked on the server) ----
  async function admin(action, token, fields = {}) {
    const item = {action, token, ...fields};
    await postOnce(item); // no-cors: we can't read the reply; confirm via refresh()
    return {sent:true};
  }
  async function adminList(token) { return apiGet({action:'adminList', token}); }
  async function adminListProducts(token) { return apiGet({action:'adminListProducts', token}); }
  async function adminGetUpload(token, upload_id) { return apiGet({action:'adminGetUpload', token, upload_id}); }


  // ---- v2 features (customization, photos, tracking). Absent on the old backend. ----
  function features() { const c = readCache(); return (c && c.features) || {}; }

  const CUSTOM_DEFAULTS = {
    books: {name:1, name_max:15, photos:10, photoReq:0, design:['Classic','Floral','Minimal'], note:1},
    keychains: {name:1, name_max:15, photos:1, photoReq:0, design:['Classic','Floral','Minimal'], note:1},
    mirrors: {name:1, name_max:15, photos:1, photoReq:0, design:['Classic','Floral','Minimal'], note:1},
  };
  function customCfg(p) {
    let c = null;
    try { if (p && p.custom) c = JSON.parse(p.custom); } catch(e) {}
    const d = CUSTOM_DEFAULTS[p && p.category] || {name:0, photos:0, photoReq:0, design:[], note:1};
    c = Object.assign({}, d, c || {});
    c.design = (Array.isArray(c.design) ? c.design : []).map(x => String(x).trim()).filter(Boolean);
    c.photos = Math.max(0, Math.min(10, Number(c.photos) || 0));
    c.name = Number(c.name) || 0;
    c.book = normBook(c.book);
    if (c.book) { c.photos = c.book.options.reduce((m, o) => Math.max(m, o.images), 0); c.photoReq = 1; }
    return c;
  }

  // Memory-book model: admin sets images per page and the allowed total-image options, each with its own final price.
  // pages = ceil(images / per_page); a book needs at least MIN_PAGES pages. Anything incomplete is listed in issues
  // and is NOT offered; it never falls back to the old fixed price.
  const MIN_PAGES = 4, MAX_IMAGES = 60;
  function normBook(b) {
    if (!b || typeof b !== 'object') return null;
    const per = Math.floor(Number(b.per_page));
    const out = { per_page: per > 0 ? per : 0, options: [], issues: [] };
    if (!(per > 0)) out.issues.push('Images per page is not set');
    (Array.isArray(b.options) ? b.options : []).forEach(o => {
      const images = Math.floor(Number(o && o.images)), price = Number(o && o.price);
      if (!(images > 0) || images > MAX_IMAGES) { out.issues.push('Invalid image count: ' + (o && o.images)); return; }
      if (!(price > 0)) { out.issues.push(images + ' images: price not set'); return; }
      if (!(per > 0)) return;
      const pages = Math.ceil(images / per);
      if (pages < MIN_PAGES) { out.issues.push(images + ' images = ' + pages + ' page' + (pages === 1 ? '' : 's') + ' (minimum ' + MIN_PAGES + ')'); return; }
      out.options.push({ images, price, pages });
    });
    out.options.sort((a, z) => a.images - z.images);
    if (!out.options.length) out.issues.push('No usable options');
    out.ok = out.options.length > 0;
    return out;
  }
  function bookFor(name) {
    const c = readCache(); if (!c) return null;
    const p = (c.products || []).find(x => x.name === name);
    return p ? customCfg(p).book : null;
  }

  // shrink a photo on the device before upload (about 1600px JPEG)
  function drawToJpeg(src, w, h, maxDim, quality) {
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return { b64: c.toDataURL('image/jpeg', quality).split(',')[1], w, h };
  }
  function viaImg(url, maxDim, quality) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { try { res(drawToJpeg(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim, quality)); } catch(e) { rej(e); } };
      img.onerror = () => rej(new Error('img decode'));
      img.src = url;
    });
  }
  function readB64(file) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('read')); fr.readAsDataURL(file); });
  }
  // shrink a photo on the device before upload (about 1600px JPEG). Tries several decoders before giving up.
  async function shrinkImage(file, maxDim = 1600, quality = 0.82) {
    if (!file || !file.size) throw new Error('This file is empty. Please choose the screenshot again');
    let lastErr;
    const url = URL.createObjectURL(file);
    try { return await viaImg(url, maxDim, quality); } catch(e) { lastErr = e; } finally { URL.revokeObjectURL(url); }
    if (typeof createImageBitmap === 'function') {
      try { const bm = await createImageBitmap(file); const r = drawToJpeg(bm, bm.width, bm.height, maxDim, quality); try { bm.close(); } catch(e) {} return r; } catch(e) { lastErr = e; }
    }
    try { const du = await readB64(file); return await viaImg(du, maxDim, quality); } catch(e) { lastErr = e; }
    throw new Error('Could not read this file (' + (file.type || 'unknown type') + ', ' + Math.round(file.size / 1024) + ' KB). Please choose a normal screenshot or photo (JPG or PNG)');
  }

  async function postJSON(item) {
    const r = await fetch(TTL_API, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(item) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function uploadPhoto(fields) {
    let last;
    for (let i = 0; i < 3; i++) {
      try { const d = await postJSON({action:'uploadPhoto', ...fields}); if (d && d.ok) return d; last = new Error((d && d.error) || 'upload failed'); if (d && d.error && /large|limit|too many|bad/.test(d.error)) break; }
      catch(e) { last = e; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
    throw last || new Error('upload failed');
  }
  // Payment proof upload adapter (swap this one function to change storage backend)
  async function uploadProof(fields) {
    const d = await postJSON({ action: 'uploadProof', ...fields });
    if (!(d && d.ok)) throw new Error((d && d.error) || 'upload failed');
    return d;
  }
  async function photoCount(order_id) { const d = await apiGet({action:'photoCount', order_id}); return d && d.ok ? d.count : null; }
  async function trackOrder(order_id, phone) { return apiGet({action:'trackOrder', order_id, phone}); }
  async function adminSetStatus(token, order_id, fields) { return postJSON({action:'adminSetStatus', token, order_id, ...fields}); }
  async function adminGetPhoto(token, file_id) { return apiGet({action:'adminGetPhoto', token, file_id}); }

  applyCs((readCache() || {}).content);
  addEventListener('online', () => flushQueue());

  return { load, refresh, submit, flushQueue, queue, admin, adminList, adminListProducts, adminGetUpload,
           features, customCfg, normBook, bookFor, MIN_PAGES, shrinkImage, uploadPhoto, uploadProof, freshState, comingSoon, submitOrderConfirmed, holdOrder, photoCount, trackOrder, adminSetStatus, adminGetPhoto,
           ownerWhatsApp(content) { return (content && content.whatsapp) || TTL_DEFAULTS.content.whatsapp; } };
})();

/* ttl-cs-price-redact: while Coming soon is on, public pages render no price text (the CSS label is the only price content). Admin sessions are unaffected. */
(function(){
  var SEL='.price,.pick-price,.sline-price,.li-price';
  function active(){ try { return TTL.comingSoon() && !document.documentElement.hasAttribute('data-admin'); } catch(e){ return false; } }
  function clean(){ if(!active()) return; document.querySelectorAll(SEL).forEach(function(e){ if(e.textContent!=='') e.textContent=''; }); }
  function start(){ clean(); new MutationObserver(clean).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-cs']}); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();
