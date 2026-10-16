// Thrifty Thesis Living — data layer
// Reads products/content from the Apps Script endpoint (JSONP), caches them for
// instant paint, queues order/query submissions offline, posts them when possible.
// Works with zero config: falls back to built-in demo data until TTL_API is set.

const TTL_API = 'https://script.google.com/macros/s/AKfycbzbLcVAGTcWJmLG57OjvCH7_Webl8JF8VTyCHZnXQrFZgk7BCYo0Tnm3mM9tKUQ5Umv8w/exec'; // <- paste the deployed Apps Script /exec URL here

const TTL_DEFAULTS = {
  products: [
    {id:'p1', name:'Memory Book — Small', category:'books', price:149, badge:'Pocket size', note:'Fits in one hand. ~20 pages for little moments.', image:'memory-book-small.jpg'},
    {id:'p2', name:'Memory Book — Medium', category:'books', price:249, badge:'Most loved', note:'The classic. ~40 pages, photos and letters.', image:'memory-book-medium.jpg'},
    {id:'p3', name:'Memory Book — Large', category:'books', price:349, badge:'Big gift', note:'The whole story. ~60 pages, big photos.', image:'memory-book-large.jpg'},
    {id:'p4', name:'Customized Keychain', category:'keychains', price:99, badge:'Made to order', note:'Your name or word, engraved and hand-finished on wood. Tell us exactly what it should say in the customisation note.', image:'keychain.jpg'},
    {id:'p5', name:'Magic Mirror', category:'mirrors', price:499, badge:'Lights up', note:'Your photo hidden inside a warm-lit mirror. Bring us the photo — we do the rest.', image:'magic-mirror.jpg'},
  ],
  content: {
    whatsapp: '919999999999',
    whatsapp_display: '+91 99999 99999 (demo number)',
    instagram: '@thriftythesisliving (demo handle)',
    location: 'Gandhi Bazaar, Stall 14 — near the flower shops (demo address)',
    about_story: 'Thrifty Thesis Living began as one small stall and one big idea: the best gifts are the ones made for one person in particular. Every memory book is bound by hand, every keychain finished to order, every mirror fitted with your photo.\n\nWe are a tiny team, and that is the point — your keepsake passes through our hands, not a production line.',
    faqs: JSON.stringify([
      {q:'How do I place an order?', a:'Add your items to your order, fill in your name, phone number and customisation notes, and place the order. Send it to us on WhatsApp when prompted — we confirm every order personally.'},
      {q:'How long does a keepsake take?', a:'Most pieces are ready in 3–5 days. Memory books with lots of photos can take a little longer — we tell you the exact date when we confirm your order.'},
      {q:'How do I get my order?', a:'Pick it up at the stall, or ask about local delivery when you order — we confirm what is possible for your area on WhatsApp.'},
      {q:'How do I pay?', a:'We confirm the total and payment details when we confirm your order — nothing is charged on the website.'},
      {q:'Can I send photos for my book or mirror?', a:'Yes — after you place your order, we chat on WhatsApp and you can send your photos there. We only use them for your keepsake.'},
      {q:'Do you take bulk or return-gift orders?', a:'We do — birthdays, weddings and housewarmings are our favourite. Message us through the contact form below with your date and quantity and we will work it out together.'},
    ]),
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

  function readCache() {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c && c.products) return c; } catch(e) {}
    return null;
  }
  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({products:data.products, content:data.content, at:Date.now()})); } catch(e) {}
  }

  // resolves fast with cache/defaults, then revalidates in the background
  async function load({onRefresh} = {}) {
    const cached = readCache();
    const first = cached || TTL_DEFAULTS;
    if (TTL_API) {
      jsonp({action:'getData'}).then(data => {
        if (data && data.ok) {
          writeCache(data);
          if (onRefresh) onRefresh({products:data.products, content:data.content});
        }
      }).catch(() => {});
    }
    return first;
  }

  async function refresh() {
    const data = await jsonp({action:'getData'});
    if (data && data.ok) { writeCache(data); return {products:data.products, content:data.content}; }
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

  async function flushQueue() {
    const q = queue(); if (!q.length || !TTL_API) return 0;
    const remaining = [];
    let sent = 0;
    for (const item of q) {
      try { await postOnce(item); sent++; } catch(e) { remaining.push(item); }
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
  async function adminList(token) { return jsonp({action:'adminList', token}); }
  async function adminGetUpload(token, upload_id) { return jsonp({action:'adminGetUpload', token, upload_id}); }

  addEventListener('online', () => flushQueue());

  return { load, refresh, submit, flushQueue, queue, admin, adminList, adminGetUpload,
           ownerWhatsApp(content) { return (content && content.whatsapp) || TTL_DEFAULTS.content.whatsapp; } };
})();
