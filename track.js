// ---- Thrifty Thesis Living: order tracking ----
const $ = s => document.querySelector(s);
const STEPS = ['New', 'Confirmed', 'In making', 'Ready', 'Out for delivery', 'Delivered'];
const LABEL = { 'New': 'Order received' };
const fmt = v => { try { return new Date(v).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'numeric', minute:'2-digit' }); } catch(e) { return ''; } };

const params = new URLSearchParams(location.search);
const qid = (params.get('id') || '').toUpperCase();
if (qid) {
  $('#tId').value = qid;
  try { // same phone on this device? prefill it
    const mine = JSON.parse(localStorage.getItem('ttl_orders') || '[]').find(o => o.id === qid);
    if (mine && mine.phone) $('#tPhone').value = mine.phone;
  } catch(e) {}
}

function render(d) {
  const log = Array.isArray(d.log) ? d.log : [];
  const when = {}; log.forEach(l => { when[l.s] = l.t; });
  if (!when['New'] && d.placed) when['New'] = d.placed;
  const cancelled = d.status === 'Cancelled';
  const idx = STEPS.indexOf(d.status);
  const items = (d.items || []).map(i => (i.qty || 1) + ' × ' + i.item).join(', ');
  let html = `<div class="track-now"><span class="pill ${cancelled ? 'cancel' : d.status === 'Delivered' ? 'done' : ''}"></span><span style="color:var(--muted);font-size:.85rem">Order ${d.order_id}</span></div>`;
  html += `<p class="track-items"></p>`;
  const pay = d.payment === 'Paid' ? 'Payment verified' : d.payment === 'Advance' ? 'Advance payment verified' : d.proof ? 'Payment pending verification' : 'Awaiting payment';
  html += `<p class="track-msg" id="trPay"></p>`;
  if (cancelled) {
    html += `<p class="track-msg">This order was cancelled. Message us on WhatsApp if that is a surprise.</p>`;
  } else {
    html += '<ol class="steps">' + STEPS.map((s, i) => {
      const on = i <= idx, now = i === idx;
      return `<li class="${on ? 'on' : ''} ${now ? 'now' : ''}"><i></i>${LABEL[s] || s}${when[s] ? `<small>${fmt(when[s])}</small>` : ''}</li>`;
    }).join('') + '</ol>';
  }
  const box = $('#tResult'); box.innerHTML = html; box.hidden = false;
  box.querySelector('.pill').textContent = LABEL[d.status] || d.status;
  box.querySelector('.track-items').textContent = items;
  box.querySelector('#trPay').textContent = pay;
}

$('#trackForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const id = $('#tId').value.trim().toUpperCase(), phone = $('#tPhone').value.trim();
  const msg = $('#tMsg'), btn = $('#tBtn');
  msg.textContent = ''; msg.className = 'track-msg'; $('#tResult').hidden = true;
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    const d = await TTL.trackOrder(id, phone);
    if (d && d.ok) render(d);
    else { msg.className = 'track-msg err'; msg.textContent = (d && /too many/.test(d.error || '')) ? d.error : 'We could not find an order with that ID and phone number. Check both and try again.'; }
  } catch(e) { msg.className = 'track-msg err'; msg.textContent = 'Could not reach the stall just now. Please try again in a moment.'; }
  btn.disabled = false; btn.textContent = 'Check status';
});
if (qid && $('#tPhone').value) $('#trackForm').requestSubmit();
