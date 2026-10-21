// ---- payment block: exact QR + total + screenshot upload (admin verifies manually) ----
function showPayment(id, total, status) {
  const $ = q => document.querySelector(q), rupee = v => '₹' + Number(v).toLocaleString('en-IN');
  const host = $('#payBlock'); if (!host) return;
  host.hidden = false;
  const pend = status === 'unknown' ? '<p class="pay-st err">We could not confirm your order with the shop yet. It is saved and will be sent when you are online. Keep this ID.</p>' : '';
  host.innerHTML = pend + `<b>Pay by UPI</b><div class="pay-amt">${rupee(total)}</div>
    <p style="margin:.2rem 0">PREVIEW ONLY: this is a demo. Do not pay. In the real store the QR is shown clearly here.  Payee: <b>KADIYAM NIHARIKA SREE</b></p>
    <div style="position:relative;display:inline-block"><img class="qr" src="qr-pay.jpg" alt="DEMO ONLY QR" style="opacity:.35;filter:blur(4px);pointer-events:none"><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font:800 1.3rem sans-serif;color:#7a1f1f;transform:rotate(-12deg)">PREVIEW<br>DO NOT PAY</div></div>
    <p style="margin:.4rem 0">Then upload your payment screenshot:</p>
    <input type="file" id="proofFile" accept="image/*"><button type="button" class="btn" id="proofBtn">Upload screenshot</button>
    <div class="pay-st" id="proofSt" aria-live="polite">Payment pending verification: we confirm your order only after we check your payment.</div>`;
  $('#proofBtn').onclick = async () => {
    const f = $('#proofFile').files[0], st = $('#proofSt');
    if (!f) { st.className = 'pay-st err'; st.textContent = 'Choose the screenshot first.'; return; }
    $('#proofBtn').disabled = true; st.className = 'pay-st'; st.textContent = 'Uploading…';
    try {
      const { b64 } = await TTL.shrinkImage(f);
      await TTL.uploadProof({ order_id: id, phone: (document.getElementById('custPhone')||{}).value || '', b64, mime: 'image/jpeg' });
      st.className = 'pay-st ok'; st.textContent = 'Screenshot received. Payment pending verification. We will confirm your order after we check it.';
    } catch(e) { st.className = 'pay-st err'; st.textContent = 'Upload failed (' + e.message + '). Try again, or send it on WhatsApp with order ' + id + '.'; $('#proofBtn').disabled = false; }
  };
}
