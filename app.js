// ---- owner WhatsApp: comes from the store (admin-editable); demo fallback ----
let OWNER_WHATSAPP = "919999999999";

const cart = new Map(); // itemName -> {price, qty}
const CART_KEY = 'ttl_cart';
function saveCart(){
  try {
    const arr = [...cart.entries()].filter(([,v]) => v.qty > 0)
      .map(([name, v]) => ({name, price: v.price, qty: v.qty, img: v.img || ''}));
    localStorage.setItem(CART_KEY, JSON.stringify(arr));
  } catch(e) {}
}
function loadCart(){
  try {
    const arr = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    arr.forEach(i => { if (i && i.name && i.qty > 0) cart.set(i.name, {price: +i.price || 0, qty: +i.qty, img: i.img || ''}); });
  } catch(e) {}
}

const cartBtn = document.getElementById('cartBtn');
const cartCount = document.getElementById('cartCount');
const drawer = document.getElementById('drawer');
const overlay = document.getElementById('drawerOverlay');
const drawerClose = document.getElementById('drawerClose');
const orderList = document.getElementById('orderList');
const emptyNote = document.getElementById('emptyNote');
const orderTotalRow = document.getElementById('orderTotalRow');
const orderTotal = document.getElementById('orderTotal');
const orderForm = document.getElementById('orderForm');
const orderView = document.getElementById('orderView');
const successView = document.getElementById('successView');

const THUMBS = {
  'Memory Book — Small':'memory-book-small.jpg',
  'Memory Book — Medium':'memory-book-medium.jpg',
  'Memory Book — Large':'memory-book-large.jpg',
  'Customized Keychain':'keychain.jpg',
  'Magic Mirror':'magic-mirror.jpg',
};
const rupee = n => '₹' + n.toLocaleString('en-IN');

// top bar shadow
const topbar = document.getElementById('topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 8), {passive:true});

// reveal on scroll
if (new URLSearchParams(location.search).has('static')) {
  document.querySelectorAll('.section,.how').forEach(el => { el.style.transition='none'; el.classList.add('in'); });
} else {
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), {threshold:.12});
  document.querySelectorAll('.section,.how').forEach(el => io.observe(el));
}

// add buttons — delegated so store re-renders keep working
document.addEventListener('click', ev => {
  const btn = ev.target.closest('.add-btn');
  if (!btn) return;
  const card = btn.closest('.card');
  if (!card || !card.dataset.item) return;
  const name = card.dataset.item, price = +card.dataset.price;
  if (TTL.bookFor(name)) { location.href = 'order.html'; return; } // books need the photo-count choice on the order page
  const e = cart.get(name) || {price, qty:0, img: card.dataset.image || THUMBS[name] || ''};
  e.qty++; cart.set(name, e);
  btn.classList.add('added'); btn.textContent = 'Added ✓';
  setTimeout(() => { btn.classList.remove('added'); btn.textContent = 'Add to order'; }, 1200);
  renderCart();
  openDrawer();
});

function renderCart(){
  saveCart();
  const items = [...cart.entries()].filter(([,v]) => v.qty > 0);
  const count = items.reduce((s,[,v]) => s+v.qty, 0);
  cartCount.hidden = count === 0;
  cartCount.textContent = count;

  orderList.innerHTML = '';
  let total = 0;
  for (const [name, v] of items){
    total += v.price * v.qty;
    const li = document.createElement('li');
    li.innerHTML = `<img class="li-thumb" src="${v.img || THUMBS[name] || '12-logo.jpg'}" alt=""><span class="li-name">${name}</span>
      <span class="li-qty">
        <button data-act="dec" aria-label="Remove one">−</button>
        <span>${v.qty}</span>
        <button data-act="inc" aria-label="Add one">+</button>
      </span>
      <span class="li-price">${rupee(v.price*v.qty)}</span>`;
    li.querySelector('[data-act=dec]').onclick = () => { v.qty--; if(v.qty<=0) cart.delete(name); renderCart(); };
    li.querySelector('[data-act=inc]').onclick = () => { v.qty++; renderCart(); };
    orderList.appendChild(li);
  }
  emptyNote.hidden = items.length > 0;
  orderTotalRow.hidden = items.length === 0;
  orderForm.hidden = items.length === 0;
  orderTotal.textContent = rupee(total);
}

