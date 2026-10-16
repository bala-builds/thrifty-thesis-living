// Renders store data (products, content) into the page. Safe to run repeatedly.
(function () {
  const esc = s => String(s == null ? '' : s);
  const rupee = n => '₹' + Number(n).toLocaleString('en-IN');

  function productCard(p) {
    const a = document.createElement('article');
    a.className = 'card';
    a.dataset.item = p.name; a.dataset.price = p.price; a.dataset.image = p.image || '';
    const imgWrap = document.createElement('div'); imgWrap.className = 'card-img';
    const img = document.createElement('img'); img.src = p.image || 'logo.jpg'; img.alt = p.name; img.loading = 'lazy';
    imgWrap.appendChild(img);
    if (p.badge) { const b = document.createElement('span'); b.className = 'badge'; b.textContent = p.badge; imgWrap.appendChild(b); }
    const body = document.createElement('div'); body.className = 'card-body';
    const h = document.createElement('h3'); h.textContent = p.name.replace(/^Memory Book — /, '');
    const note = document.createElement('p'); note.className = 'card-note'; note.textContent = p.note;
    const foot = document.createElement('div'); foot.className = 'card-foot';
    const price = document.createElement('span'); price.className = 'price'; price.textContent = rupee(p.price);
    const btn = document.createElement('button'); btn.className = 'add-btn'; btn.type = 'button'; btn.textContent = 'Add to order';
    foot.append(price, btn); body.append(h, note, foot); a.append(imgWrap, body);
    return a;
  }

  function featureCopy(p) {
    const d = document.createElement('div');
    d.className = 'feature-copy card';
    d.dataset.item = p.name; d.dataset.price = p.price; d.dataset.image = p.image || '';
    const parts = [];
    const kick = document.createElement('p'); kick.className = 'kicker';
    kick.textContent = p.category === 'keychains' ? 'carry it everywhere' : 'the showstopper';
    const h = document.createElement('h2'); h.textContent = p.name;
    const sub = document.createElement('p'); sub.className = 'section-sub'; sub.textContent = p.note;
    const foot = document.createElement('div'); foot.className = 'card-foot';
    const price = document.createElement('span'); price.className = 'price'; price.textContent = rupee(p.price);
    const btn = document.createElement('button'); btn.className = 'add-btn'; btn.type = 'button'; btn.textContent = 'Add to order';
    foot.append(price, btn);
    d.append(kick, h, sub, foot);
    return d;
  }

  function renderProducts(products) {
    const books = products.filter(p => p.category === 'books');
    const chains = products.filter(p => p.category === 'keychains');
    const mirrors = products.filter(p => p.category === 'mirrors');
    const extras = products.filter(p => !['books','keychains','mirrors'].includes(p.category))
      .concat(chains.slice(1), mirrors.slice(1));

    const grid = document.querySelector('#memory-books .card-grid');
    if (grid) { grid.innerHTML = ''; books.concat(extras).forEach(p => grid.appendChild(productCard(p))); }

    const kf = document.querySelector('#keychains .feature');
    if (kf && chains[0]) {
      const art = kf.querySelector('.feature-art');
      if (art) { const im = art.querySelector('img'); if (im && chains[0].image) im.src = chains[0].image;
        const bd = art.querySelector('.badge'); if (bd && chains[0].badge) bd.textContent = chains[0].badge; }
      kf.querySelector('.feature-copy').replaceWith(featureCopy(chains[0]));
    }
    const mf = document.querySelector('#magic-mirror .feature');
    if (mf && mirrors[0]) {
      const art = mf.querySelector('.feature-art');
      if (art) { const im = art.querySelector('img'); if (im && mirrors[0].image) im.src = mirrors[0].image;
        const bd = art.querySelector('.badge'); if (bd && mirrors[0].badge) bd.textContent = mirrors[0].badge; }
      mf.querySelector('.feature-copy').replaceWith(featureCopy(mirrors[0]));
    }
  }

  function renderContent(c) {
    if (!c) return;
    if (c.whatsapp) OWNER_WHATSAPP = c.whatsapp;

    const lines = document.querySelectorAll('#contact .contact-line span');
    if (lines[0] && c.location) lines[0].textContent = c.location;
    if (lines[1] && c.whatsapp_display) lines[1].textContent = 'WhatsApp: ' + c.whatsapp_display;
    if (lines[2] && c.instagram) lines[2].textContent = 'Instagram: ' + c.instagram;

    if (c.about_story) {
      const paras = c.about_story.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
      const subs = document.querySelectorAll('#about .about-copy .section-sub');
      subs.forEach((el, i) => { el.textContent = paras[i] || ''; el.style.display = paras[i] ? '' : 'none'; });
      if (paras.length > subs.length && subs.length) {
        for (let i = subs.length; i < paras.length; i++) {
          const p = subs[0].cloneNode(); p.textContent = paras[i];
          subs[subs.length-1].parentNode.insertBefore(p, document.querySelector('#about .about-values'));
        }
      }
    }

    if (c.faqs) {
      try {
        const faqs = JSON.parse(c.faqs);
        const list = document.querySelector('#faqs .faq-list');
        if (list && Array.isArray(faqs)) {
          list.innerHTML = '';
          faqs.forEach(f => {
            const d = document.createElement('details'); d.className = 'faq';
            const s = document.createElement('summary'); s.textContent = f.q;
            const plus = document.createElement('span'); plus.className = 'faq-plus'; plus.textContent = '+';
            s.appendChild(plus);
            const p = document.createElement('p'); p.textContent = f.a;
            d.append(s, p); list.appendChild(d);
          });
        }
      } catch(e) {}
    }
  }

  function apply(data) {
    if (data.products && data.products.length) renderProducts(data.products);
    if (data.content) renderContent(data.content);
  }

  if (window.TTL) {
    TTL.load({ onRefresh: apply }).then(apply);
    TTL.flushQueue();
  }
})();
