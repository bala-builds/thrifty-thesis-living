/* PREVIEW ONLY: fake store backend inside the browser. Nothing here touches the real store, sheet or Drive. */
(function(){
  const FX = {"ok": true, "products": [{"id": "p1", "name": "Memory Book \u2014 Small", "category": "books", "price": 199, "badge": "Best seller", "note": "Perfect for notes, quotes, photos and little memories.", "image": "memory-book-small.jpg", "custom": "", "visible": "yes", "sort": 1}, {"id": "p2", "name": "Memory Book \u2014 Medium", "category": "books", "price": 249, "badge": "Most popular", "note": "More space for captions, photos and full stories.", "image": "memory-book-medium.jpg", "custom": "", "visible": "yes", "sort": 2}, {"id": "p3", "name": "Memory Book \u2014 Large", "category": "books", "price": 299, "badge": "Premium", "note": "Best for big stories \u2014 long letters, lots of photos.", "image": "memory-book-large.jpg", "custom": "", "visible": "yes", "sort": 3}, {"id": "p4", "name": "QR Keychain", "category": "keychains", "price": 89, "badge": "Made to order", "note": "Turn your favourite moments into everyday keepsakes. Personalized keychains made with love, just for you.", "image": "keychain.jpg", "custom": "", "visible": "yes", "sort": 4}, {"id": "p5", "name": "Magic Mirror", "category": "mirrors", "price": 349, "badge": "Lights up", "note": "Compact, elegant and personalized \u2014 a little magic to keep in your pocket or bag.", "image": "magic-mirror.jpg", "custom": "", "visible": "yes", "sort": 5}, {"id": "pmvfe6w0j", "name": "Customised keychains", "category": "keychains", "price": 129, "badge": "Most popular", "note": "Memories all the way with us\n", "image": "", "custom": "", "visible": "yes", "sort": 6}, {"id": "pmvfeavi4", "name": "Transformed  customised keychains", "category": "keychains", "price": 159, "badge": "Made to order", "note": "", "image": "", "custom": "", "visible": "yes", "sort": 7}, {"id": "pmvfecegb", "name": "Transformed Magic Mirrors", "category": "mirrors", "price": 399, "badge": "Premium", "note": "Something which lights up your mood ", "image": "", "custom": "", "visible": "yes", "sort": 8}], "content": {"whatsapp": "+91 9381132279", "whatsapp_display": "+91 9381132279", "instagram": "thrifty_thesis_living", "location": "IIT Jodhpur", "about_story": "Thrifty Thesis Living began as a small stall with a big idea: to turn everyday moments into timeless keepsakes. Each piece is made by hand, with care, for the people who make life special.", "faqs": "[{\"q\":\"How do I place an order?\",\"a\":\"Add your items to your order, fill in your name, phone number and customisation notes, and place the order. Send it to us on WhatsApp when prompted \u2014 we confirm every order personally.\"},{\"q\":\"How long does it take to dispatch?\",\"a\":\"Most pieces are ready in 3\u20135 days. Memory books with lots of photos can take a little longer \u2014 we tell you the exact date when we confirm your order.\"},{\"q\":\"Can I request a custom design?\",\"a\":\"Yes \u2014 that is our favourite kind of order. Tell us your idea in the customisation note when you order, or message us through the contact form and we will work it out together.\"},{\"q\":\"Do you take bulk or event orders?\",\"a\":\"We do \u2014 birthdays, weddings and housewarmings are our favourite. Message us through the contact form below with your date and quantity and we will work it out together.\"},{\"q\":\"What if I want to make changes after ordering?\",\"a\":\"Message us on WhatsApp with your order ID as soon as possible. Since every piece is made by hand, we can usually adjust names, dates and photos before we start crafting.\"},{\"q\":\"Is this service available only to students of IIT Jodhpur?\",\"a\":\"No, our service is open to everyone. Anyone can place an order, and we deliver to customers regardless of their institution or location.\"}]", "email": "ttl.vgrs@gmail.com", "reviews": "[{\"name\":\"Aishwarya\",\"quote\":\"The memory book I ordered was absolutely beautiful. So well handmade and full of love!\",\"stars\":5},{\"name\":\"Rohan\",\"quote\":\"The keychain was the perfect gift. Amazing quality and super cute!\",\"stars\":5},{\"name\":\"Sneha\",\"quote\":\"The magic mirror is so elegant! Loved the packaging and attention to detail.\",\"stars\":5}]"}, "features": {"v": 2, "photos": true, "track": true, "status": true}};
  const DEMO = { 'Memory Book — Small': { per_page: 2, options: [{images:12,price:111},{images:16,price:222}] },
    'Memory Book — Medium': { per_page: 2, options: [{images:16,price:333},{images:20,price:444}] },
    'Memory Book — Large': { per_page: 3, options: [{images:24,price:555},{images:30,price:666}] } };
  FX.products.forEach(pr => { if (DEMO[pr.name]) pr.custom = JSON.stringify({ book: DEMO[pr.name] }); });
  const KEY = 'pv_state_v2';
  FX.content.whatsapp='+91 0000000000'; FX.content.whatsapp_display='(preview number)';
  const st = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return s; } catch(e) {} return { products: FX.products, content: FX.content, orders: [], proofs: {}, photos: {} }; })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e) {} };
  const out = o => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const real = window.fetch.bind(window);
  function handle(p) {
    const a = p.action;
    const rest = Object.assign({}, FX); delete rest.products; delete rest.content;
    if (a === 'getData') return Object.assign({}, rest, { ok: true, products: st.products.filter(x => x.visible !== 'no'), content: st.content });
    if (a === 'adminList') return { ok: true, orders: st.orders, queries: [], photos: [] };
    if (a === 'adminListProducts') return { ok: true, products: st.products };
    if (a === 'adminSaveProduct') { const i = st.products.findIndex(x => String(x.id) === String(p.id)); const row = Object.assign({}, i >= 0 ? st.products[i] : {}, p); delete row.action; delete row.token; if (i >= 0) st.products[i] = row; else st.products.push(row); save(); return { ok: true }; }
    if (a === 'adminDeleteProduct') { st.products = st.products.filter(x => String(x.id) !== String(p.id)); save(); return { ok: true }; }
    if (a === 'adminSetContent') { st.content[p.key] = p.value; save(); return { ok: true }; }
    if (a === 'adminSetStatus') { const o = st.orders.find(x => x.order_id === p.order_id); if (o) { if (p.status) o.status = p.status; if (p.payment) o.payment = p.payment; } save(); return { ok: true }; }
    if (a === 'submitOrder') {
      if (String(st.content.coming_soon) === 'on') return { ok: false, error: 'Ordering is paused' };
      if (!st.orders.some(x => x.order_id === p.order_id)) { st.orders.push({ order_id: p.order_id, name: p.name, phone: p.phone, address: p.address, notes: p.notes, items_json: p.items_json, custom_json: p.custom_json, total: p.total, status: 'New', payment: 'Unpaid', placed: new Date().toISOString() }); save(); }
      return { ok: true };
    }
    if (a === 'uploadPhoto') { st.photos[p.order_id] = (st.photos[p.order_id] || 0) + 1; save(); return { ok: true }; }
    if (a === 'photoCount') return { ok: true, count: st.photos[p.order_id] || 0 };
    if (a === 'uploadProof') { st.proofs[p.order_id] = true; save(); return { ok: true }; }
    if (a === 'trackOrder') { const o = st.orders.find(x => x.order_id === String(p.order_id).toUpperCase()); if (!o) return { ok: false, error: 'not found' }; let items = []; try { items = JSON.parse(o.items_json); } catch(e) {} return { ok: true, order_id: o.order_id, status: o.status, payment: o.payment, proof: !!st.proofs[o.order_id], placed: o.placed, items }; }
    return { ok: true };
  }
  window.fetch = function(url, opts) {
    if (typeof url === 'string' && url.indexOf('pv-mock.invalid') >= 0) {
      let p = {};
      if (opts && opts.body) { try { p = JSON.parse(opts.body); } catch(e) {} }
      else { const q = new URL(url).searchParams; q.forEach((v, k) => p[k] = v); }
      return Promise.resolve(out(handle(p)));
    }
    return real(url, opts);
  };
  addEventListener('DOMContentLoaded', () => {
    new MutationObserver(() => document.querySelectorAll('select[data-field=bookcount] option').forEach(o => { if (o.value && !/DEMO/.test(o.textContent)) o.textContent += ' [DEMO price]'; })).observe(document.body, { childList: true, subtree: true });
    const b = document.createElement('div');
    b.style.cssText = 'position:relative;z-index:1;background:#7a1f1f;color:#fff;font:600 12px sans-serif;padding:6px 10px;text-align:center';
    b.innerHTML = 'PREVIEW with fake data. Nothing is saved to the real store. Admin: any password works. <a href="#" id="pvReset" style="color:#ffd">reset</a>';
    document.body.insertBefore(b, document.body.firstChild);
    const tag = document.createElement('div'); tag.textContent = 'PREVIEW - FAKE DATA'; tag.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;background:#7a1f1f;color:#fff;font:700 10px sans-serif;padding:3px 7px;border-radius:6px;opacity:.92;pointer-events:none'; document.body.appendChild(tag); document.getElementById('pvReset').onclick = e => { e.preventDefault(); localStorage.removeItem(KEY); localStorage.removeItem('ttl_cart'); localStorage.removeItem('ttl_orders'); localStorage.removeItem('ttl_store_cache_v1'); location.reload(); };
  });
})();