function openDrawer(){
  successView.hidden = true;
  orderView.hidden = false;
  drawer.hidden = false; overlay.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeDrawer(){
  drawer.hidden = true; overlay.hidden = true;
  document.body.style.overflow = '';
}
cartBtn.onclick = openDrawer;
drawerClose.onclick = closeDrawer;
overlay.onclick = closeDrawer;

orderForm.addEventListener('submit', async ev => {
  ev.preventDefault();
  const name = document.getElementById('custName').value.trim();
  const phone = document.getElementById('custPhone').value.trim();
  const address = (document.getElementById('custAddress') || {}).value?.trim() || '';
  const notes = document.getElementById('custNotes').value.trim();
  const items = [...cart.entries()].filter(([,v]) => v.qty > 0);
  if (!items.length || !name || !phone || !address) return;

  if (items.some(([n]) => TTL.bookFor(n))) { alert('Memory books are ordered on the order page (photo count and photos). Opening it now.'); location.href = 'order.html'; return; }
  const st = await TTL.freshState();
  if (!st.known || st.on) { alert(st.on ? 'Ordering is paused right now (Coming soon). Nothing was placed.' : 'Could not check the shop just now. Nothing was placed. Please try again.'); return; }
  const total = items.reduce((s,[,v]) => s + v.price*v.qty, 0);
  const id = 'TTL-' + Date.now().toString(36).toUpperCase().slice(-6);

  const lines = [
    `New order — Thrifty Thesis Living`,
    `Order ID: ${id}`,
    ``,
    ...items.map(([n,v]) => `• ${n} × ${v.qty} — ${rupee(v.price*v.qty)}`),
    ``,
    `Total: ${rupee(total)}`,
    ``,
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Address: ${address}`,
    notes ? `Customisation: ${notes}` : null,
  ].filter(Boolean);
  const text = lines.join('\n');

  document.getElementById('orderId').textContent = id;
  document.getElementById('orderSummary').textContent = text;
  document.getElementById('waSend').href =
    `https://wa.me/${String(OWNER_WHATSAPP).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

  const orderFields = {
    order_id: id, name, phone, address, notes,
    items_json: JSON.stringify(items.map(([n,v]) => ({item:n, qty:v.qty, price:v.price}))),
    total,
  };
  const res = await TTL.submitOrderConfirmed(orderFields);
  if (res.status === 'refused') { alert(res.paused ? 'Ordering is paused right now (Coming soon). Nothing was placed.' : 'The shop did not accept this order: ' + res.error); return; }
  if (res.status === 'unknown') TTL.holdOrder(orderFields);
  orderView.hidden = true;
  successView.hidden = false;
  showPayment(id, total, res.status);

  // keep a local copy of placed orders
  try {
    const all = JSON.parse(localStorage.getItem('ttl_orders') || '[]');
    all.push({id, at:new Date().toISOString(), name, phone, address, notes,
      items: items.map(([n,v]) => ({item:n, qty:v.qty, price:v.price})), total});
    localStorage.setItem('ttl_orders', JSON.stringify(all));
  } catch(e){}
});

document.getElementById('copyBtn').onclick = async ev => {
  const text = document.getElementById('orderSummary').textContent;
  try { await navigator.clipboard.writeText(text); ev.target.textContent = 'Copied ✓'; }
  catch(e){ ev.target.textContent = 'Copy failed — long-press the text above'; }
  setTimeout(() => ev.target.textContent = 'Copy order details', 1500);
};

document.getElementById('newOrderBtn').onclick = () => {
  cart.clear(); saveCart(); renderCart();
  orderForm.reset();
  successView.hidden = true; orderView.hidden = false;
};

loadCart();
renderCart();

// ---- query form -> WhatsApp ----
const queryForm = document.getElementById('queryForm');
if (queryForm) {
  queryForm.addEventListener('submit', ev => {
    ev.preventDefault();
    const name = document.getElementById('qName').value.trim();
    const contact = document.getElementById('qContact').value.trim();
    const msg = document.getElementById('qMsg').value.trim();
    if (!name || !contact || !msg) return;
    const text = [
      'New query — Thrifty Thesis Living',
      '',
      `Name: ${name}`,
      `Contact: ${contact}`,
      '',
      `Message: ${msg}`,
    ].join('\n');
    document.getElementById('qWaSend').href =
      `https://wa.me/${String(OWNER_WHATSAPP).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
    document.getElementById('querySuccess').hidden = false;
    if (window.TTL) TTL.submit('submitQuery', { name, contact, message: msg });
  });
}

// mobile nav toggle
const navToggle = document.getElementById('navToggle');
const topnav = document.getElementById('topnav');
if (navToggle && topnav) {
  navToggle.addEventListener('click', () => {
    const open = topnav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  topnav.querySelectorAll('a').forEach(l => l.addEventListener('click', () => {
    topnav.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  }));
}
