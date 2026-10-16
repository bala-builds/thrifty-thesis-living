// ---- Thrifty Thesis Living — dedicated order page ----
let OWNER_WHATSAPP = "919999999999";
let PRODUCTS = [];

const CART_KEY = 'ttl_cart';
const cart = new Map(); // name -> {price, qty, img}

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
      .map(([name, v]) => ({ name, price: v.price, qty: v.qty, img: v.img || '' }));
    localStorage.setItem(CART_KEY, JSON.stringify(arr));
  } catch(e) {}
}
function loadCart() {
  try {
    const arr = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    arr.forEach(i => { if (i && i.name && i.qty > 0) cart.set(i.name, { price: +i.price || 0, qty: +i.qty, img: i.img || '' }); });
  } catch(e) {}
}

// ---------- rendering ----------
function groupOf(p) { return ['books','keychains','mirrors'].includes(p.category) ? p.category : ''; }

function renderPicker() {
  const picker = $('#picker');
  picker.innerHTML = '';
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
  img.className = 'pick-thumb'; img.src = p.image || 'logo.jpg'; img.alt = p.name; img.loading = 'lazy';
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

function setQty(p, qty) {
  if (qty <= 0) cart.delete(p.name);
  else cart.set(p.name, { price: p.price, qty, img: p.image || '' });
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
    line.innerHTML = `<img class="li-thumb" src="${v.img || 'logo.jpg'}" alt="">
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
    cart.set(name, { price: p.price, qty: v.qty, img: p.image || v.img });
  }
  saveCart();
}

function applyData(data) {
  if (data.products && data.products.length) PRODUCTS = data.products;
  if (data.content && data.content.whatsapp) OWNER_WHATSAPP = data.content.whatsapp;
  reconcileCart();
  renderPicker(); renderSummary();
}

// ---------- place order ----------
$('#orderForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const name = $('#custName').value.trim();
  const phone = $('#custPhone').value.trim();
  const address = $('#custAddress').value.trim();
  const notes = $('#custNotes').value.trim();
  const items = [...cart.entries()].filter(([,v]) => v.qty > 0);
  if (!items.length || !name || !phone || !address) return;

  const total = items.reduce((s,[,v]) => s + v.price * v.qty, 0);
  const id = 'TTL-' + Date.now().toString(36).toUpperCase().slice(-6);

  const lines = [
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
    notes ? `Customisation: ${notes}` : null,
  ].filter(Boolean);
  const text = lines.join('\n');

  $('#orderId').textContent = id;
  $('#orderSummary').textContent = text;
  $('#waSend').href = `https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(text)}`;

  $('#orderGrid').hidden = true;
  $('#successView').hidden = false;
  scrollTo({ top: 0, behavior: 'smooth' });

  if (window.TTL) TTL.submit('submitOrder', {
    order_id: id, name, phone, address, notes,
    items_json: JSON.stringify(items.map(([n,v]) => ({ item: n, qty: v.qty, price: v.price }))),
    total,
  });

  try {
    const all = JSON.parse(localStorage.getItem('ttl_orders') || '[]');
    all.push({ id, at: new Date().toISOString(), name, phone, address, notes,
      items: items.map(([n,v]) => ({ item: n, qty: v.qty, price: v.price })), total });
    localStorage.setItem('ttl_orders', JSON.stringify(all));
  } catch(e) {}

  cart.clear(); saveCart();
});

$('#copyBtn').onclick = async ev => {
  const text = $('#orderSummary').textContent;
  try { await navigator.clipboard.writeText(text); ev.target.textContent = 'Copied ✓'; }
  catch(e) { ev.target.textContent = 'Copy failed — long-press the text above'; }
  setTimeout(() => ev.target.textContent = 'Copy order details', 1500);
};

$('#newOrderBtn').onclick = () => {
  $('#orderForm').reset();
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
PRODUCTS = (window.TTL && TTL_DEFAULTS.products) || [];
renderPicker(); renderSummary();
if (window.TTL) {
  TTL.load({ onRefresh: applyData }).then(applyData);
  TTL.flushQueue();
}
