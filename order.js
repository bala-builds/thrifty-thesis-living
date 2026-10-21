// ---- Thrifty Thesis Living — dedicated order page ----
let OWNER_WHATSAPP = "919999999999";
let PRODUCTS = [];

const CART_KEY = 'ttl_cart';
const cart = new Map(); // name -> {price, qty, img, cust:{design,name,note}}
const PHOTOS = new Map(); // name -> [{file, url}] (kept in memory only)

// ---------- photo persistence (IndexedDB, survives page reload) ----------
const PHOTO_DB = 'ttl_photos';
function photoDB() {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(PHOTO_DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('photos');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    } catch(e) { rej(e); }
  });
}
function dbTx(db, mode, run) {
  return new Promise((res, rej) => {
    const tx = db.transaction('photos', mode);
    run(tx.objectStore('photos'));
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function savePhotos(name) {
  try {
    const db = await photoDB();
    const list = (PHOTOS.get(name) || []).map(ph => ph.file);
    await dbTx(db, 'readwrite', st => { if (list.length) st.put(list, name); else st.delete(name); });
  } catch(e) {}
}
async function loadPhotos() {
  try {
    const db = await photoDB();
    const pairs = await new Promise((res, rej) => {
      const tx = db.transaction('photos', 'readonly');
      const st = tx.objectStore('photos');
      const kq = st.getAllKeys(); const vq = st.getAll();
      let keys = null, vals = null;
      const fin = () => { if (keys && vals) res(keys.map((k, i) => [k, vals[i]])); };
      kq.onsuccess = () => { keys = kq.result; fin(); };
      vq.onsuccess = () => { vals = vq.result; fin(); };
      kq.onerror = vq.onerror = () => rej(kq.error || vq.error);
    });
    pairs.forEach(([name, files]) => {
      if (!cart.has(name) || !Array.isArray(files) || !files.length) return;
      PHOTOS.set(name, files.map(f => ({ file: f, url: URL.createObjectURL(f) })));
    });
  } catch(e) {}
}
async function clearSavedPhotos() {
  try { const db = await photoDB(); await dbTx(db, 'readwrite', st => st.clear()); } catch(e) {}
}
const PEND_KEY = '__pending_upload';
async function savePending(rec) { try { const db = await photoDB(); await dbTx(db, 'readwrite', st => st.put(rec, PEND_KEY)); } catch(e) {} }
async function clearPending() { try { const db = await photoDB(); await dbTx(db, 'readwrite', st => st.delete(PEND_KEY)); } catch(e) {} }
async function readPending() {
  try {
    const db = await photoDB();
    return await new Promise(res => { const rq = db.transaction('photos', 'readonly').objectStore('photos').get(PEND_KEY); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); });
  } catch(e) { return null; }
}
async function clearThenSavePending(rec) { await clearSavedPhotos(); if (rec) await savePending(rec); }
const esc = v => String(v == null ? '' : v);

const rupee = n => '₹' + Number(n).toLocaleString('en-IN');
const $ = s => document.querySelector(s);

const GROUPS = [
  ['books', 'Memory Books', 'Stories, handbound.'],
  ['keychains', 'Customized Keychains', 'Names, dates, tiny worlds.'],
  ['mirrors', 'Magic Mirrors', 'A little magic, always with you.'],
  ['', 'More from the stall', 'Fresh finds.'],
];

// ---------- cart persistence ----------
function saveCart() {
  try {
    const arr = [...cart.entries()].filter(([,v]) => v.qty > 0)
      .map(([name, v]) => ({ name, price: v.price, qty: v.qty, img: v.img || '', cust: v.cust || {} }));
    localStorage.setItem(CART_KEY, JSON.stringify(arr));
  } catch(e) {}
}
function loadCart() {
  try {
    const arr = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    arr.forEach(i => { if (i && i.name && i.qty > 0) cart.set(i.name, { price: +i.price || 0, qty: +i.qty, img: i.img || '', cust: i.cust || {} }); });
  } catch(e) {}
}


// ---------- per-item customisation ----------
function custBlock(name, v, p) {
  const cfg = TTL.customCfg(p);
  const feat = TTL.features();
  const photosOn = cfg.photos > 0 && feat.photos;
  const limit = () => (cfg.book ? Number((v.cust || {}).count) || 0 : cfg.photos);
  const hasAny = cfg.design.length || cfg.name || cfg.photos || cfg.note;
  if (!hasAny) return null;
  v.cust = v.cust || {};
  const box = document.createElement('div'); box.className = 'cust'; box.dataset.item = name;
  const head = document.createElement('div'); head.className = 'cust-head';
  head.textContent = 'Make it yours';
  box.appendChild(head);
  const mk = (label, el, req) => {
    const w = document.createElement('label'); w.className = 'cust-f';
    const t = document.createElement('span'); t.textContent = label + (req ? '' : ' (optional)');
    w.append(t, el); box.appendChild(w); return w;
  };
  if (cfg.book) {
    const b = cfg.book, sel = document.createElement('select');
    if (!b.ok) {
      sel.innerHTML = '<option value="">Not available yet</option>'; sel.disabled = true; sel.dataset.req = '1'; sel.dataset.field = 'bookcount';
      mk('Number of photos', sel, true);
      const m = document.createElement('p'); m.className = 'cust-hint'; m.textContent = 'This book is not set up for ordering yet. Please message us.'; box.appendChild(m);
    } else {
      sel.innerHTML = '<option value="">Choose number of photos</option>';
      b.options.forEach(op => { const e = document.createElement('option'); e.value = op.images; e.textContent = op.images + ' photos (' + op.pages + ' pages) — ' + rupee(op.price); sel.appendChild(e); });
      sel.value = v.cust.count || '';
      sel.onchange = () => { v.cust.count = sel.value ? Number(sel.value) : ''; const l = PHOTOS.get(name) || []; while (l.length > limit()) { URL.revokeObjectURL(l.pop().url); } bookPriceFix(name); saveCart(); savePhotos(name); renderPicker(); renderSummary(); };
      sel.dataset.req = '1'; sel.dataset.field = 'bookcount';
      mk('Number of photos', sel, true);
    }
  }
  if (cfg.design.length) {
    const sel = document.createElement('select');
    sel.innerHTML = '<option value="">Choose a design</option>' + cfg.design.map(d => `<option></option>`).join('');
    [...sel.options].slice(1).forEach((o, i) => { o.textContent = cfg.design[i]; o.value = cfg.design[i]; });
    sel.value = v.cust.design || '';
    sel.onchange = () => { v.cust.design = sel.value; saveCart(); };
    sel.dataset.req = '1'; sel.dataset.field = 'design';
    mk('Design', sel, true);
  }
  if (cfg.name) {
    const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 15;
    inp.placeholder = 'Exactly as it should be printed (up to 15 letters)'; inp.value = v.cust.name || '';
    inp.oninput = () => { v.cust.name = inp.value; saveCart(); };
    if (cfg.name === 2) inp.dataset.req = '1'; inp.dataset.field = 'name';
    mk('Name to print', inp, cfg.name === 2);
  }
  if (cfg.photos > 0) {
    const w = document.createElement('div'); w.className = 'cust-f cust-photos';
    const t = document.createElement('span');
    t.textContent = (cfg.book || cfg.photos > 1 ? 'Your photos' : 'Your photo') + (cfg.photoReq ? '' : ' (optional)');
    w.appendChild(t);
    if (photosOn) {
      const strip = document.createElement('div'); strip.className = 'ph-strip'; strip.dataset.field = 'photos';
      if (cfg.photoReq) strip.dataset.req = '1';
      const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = cfg.photos > 1; input.hidden = true;
      const draw = () => {
        strip.innerHTML = '';
        const list = PHOTOS.get(name) || [];
        list.forEach((ph, i) => {
          const th = document.createElement('div'); th.className = 'ph-th';
          const im = document.createElement('img'); im.src = ph.url; im.alt = 'Your photo ' + (i + 1);
          const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove photo');
          x.onclick = () => { URL.revokeObjectURL(ph.url); list.splice(i, 1); draw(); savePhotos(name); };
          th.append(im, x); strip.appendChild(th);
        });
        if (list.length < limit()) {
          const add = document.createElement('button'); add.type = 'button'; add.className = 'ph-add';
          add.innerHTML = '<b>+</b><span>' + (list.length ? 'Add more' : 'Add photo') + '</span>';
          add.onclick = () => input.click();
          strip.appendChild(add);
        }
        cnt.textContent = list.length + ' of ' + (limit() || '?');
      };
      const cnt = document.createElement('small'); cnt.className = 'ph-count';
      input.onchange = () => {
        const list = PHOTOS.get(name) || []; PHOTOS.set(name, list);
        const files = [...input.files];
        let skipped = 0;
        files.forEach(f => {
          if (!/^image\//.test(f.type) && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)) { skipped++; return; }
          if (list.length >= limit()) { skipped++; return; }
          list.push({ file: f, url: URL.createObjectURL(f) });
        });
        input.value = '';
        if (skipped) cnt.textContent = 'Some files were skipped (max ' + limit() + ', images only)';
        draw();
        savePhotos(name);
        if (skipped) setTimeout(() => { cnt.textContent = list.length + ' of ' + (limit() || '?'); }, 2500);
      };
      w.append(strip, input, cnt);
      draw();
    } else {
      const hint = document.createElement('p'); hint.className = 'cust-hint';
      hint.textContent = 'After you place the order, send your photo(s) on WhatsApp and we will attach them.';
      w.appendChild(hint);
    }
    box.appendChild(w);
  }
  if (cfg.note) {
    const ta = document.createElement('textarea'); ta.rows = 2; ta.maxLength = 300;
    ta.placeholder = 'Dates, colours, occasion…'; ta.value = v.cust.note || '';
    ta.oninput = () => { v.cust.note = ta.value; saveCart(); };
    mk('Anything else for this item', ta, false);
  }
  if (photosOn && cfg.photos > 0) {
    const ft = document.createElement('p'); ft.className = 'cust-hint';
    ft.textContent = 'Quantity ' + v.qty + ' uses the same details. For different details, order that item again in a separate order.';
    if (v.qty > 1) box.appendChild(ft);
  }
  return box;
}

function checkCustom(items) {
  // returns the first missing field element, or null
  for (const [name] of items) {
    const box = document.querySelector('.cust[data-item="' + CSS.escape(name) + '"]');
    if (!box) continue;
    const need = [...box.querySelectorAll('[data-req="1"]')];
    for (const el of need) {
      if (el.dataset.field === 'bookcount') { if (el.disabled) return {el, msg: name + ' is not set up for ordering yet. Please message us.'}; if (!el.value) return {el, msg: 'Please choose the number of photos for ' + name}; }
      else if (el.dataset.field === 'photos') {
        const have = (PHOTOS.get(name) || []).length, cv = cart.get(name) || {}, want = Number((cv.cust || {}).count) || 0;
        if (want && have !== want) return {el, msg: name + ': please upload exactly ' + want + ' photos (you have ' + have + ')'};
        if (!have) return {el, msg: 'Please add a photo for ' + name};
      }
      else if (!String(el.value || '').trim()) return {el, msg: 'Please fill in ' + (el.dataset.field === 'design' ? 'the design' : 'the name to print') + ' for ' + name};
    }
  }
  return null;
}

function customLines(items) {
  const out = [];
  for (const [name, v] of items) {
    const c = v.cust || {};
    const bits = [];
    if (c.design) bits.push('Design: ' + c.design);
    if (c.name && c.name.trim()) bits.push('Name to print: ' + c.name.trim());
    if (c.note && c.note.trim()) bits.push('Note: ' + c.note.trim());
    const np = (PHOTOS.get(name) || []).length;
    if (np) bits.push(np + ' photo' + (np > 1 ? 's' : ''));
    if (bits.length) out.push('• ' + name + ' - ' + bits.join('; '));
  }
  return out;
}

// ---------- rendering ----------
function groupOf(p) { return ['books','keychains','mirrors'].includes(p.category) ? p.category : ''; }

function renderPicker() {
  const picker = $('#picker');
  picker.innerHTML = '';
  if (!PRODUCTS.length) { const m = document.createElement('p'); m.id = 'pickLoading'; m.className = 'cust-hint'; m.textContent = 'Loading prices…'; picker.appendChild(m); return; }
  for (const [cat, title, script] of GROUPS) {
    const items = PRODUCTS.filter(p => groupOf(p) === cat);
    if (!items.length) continue;
    const g = document.createElement('section');
    g.className = 'pick-group';
    const h = document.createElement('h2'); h.textContent = title;
    const s = document.createElement('p'); s.className = 'pg-script'; s.textContent = script;
    const list = document.createElement('div'); list.className = 'pick-list';
    items.forEach(p => list.appendChild(pickCard(p)));
    g.append(h, s, list);
    picker.appendChild(g);
  }
}

function pickCard(p) {
  const el = document.createElement('div');
  el.className = 'pick-card';
  const img = document.createElement('img');
  img.className = 'pick-thumb'; img.src = p.image || '12-logo.jpg'; img.alt = p.name; img.loading = 'lazy';
  const info = document.createElement('div'); info.className = 'pick-info';
  const nm = document.createElement('div'); nm.className = 'pick-name';
  nm.appendChild(document.createTextNode(p.name));
  if (p.badge) { const b = document.createElement('span'); b.className = 'pick-badge'; b.textContent = p.badge; nm.appendChild(b); }
  const note = document.createElement('p'); note.className = 'pick-note'; note.textContent = p.note || '';
  info.append(nm, note);
  const right = document.createElement('div'); right.className = 'pick-right';
  const price = document.createElement('span'); price.className = 'pick-price'; price.textContent = rupee(p.price);
  right.append(price, stepperFor(p));
  el.append(img, info, right);
  return el;
}

function stepperFor(p) {
  const entry = cart.get(p.name);
  const qty = entry ? entry.qty : 0;
  if (!qty) {
    const add = document.createElement('button');
    add.className = 'pick-add'; add.type = 'button'; add.textContent = 'Add';
    add.onclick = () => { setQty(p, 1); };
    return add;
  }
  const st = document.createElement('div'); st.className = 'stepper';
  const dec = document.createElement('button'); dec.type = 'button'; dec.textContent = '−'; dec.setAttribute('aria-label','Remove one');
  const num = document.createElement('span'); num.textContent = qty;
  const inc = document.createElement('button'); inc.type = 'button'; inc.textContent = '+'; inc.setAttribute('aria-label','Add one');
  dec.onclick = () => setQty(p, qty - 1);
  inc.onclick = () => setQty(p, qty + 1);
  st.append(dec, num, inc);
  return st;
}

// book-priced items: price comes from the chosen image-count option, never from the old fixed price
function bookPriceFix(name) {
  const v = cart.get(name), p = PRODUCTS.find(x => x.name === name); if (!v || !p) return;
  const b = TTL.customCfg(p).book; if (!b) return;
  const opt = b.ok && b.options.find(x => x.images === Number((v.cust || {}).count));
  if (opt) v.price = opt.price;
  else { v.cust = v.cust || {}; v.cust.count = ''; v.price = b.ok ? b.options[0].price : 0; }
}
function setQty(p, qty) {
  if (qty <= 0) cart.delete(p.name);
  else { const old = cart.get(p.name); cart.set(p.name, { price: p.price, qty, img: p.image || '', cust: (old && old.cust) || {} }); }
  if (qty > 0) bookPriceFix(p.name);
  if (qty <= 0) { PHOTOS.delete(p.name); savePhotos(p.name); }
  saveCart(); renderPicker(); renderSummary();
}

function renderSummary() {
  const items = [...cart.entries()].filter(([,v]) => v.qty > 0);
  const count = items.reduce((s,[,v]) => s + v.qty, 0);
  const badge = $('#cartCount');
  badge.hidden = count === 0; badge.textContent = count;

  const wrap = $('#sumLines');
  wrap.innerHTML = '';
  let total = 0;
  for (const [name, v] of items) {
    total += v.price * v.qty;
    const line = document.createElement('div'); line.className = 'sline';
    line.innerHTML = `<img class="li-thumb" src="${v.img || '12-logo.jpg'}" alt="">
      <span class="sline-name"></span>
      <span class="li-qty">
        <button data-act="dec" aria-label="Remove one">−</button>
        <span>${v.qty}</span>
        <button data-act="inc" aria-label="Add one">+</button>
      </span>
      <span class="sline-price">${rupee(v.price * v.qty)}</span>`;
    line.querySelector('.sline-name').textContent = name;
    const p = PRODUCTS.find(x => x.name === name) || { name, price: v.price, image: v.img };
    line.querySelector('[data-act=dec]').onclick = () => setQty(p, v.qty - 1);
    line.querySelector('[data-act=inc]').onclick = () => setQty(p, v.qty + 1);
    wrap.appendChild(line);
    const cb = custBlock(name, v, p);
    if (cb) wrap.appendChild(cb);
  }
  $('#sumEmpty').hidden = items.length > 0;
  $('#sumTotalRow').hidden = items.length === 0;
  $('#orderForm').hidden = items.length === 0;
  $('#sumTotal').textContent = rupee(total);
}

// refresh cart entries against live product data (price/image drift, hidden products)
function reconcileCart() {
  for (const [name, v] of [...cart.entries()]) {
    const p = PRODUCTS.find(x => x.name === name);
    if (!p) { cart.delete(name); continue; }
    cart.set(name, { price: p.price, qty: v.qty, img: p.image || v.img, cust: v.cust || {} });
    bookPriceFix(name);
  }
  saveCart();
}

function applyData(data) {
  if (data.products && data.products.length) PRODUCTS = data.products;
  if (data.content && data.content.whatsapp) OWNER_WHATSAPP = data.content.whatsapp;
  reconcileCart();
  renderPicker();
  const ae = document.activeElement;
  if (!(ae && ae.closest && ae.closest('.cust'))) renderSummary();
}

// ---------- place order ----------
let placing = false;
$('#orderForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  if (placing) return;
  const name = $('#custName').value.trim();
  const phone = $('#custPhone').value.trim();
  const address = $('#custAddress').value.trim();
  const generalNotes = $('#custNotes').value.trim();
  const items = [...cart.entries()].filter(([,v]) => v.qty > 0);
  if (!items.length || !name || !phone || !address) return;

  const err = $('#custError');
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    err.textContent = 'Please enter a valid phone number (10 digits, with country code if you like).';
    err.hidden = false;
    $('#custPhone').scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { $('#custPhone').focus({ preventScroll: true }); } catch(e) {}
    return;
  }

  const miss = checkCustom(items);
  if (miss) {
    err.textContent = miss.msg; err.hidden = false;
    miss.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { miss.el.focus({ preventScroll: true }); } catch(e) {}
    return;
  }
  err.hidden = true;
  placing = true;

  // never trust the cache at checkout: ask the shop right now
  const btn = $('#orderForm .place-btn'); if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  const st = await TTL.freshState();
  if (btn) { btn.disabled = false; btn.textContent = 'Place order'; }
  if (!st.known || st.on) {
    err.textContent = st.on ? 'Ordering is paused right now (Coming soon). Nothing was placed.' : 'Could not check the shop just now. Nothing was placed. Please try again.';
    err.hidden = false; placing = false; return;
  }

  const feat = TTL.features();
  const total = items.reduce((s,[,v]) => s + v.price * v.qty, 0);
  const id = 'TTL-' + Date.now().toString(36).toUpperCase().slice(-6);
  const cLines = customLines(items);
  const notes = [generalNotes, ...cLines].filter(Boolean).join('\n');
  const photoJobs = [];
  items.forEach(([n], line) => (PHOTOS.get(n) || []).forEach((ph, idx) => photoJobs.push({ line, idx, file: ph.file, item: n })));
  const photoTotal = photoJobs.length;

  const baseLines = [
    'New order — Thrifty Thesis Living',
    `Order ID: ${id}`,
    '',
    ...items.map(([n,v]) => `• ${n} × ${v.qty} — ${rupee(v.price * v.qty)}`),
    '',
    `Total: ${rupee(total)}`,
    '',
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Address: ${address}`,
    notes ? `Customisation:\n${notes}` : null,
  ].filter(Boolean);
  const text = baseLines.join('\n');

  $('#orderId').textContent = id;
  $('#orderSummary').textContent = text;
  $('#waSend').href = `https://wa.me/${String(OWNER_WHATSAPP).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
  const tl = $('#trackLink');
  if (feat.track) { tl.href = 'track.html?id=' + encodeURIComponent(id); tl.hidden = false; $('#trackNote').hidden = false; }
  else { tl.hidden = true; $('#trackNote').hidden = true; }


  const custom = items.map(([n,v]) => ({ item: n, qty: v.qty, design: (v.cust||{}).design || '', name: ((v.cust||{}).name || '').trim(),
    note: ((v.cust||{}).note || '').trim(), count: Number((v.cust||{}).count) || 0, photos: (PHOTOS.get(n) || []).length }));
  const orderFields = {
    order_id: id, name, phone, address, notes,
    items_json: JSON.stringify(items.map(([n,v]) => ({ item: n, qty: v.qty, price: v.price }))),
    custom_json: JSON.stringify(custom),
    total,
  };

  if (btn) { btn.disabled = true; btn.textContent = 'Placing order…'; }
  const res = await TTL.submitOrderConfirmed(orderFields);
  if (btn) { btn.disabled = false; btn.textContent = 'Place order'; }
  if (res.status === 'refused') {
    err.textContent = res.paused ? 'Ordering is paused right now (Coming soon). Nothing was placed.' : 'The shop did not accept this order: ' + res.error + '. Nothing was placed.';
    err.hidden = false; placing = false; return;
  }
  if (res.status === 'unknown') TTL.holdOrder(orderFields); // pending: kept and retried, buyer told
  $('#orderGrid').hidden = true;
  $('#successView').hidden = false;
  scrollTo({ top: 0, behavior: 'smooth' });
  window.__draft = { id, total, text, phone };
  try { localStorage.setItem('ttl_paydraft', JSON.stringify(window.__draft)); } catch(e) {}
  showPayment(id, total, res.status);
  try {
    const all = JSON.parse(localStorage.getItem('ttl_orders') || '[]');
    all.push({ id, at: new Date().toISOString(), name, phone, address, notes,
      items: items.map(([n,v]) => ({ item: n, qty: v.qty, price: v.price })), total });
    localStorage.setItem('ttl_orders', JSON.stringify(all));
  } catch(e) {}

  // photos go up after the order is in, one at a time, with progress
  const ps = $('#photoStatus');
  if (photoTotal && feat.photos) {
    ps.hidden = false; ps.className = 'photo-status busy';
    uploadAll(id, photoJobs, text, ps).finally(() => { placing = false; });
  } else {
    ps.hidden = true; placing = false;
  }

  clearThenSavePending(photoTotal && feat.photos ? { id, phone, text, jobs: photoJobs.map(x => ({ line: x.line, idx: x.idx, item: x.item, file: x.file })) } : null);
  cart.clear(); saveCart(); renderSummary();
});

async function uploadAll(id, jobs, text, ps) {
  let done = 0, failed = 0;
  const show = () => { ps.innerHTML = `<b>Uploading your photos… ${done} of ${jobs.length}</b><span>Please keep this page open until it finishes.</span>`; };
  show();
  for (const j of jobs) {
    try {
      const { b64 } = await TTL.shrinkImage(j.file);
      await TTL.uploadPhoto({ order_id: id, line: j.line, idx: j.idx, b64, mime: 'image/jpeg' });
      done++;
    } catch(e) { failed++; }
    show();
  }
  // confirm with the server (the order may have been queued offline)
  let got = null;
  for (let i = 0; i < 4 && got == null; i++) { try { got = await TTL.photoCount(id); } catch(e) {} if (got == null) await new Promise(r => setTimeout(r, 1500)); }
  const ok = got != null && got >= jobs.length;
  PHOTOS.clear();
  if (ok) {
    clearPending();
    ps.className = 'photo-status ok';
    ps.innerHTML = `<b>All ${jobs.length} photo${jobs.length > 1 ? 's' : ''} received ✓</b><span>We will check them and confirm on WhatsApp.</span>`;
  } else {
    ps.className = 'photo-status warn';
    const have = got == null ? done : got;
    ps.innerHTML = `<b>${have} of ${jobs.length} photos went through</b><span>Please send the rest on WhatsApp with your order ID ${id}, so we can still make your order.</span>`;
  }
}

$('#copyBtn').onclick = async ev => {
  const text = $('#orderSummary').textContent;
  try { await navigator.clipboard.writeText(text); ev.target.textContent = 'Copied ✓'; }
  catch(e) { ev.target.textContent = 'Copy failed — long-press the text above'; }
  setTimeout(() => ev.target.textContent = 'Copy order details', 1500);
};

$('#newOrderBtn').onclick = () => {
  $('#orderForm').reset(); PHOTOS.clear(); clearSavedPhotos(); $('#photoStatus').hidden = true;
  $('#successView').hidden = true;
  $('#orderGrid').hidden = false;
  renderPicker(); renderSummary();
};

// top bar shadow + mobile nav
const topbar = $('#topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 8), { passive: true });
const navToggle = $('#navToggle'), topnav = $('#topnav');
if (navToggle && topnav) {
  navToggle.addEventListener('click', () => {
    const open = topnav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}

// ---------- boot ----------
loadCart();
PRODUCTS = [];
renderPicker(); renderSummary();
loadPhotos().then(() => renderSummary());
if (window.TTL) {
  TTL.load({ onRefresh: applyData }).then(applyData);
  setTimeout(() => { const m = document.getElementById('pickLoading'); if (m) m.textContent = 'Could not load prices. Please check your connection and reload the page.'; }, 15000);
  TTL.flushQueue();
}



// Coming soon: show the panel and hide the form (CSS hides the rest)
(function(){ const sync=()=>{ const on=document.documentElement.dataset.cs==='on'; const p=$('#csPanel'); if(p) p.hidden=!on; };
  sync(); new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-cs']}); })();


// order is "placed" for the customer only after the payment screenshot is stored on the server
window.proofStored = function () {
  $('#succTick').hidden = false; $('#succTitle').textContent = 'Order placed!';
  $('#succSub').innerHTML = 'Order <strong>' + ($('#orderId').textContent || '') + '</strong>. Payment pending verification.';
  $('#placedOnly').hidden = false;
  try { localStorage.removeItem('ttl_paydraft'); } catch(e) {}
};
// reload before uploading: bring the pending step back (order already exists on the server)
(async function resumeDraft() {
  if (!window.TTL) return;
  let d = null; try { d = JSON.parse(localStorage.getItem('ttl_paydraft') || 'null'); } catch(e) {}
  const pend = await readPending();
  if (!d && !pend) return;
  const id = (d && d.id) || pend.id, phone = (d && d.phone) || (pend && pend.phone) || '', text = (d && d.text) || (pend && pend.text) || '';
  let proof = !d;   // no draft means the screenshot was already stored
  if (d) {
    try {
      const r = await TTL.trackOrder(id, phone);
      if (!(r && r.ok)) return;
      proof = !!r.proof; if (proof) localStorage.removeItem('ttl_paydraft');
    } catch(e) { return; }
  }
  if (proof && !pend) return;
  $('#orderId').textContent = id; $('#orderSummary').textContent = text;
  $('#trackLink').href = 'track.html?id=' + encodeURIComponent(id);
  $('#waSend').href = 'https://wa.me/' + String(OWNER_WHATSAPP).replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
  window.__draft = { id, total: (d && d.total) || 0, text, phone };
  $('#orderGrid').hidden = true; $('#successView').hidden = false;
  if (proof) window.proofStored(); else showPayment(id, window.__draft.total, 'ok');
  if (pend && pend.jobs && pend.jobs.length) {
    const ps = $('#photoStatus'); ps.hidden = false; ps.className = 'photo-status busy';
    let got = null; try { got = await TTL.photoCount(id); } catch(e) {}
    if (got != null && got >= pend.jobs.length) { await clearPending(); ps.hidden = true; return; }
    uploadAll(id, pend.jobs, text, ps);
  }
})();
