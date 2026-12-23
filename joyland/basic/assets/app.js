(() => {
  const EMAIL = 'marketing@joylandindustriescorp.com.ph';
  const KEY = 'joyland-quote';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const base = document.body.dataset.base || '';
  const fmt = n => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

  /* Quote list, kept in this browser */
  let items = [];
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); items = Array.isArray(a) ? a : []; } catch { items = []; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode: list lasts for this page */ } paint(); };
  const same = (a, p, l) => a.p === p && a.l === l;
  const has = (p, l) => items.some(i => same(i, p, l));
  const say = t => { $('[data-live]').textContent = t; };
  function add(p, l, o = {}) {
    const f = items.find(i => same(i, p, l));
    if (f) f.q += o.q || 0; else items.push({ p, l, q: o.q || 1, kg: o.kg || null, u: o.u || '' });
    save(); say(`${p}, ${l} added to your quote list`);
  }
  function drop(p, l) { items = items.filter(i => !same(i, p, l)); save(); say(`${p}, ${l} removed`); }

  const label = b => {
    const g = b.closest('.grp'), v = g?.querySelector('[data-variants] :checked'), n = g?.querySelector('[data-lengths]:not([hidden]) :checked');
    return (v ? v.value + ', ' : '') + b.dataset.l + (n ? ', ' + n.value : '');
  };
  const lengths = () => $$('[data-lengths]').forEach(d => { d.hidden = d.closest('.grp').querySelector('[data-variants] :checked').value !== d.dataset.lengths; });
  function paint() {
    $$('[data-count]').forEach(e => { e.textContent = items.length; });
    $$('button[data-p]').forEach(b => b.setAttribute('aria-pressed', has(b.dataset.p, label(b))));
    $$('.add').forEach(b => { b.textContent = b.getAttribute('aria-pressed') === 'true' ? 'Added' : 'Add'; });
    drawList();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-p]'); if (!b) return;
    const p = b.dataset.p, l = label(b);
    has(p, l) ? drop(p, l) : add(p, l, { kg: +b.dataset.kg || null, u: b.dataset.u });
  });
  $$('[data-variants], [data-lengths]').forEach(f => f.addEventListener('change', () => { lengths(); paint(); }));
  addEventListener('pageshow', () => { lengths(); paint(); }); // the browser may restore an earlier choice
  lengths();

  /* Menu */
  const menu = $('.menu'), nav = $('#nav');
  const setMenu = o => { nav.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); menu.textContent = o ? 'Close' : 'Menu'; };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });

  /* Size finder: "12mm", "12 mm", 2" and 2 inch all match */
  const norm = s => ' ' + s.toLowerCase().replace(/(\d)\s*(?:″|"|''|inch(?:es)?\b|in\b)/g, '$1in').replace(/×/g, ' x ').replace(/(\d)\s*x\s*(?=\d)/g, '$1 x ')
    .replace(/(\d)\s+(mm|kg|ft|m)\b/g, '$1$2').replace(/#\s+/g, '#').replace(/[(),./-]+(?!\d)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const stem = w => (/^[a-z]{4,}s$/.test(w) ? w.slice(0, -1) : w);
  const index = (window.CATALOGUE || []).map(c => ({ c, h: norm(c.n + ' ' + c.a), i: c.i.map(x => ({ x, h: norm(x.l) })) }));
  const hit = (h, w) => (/^[#\d]/.test(w) ? h.includes(' ' + w + ' ') || (/^#?\d+(\.\d+)?$/.test(w) && new RegExp('[ ]' + w.replace('.', '\\.') + '(mm|kg|ft|in|m)? ').test(h)) : h.includes(' ' + stem(w)));
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  function search(q) {
    const words = norm(q).trim().split(' ').filter(w => w && w !== 'x' && w !== 'of' && w !== 'the');
    if (!words.length) return null;
    const prods = [], sizes = [];
    for (const { c, h, i } of index) {
      const rest = words.filter(w => !hit(h, w));
      if (!rest.length) { prods.push(c); continue; }
      const m = i.filter(s => rest.every(w => hit(s.h, w)));
      // a product named by the query outranks one matched on size alone
      m.slice(0, rest.length < words.length ? 12 : 4).forEach(s => sizes.push({ c, x: s.x, r: rest.length }));
    }
    sizes.sort((a, b) => a.r - b.r);
    return { prods, sizes: sizes.slice(0, 24) };
  }
  $$('[data-find]').forEach(f => {
    const inp = $('input', f), out = $('.hits', f);
    const run = () => {
      const r = search(inp.value);
      if (!r) { out.innerHTML = ''; return; }
      const svg = c => `<svg viewBox="0 0 48 48" aria-hidden="true">${c.g}</svg>`;
      const href = c => `${base}products/${c.id}.html`;
      out.innerHTML = r.prods.map(c => `<div class="hit">${svg(c)}<a href="${href(c)}">${c.n}<span>${c.s}</span></a><span></span></div>`).join('')
        + r.sizes.map(({ c, x }) => `<div class="hit">${svg(c)}<a href="${href(c)}">${x.l}<span>${c.n}${x.k ? ', ' + fmt(x.k) + ' kg' : ''}</span></a><button class="add" type="button" data-p="${esc(c.n)}" data-l="${esc(x.l)}"${x.k ? ` data-kg="${x.k}"` : ''}${x.u ? ` data-u="${x.u}"` : ''} aria-label="Add ${esc(x.l)} ${esc(c.n)}">Add</button></div>`).join('')
        || `<p class="hits__none">Nothing listed for “${esc(inp.value)}”. Try a size such as 16 mm or a product name, or <a class="link" href="${base}quote.html">ask us for it</a>.</p>`;
      out.scrollTop = 0; paint();
    };
    inp.addEventListener('input', run);
    inp.addEventListener('focus', run);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('.hit a', out); if (a) a.focus(); } });
    f.addEventListener('keydown', e => { if (e.key === 'Escape') { out.innerHTML = ''; } });
    document.addEventListener('click', e => { if (!f.contains(e.target)) out.innerHTML = ''; });
    f.addEventListener('focusout', e => { if (e.relatedTarget && !f.contains(e.relatedTarget)) out.innerHTML = ''; });
    $$('[data-try]', f).forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.try; inp.focus({ preventScroll: true }); run(); }));
  });

  /* Product wall filter */
  const chips = $('[data-chips]');
  if (chips) chips.addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    $$('.chip', chips).forEach(x => x.setAttribute('aria-pressed', x === c));
    $$('[data-wall] a').forEach(a => { const off = !!c.dataset.f && a.dataset.f !== c.dataset.f; a.classList.toggle('off', off); off ? a.setAttribute('tabindex', '-1') : a.removeAttribute('tabindex'); });
  });

  /* Quantity steppers */
  const clampQ = v => Math.min(9999, Math.max(1, Math.round(+v) || 1));
  document.addEventListener('click', e => {
    const b = e.target.closest('.qty button'); if (!b) return;
    const i = $('input', b.parentNode); i.value = clampQ(+i.value + +b.dataset.d); i.dispatchEvent(new Event('change', { bubbles: true }));
  });

  /* Plate weights */
  const w = $('[data-weigh]');
  if (w) {
    const q = $('.qty input', w);
    const cur = () => { const g = $('[name=pt]:checked', w).value, r = $(`[name=th${g}]:checked`, w); return { g, kg: +r.value, l: r.dataset.l }; };
    const draw = () => {
      const c = cur(), n = clampQ(q.value), t = Math.round(c.kg * n * 100) / 100;
      $$('.stack', w).forEach(s => { s.hidden = s.dataset.g !== c.g; });
      $('[data-what]', w).textContent = c.l; $('[data-kg]', w).textContent = fmt(t);
      $('[data-sub]', w).textContent = n === 1 ? '1 sheet' : `${fmt(n)} sheets at ${fmt(c.kg)} kg each` + (t >= 1000 ? `, ${(t / 1000).toFixed(2)} metric tons` : '');
    };
    w.addEventListener('change', () => { q.value = clampQ(q.value); draw(); }); w.addEventListener('input', draw);
    const btn = $('[data-addplate]', w); let tm;
    btn.addEventListener('click', () => { const c = cur(); add('Steel plates', c.l, { q: clampQ(q.value), kg: c.kg, u: 'sheet' }); btn.textContent = 'Added to your list'; clearTimeout(tm); tm = setTimeout(() => { btn.textContent = 'Add to quote list'; }, 2200); });
    draw();
  }

  /* Unlisted size */
  $$('[data-other]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault(); const v = f.o.value.trim(), s = $('[data-say]', f.parentNode);
    if (!v) { s.textContent = 'Type the size you need first.'; f.o.focus(); return; }
    if (!has(f.dataset.p, v)) add(f.dataset.p, v); f.reset(); s.textContent = `“${v}” is on your quote list.`;
  }));

  /* Nail machine video: plays in view, always pausable */
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('video[data-auto]').forEach(v => {
    const b = $('[data-pause]', v.parentNode); let stopped = calm;
    const sync = () => { b.textContent = v.paused ? 'Play' : 'Pause'; };
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    b.addEventListener('click', () => { stopped = !v.paused; v.paused ? v.play().catch(() => {}) : v.pause(); });
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !stopped) v.play().catch(() => {}); else if (!e.isIntersecting) v.pause(); }, { threshold: .3 }).observe(v);
  });

  /* Quote page */
  const ql = $('[data-qlist]');
  function drawList() {
    if (!ql) return;
    ql.innerHTML = items.map((i, n) => `<li data-n="${n}"><div><b>${esc(i.p)}</b><span class="muted">${esc(i.l)}</span></div><div class="qty"><button type="button" data-d="-1" aria-label="Fewer">−</button><input type="number" min="1" max="9999" inputmode="numeric" value="${+i.q || 1}" aria-label="Quantity of ${esc(i.p)}, ${esc(i.l)}"><button type="button" data-d="1" aria-label="More">+</button></div><button class="x" type="button" aria-label="Remove ${esc(i.p)}, ${esc(i.l)}">Remove</button></li>`).join('');
    ql.hidden = !items.length; $('[data-qempty]').hidden = !!items.length;
    sum();
  }
  const plateKg = () => items.filter(i => i.u === 'sheet' && i.kg).reduce((t, i) => t + i.kg * i.q, 0);
  function sum() { const t = plateKg(); $('[data-qsum]').textContent = t ? `Steel plates on this list weigh ${fmt(Math.round(t * 100) / 100)} kg.` : ''; }
  if (ql) {
    ql.addEventListener('change', e => { const li = e.target.closest('li'); if (!li) return; const i = items[li.dataset.n]; i.q = clampQ(e.target.value); e.target.value = i.q; try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ } sum(); });
    ql.addEventListener('click', e => { if (!e.target.closest('.x')) return; const n = +e.target.closest('li').dataset.n, i = items[n]; drop(i.p, i.l); ($$('.x', ql)[Math.min(n, items.length - 1)] || $('[data-qempty] a')).focus(); });
    const f = $('[data-qform]'), out = $('[data-say]', f);
    const text = () => {
      const L = ['Quotation request', ''];
      items.forEach((i, n) => L.push(`${n + 1}. ${i.p}: ${i.l}, qty ${i.q}`));
      if (plateKg()) L.push('', `Total listed plate weight: ${fmt(Math.round(plateKg() * 100) / 100)} kg`);
      L.push('', `Name: ${f.name.value.trim()}`);
      if (f.company.value.trim()) L.push(`Company: ${f.company.value.trim()}`);
      L.push(`Contact number: ${f.phone.value.trim()}`);
      if (f.address.value.trim()) L.push(`Delivery address: ${f.address.value.trim()}`);
      if (f.remarks.value.trim()) L.push(`Remarks: ${f.remarks.value.trim()}`);
      return L.join('\n');
    };
    const check = () => {
      const bad = [];
      const set = (el, id, m) => { $('#' + id).textContent = m; m ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); if (m) bad.push(el); };
      set(f.elements.name, 'e-name', f.elements.name.value.trim() ? '' : 'Write your name.');
      set(f.phone, 'e-tel', f.phone.value.replace(/\D/g, '').length >= 7 ? '' : 'Write a phone number with at least 7 digits.');
      set(f.remarks, 'e-re', items.length || f.remarks.value.trim() ? '' : 'Add a product to your list, or describe what you need here.');
      if (bad[0]) { bad[0].focus(); out.textContent = ''; }
      return !bad.length;
    };
    const copy = async t => {
      try { await navigator.clipboard.writeText(t); return true; } catch {
        const a = Object.assign(document.createElement('textarea'), { value: t }); a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ } a.remove(); return ok;
      }
    };
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (!check()) return;
      let body = text(); const subject = 'Quotation request' + (f.company.value.trim() ? ` from ${f.company.value.trim()}` : '');
      out.textContent = `Opening your email app. If nothing opens, copy the request and send it to ${EMAIL}.`;
      if (encodeURIComponent(body).length > 1800) { // some mail apps cut off long links
        const ok = await copy(body);
        if (ok) { body = 'Please paste the copied request here.'; out.textContent = 'Your list is long, so we copied it. Paste it into the email that opens.'; }
      }
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
    });
    $('[data-copy]', f).addEventListener('click', async () => { if (!check()) return; out.textContent = (await copy(text())) ? `Copied. Paste it into an email to ${EMAIL} or a chat.` : 'Your browser blocked copying. Use the email button instead.'; });
  }

  addEventListener('storage', e => { if (e.key === KEY) { load(); paint(); } });
  addEventListener('pageshow', () => { load(); paint(); });
  load(); paint();
})();
