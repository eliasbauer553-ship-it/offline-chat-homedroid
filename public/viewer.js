// Datei-Betrachter (7.7): Vollbild-Fotos mit Zoom, Blättern und Miniaturen sowie ein eigener PDF-Betrachter (pdf.js, offline).
// Außerdem: HEIC-Fotos vom iPad werden beim Hochladen in JPEG umgewandelt.
(function (g) {
  'use strict';
  const d = document;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = {
    x: '<path d="M18 6 6 18M6 6l12 12"/>', dl: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/>', rot: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', pages: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>', fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>', width: '<path d="M4 12h16M7 8l-4 4 4 4M17 8l4 4-4 4"/>', up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  };
  const ico = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
  const btn = (act, ic, title, extra = '') => `<button type="button" class="vw-btn" data-a="${act}" title="${esc(title)}" aria-label="${esc(title)}" ${extra}>${ico(ic)}</button>`;
  const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  let open = null;                                                          // aktuell offener Betrachter
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const whoIs = id => { try { const u = (typeof users !== 'undefined' ? users : []).find(x => x.id === id); return u ? u.displayName : ''; } catch { return ''; } };

  function shell(kind) {
    const el = d.createElement('div'); el.className = 'vw vw-k-' + kind; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); d.body.append(el); d.documentElement.classList.add('vw-lock'); return el;
  }
  function closeViewer() { if (!open) return; try { open.destroy(); } catch {} open.el.remove(); d.removeEventListener('keydown', open.key, true); open = null; d.documentElement.classList.remove('vw-lock'); }

  // ======================= Fotos =======================
  function openImages(items, index) {
    closeViewer();
    const el = shell('img'); let i = Math.max(0, Math.min(items.length - 1, index || 0));
    let nw = 1, nh = 1, z = 1, tx = 0, ty = 0, rot = 0, W = 1, H = 1, showInfo = false, loaded = false;
    el.innerHTML = `<div class="vw-top"><div class="vw-title"><b></b><small></small></div><div class="vw-spacer"></div>${btn('rot', 'rot', 'Drehen (R)')}${btn('out', 'minus', 'Verkleinern (−)')}<button type="button" class="vw-pct" data-a="reset" title="Auf Fenstergröße (0)">100 %</button>${btn('in', 'plus', 'Vergrößern (+)')}${btn('info', 'info', 'Informationen (I)')}<a class="vw-btn" data-a="dl" title="Herunterladen" aria-label="Herunterladen">${ico('dl')}</a>${btn('close', 'x', 'Schließen (Esc)')}</div>
      <div class="vw-stage"><img class="vw-img" alt="" draggable="false">${items.length > 1 ? `<button type="button" class="vw-nav vw-prev" data-a="prev" aria-label="Vorheriges Bild">${ico('left', 28)}</button><button type="button" class="vw-nav vw-next" data-a="next" aria-label="Nächstes Bild">${ico('right', 28)}</button>` : ''}<div class="vw-hint">Doppeltippen zum Zoomen · Zwei Finger zum Vergrößern · Wischen zum Blättern</div><div class="vw-load">Wird geladen …</div></div>
      <div class="vw-info" hidden></div>${items.length > 1 ? `<div class="vw-thumbs">${items.map((it, k) => `<button type="button" data-k="${k}" aria-label="Bild ${k + 1}"><img loading="lazy" src="${esc(it.thumb || it.src)}" alt=""></button>`).join('')}</div>` : ''}`;
    const stage = el.querySelector('.vw-stage'), img = el.querySelector('.vw-img'), pct = el.querySelector('.vw-pct'), hint = el.querySelector('.vw-hint');
    const dims = () => { const r = ((rot % 180) + 180) % 180 === 90; return [r ? nh : nw, r ? nw : nh]; };
    const base = () => { const [w, h] = dims(); return Math.min(W / w, H / h); };
    const clamp = () => { const [w, h] = dims(), s = base() * z, mx = Math.max(0, (w * s - W) / 2), my = Math.max(0, (h * s - H) / 2); tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); };
    const apply = () => { clamp(); const s = base() * z; img.style.transform = `translate(${tx}px,${ty}px) rotate(${rot}deg) scale(${s})`; pct.textContent = Math.round(z * 100) + ' %'; };
    const measure = () => { const r = stage.getBoundingClientRect(); W = r.width || 1; H = r.height || 1; apply(); };
    const infoText = () => { const it = items[i]; el.querySelector('.vw-info').innerHTML = `<div><b>${esc(it.name)}</b></div><div>${esc(it.size ? fmtSize(it.size) : '')}${loaded ? ' · ' + nw + ' × ' + nh + ' Pixel' : ''}</div><div>${esc(it.by || '')}${it.at ? ' · ' + esc(new Date(it.at).toLocaleString('de-DE')) : ''}</div>`; };
    function show(k) {
      i = (k + items.length) % items.length; const it = items[i]; loaded = false; z = 1; tx = ty = 0; rot = 0;
      el.querySelector('.vw-title b').textContent = it.name || 'Bild'; el.querySelector('.vw-title small').textContent = items.length > 1 ? (i + 1) + ' von ' + items.length : '';
      el.querySelector('[data-a=dl]').href = it.download || it.src; el.querySelector('[data-a=dl]').setAttribute('download', it.name || '');
      el.querySelector('.vw-load').style.display = ''; img.style.opacity = '0';
      el.querySelectorAll('.vw-thumbs button').forEach((b, n) => { b.classList.toggle('on', n === i); if (n === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      img.onload = () => { nw = img.naturalWidth || 1; nh = img.naturalHeight || 1; loaded = true; el.querySelector('.vw-load').style.display = 'none'; img.style.opacity = '1'; measure(); infoText(); };
      img.onerror = () => { el.querySelector('.vw-load').textContent = 'Bild konnte nicht geladen werden.'; };
      img.src = it.src; infoText(); apply();
      for (const n of [i + 1, i - 1]) { const o = items[(n + items.length) % items.length]; if (o && o !== it) new Image().src = o.src; }       // Nachbarn vorladen
    }
    const zoomAt = (px, py, nz) => { nz = Math.max(1, Math.min(10, nz)); const k = nz / z, cx = px - W / 2, cy = py - H / 2; tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; z = nz; apply(); };
    // Zeiger: ein Finger/Maus = Verschieben oder Wischen, zwei Finger = Zoomen
    const P = new Map(); let g0 = null, lastTap = { t: 0, x: 0, y: 0 };
    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('.vw-nav')) return; stage.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      hint.style.opacity = '0';
      if (P.size === 2) { const [a, b] = [...P.values()]; g0 = { pinch: true, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
      else if (P.size === 1) g0 = { x: e.clientX, y: e.clientY, tx0: tx, ty0: ty, t: performance.now(), moved: false };
    });
    stage.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (P.size === 2 && g0 && g0.pinch) { const [a, b] = [...P.values()], r = stage.getBoundingClientRect(), dist = Math.hypot(a.x - b.x, a.y - b.y) || 1; const nz = Math.max(1, Math.min(10, g0.z0 * dist / g0.dist)); const k = nz / z, cx = (a.x + b.x) / 2 - r.left - W / 2, cy = (a.y + b.y) / 2 - r.top - H / 2; tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; z = nz; apply(); return; }
      if (P.size === 1 && g0 && !g0.pinch) { const dx = e.clientX - g0.x, dy = e.clientY - g0.y; if (Math.hypot(dx, dy) > 6) g0.moved = true; if (z > 1.01) { tx = g0.tx0 + dx; ty = g0.ty0 + dy; apply(); } else if (g0.moved) { img.style.transform = `translate(${dx}px,${Math.max(0, dy)}px) rotate(${rot}deg) scale(${base()})`; img.style.opacity = String(Math.max(0.35, 1 - Math.max(0, dy) / 400)); } }
    });
    const end = e => {
      const had = P.delete(e.pointerId); if (!had) return;
      if (g0 && g0.pinch) { if (P.size < 2) { g0 = null; if (z < 1.02) { z = 1; tx = ty = 0; apply(); } } return; }
      if (!g0) return; const dx = e.clientX - g0.x, dy = e.clientY - g0.y, dt = performance.now() - g0.t, G = g0; g0 = null;
      if (z <= 1.01 && G.moved) {
        if (Math.abs(dx) > 60 && Math.abs(dy) < 90 && dt < 700 && items.length > 1) { show(i + (dx < 0 ? 1 : -1)); return; }
        if (dy > 130) { closeViewer(); return; }
        apply(); img.style.opacity = '1'; return;
      }
      if (!G.moved && e.pointerType !== 'mouse') {                          // Tippen (Finger/Stift): Doppeltippen = Zoom (Maus nutzt dblclick)
        const now = performance.now(), r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        if (now - lastTap.t < 330 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) { z > 1.05 ? (z = 1, tx = ty = 0, apply()) : zoomAt(x, y, 2.6); lastTap = { t: 0, x: 0, y: 0 }; }
        else { lastTap = { t: now, x, y }; }
      }
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });
    stage.addEventListener('dblclick', e => { if (e.pointerType === 'touch') return; const r = stage.getBoundingClientRect(); z > 1.05 ? (z = 1, tx = ty = 0, apply()) : zoomAt(e.clientX - r.left, e.clientY - r.top, 2.6); });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a],[data-k]'); if (!b) return;
      if (b.dataset.k != null) return show(+b.dataset.k);
      const a = b.dataset.a;
      if (a === 'close') closeViewer(); else if (a === 'prev') show(i - 1); else if (a === 'next') show(i + 1); else if (a === 'rot') { rot = (rot + 90) % 360; apply(); }
      else if (a === 'in') zoomAt(W / 2, H / 2, z * 1.4); else if (a === 'out') zoomAt(W / 2, H / 2, z / 1.4); else if (a === 'reset') { z = 1; tx = ty = 0; apply(); }
      else if (a === 'info') { showInfo = !showInfo; el.querySelector('.vw-info').hidden = !showInfo; }
    });
    const key = e => {
      if (!open || open.el !== el) return; const k = e.key;
      if (k === 'Escape') { e.preventDefault(); closeViewer(); } else if (k === 'ArrowRight' && z <= 1.01) show(i + 1); else if (k === 'ArrowLeft' && z <= 1.01) show(i - 1);
      else if (k === '+' || k === '=') zoomAt(W / 2, H / 2, z * 1.4); else if (k === '-') zoomAt(W / 2, H / 2, z / 1.4); else if (k === '0') { z = 1; tx = ty = 0; apply(); }
      else if (k === 'r' || k === 'R') { rot = (rot + 90) % 360; apply(); } else if (k === 'i' || k === 'I') { showInfo = !showInfo; el.querySelector('.vw-info').hidden = !showInfo; }
      else if (k === 'Home') show(0); else if (k === 'End') show(items.length - 1);
      else return; e.stopPropagation();
    };
    d.addEventListener('keydown', key, true);
    const ro = new ResizeObserver(measure); ro.observe(stage);
    open = { el, key, destroy() { ro.disconnect(); } }; show(i); setTimeout(() => { hint.style.opacity = '0'; }, 3500);
  }

  // ======================= PDF =======================
  let pdfjsP = null;
  function loadPdfjs() {
    if (!pdfjsP) pdfjsP = import('/vendor/pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'; return m; });
    return pdfjsP;
  }
  function openPdf(item) {
    closeViewer();
    const el = shell('pdf'), pkey = 'oc.pdf.' + (item.id || item.src);
    el.innerHTML = `<div class="vw-top"><button type="button" class="vw-btn" data-a="side" title="Seitenleiste" aria-label="Seitenleiste">${ico('pages')}</button><div class="vw-title"><b>${esc(item.name || 'PDF')}</b><small class="vw-pgs"></small></div><div class="vw-spacer"></div>
      <div class="vw-pager"><button type="button" class="vw-btn sm" data-a="pprev" title="Vorherige Seite" aria-label="Vorherige Seite">${ico('up', 18)}</button><input class="vw-pg" inputmode="numeric" aria-label="Seite" value="1"><span class="vw-of"> / 1</span><button type="button" class="vw-btn sm" data-a="pnext" title="Nächste Seite" aria-label="Nächste Seite">${ico('down', 18)}</button></div>
      ${btn('out', 'minus', 'Verkleinern (−)')}<button type="button" class="vw-pct" data-a="fitw" title="Seitenbreite">100 %</button>${btn('in', 'plus', 'Vergrößern (+)')}${btn('fitp', 'fit', 'Ganze Seite')}${btn('search', 'search', 'Suchen (Strg+F)')}${btn('dark', 'moon', 'Dunkle Seiten')}<a class="vw-btn" data-a="dl" href="${esc(item.download || item.src)}" download="${esc(item.name || '')}" title="Herunterladen" aria-label="Herunterladen">${ico('dl')}</a>${btn('close', 'x', 'Schließen (Esc)')}</div>
      <div class="vw-searchbar" hidden><input type="search" placeholder="Im Dokument suchen …" aria-label="Suchen"><span class="vw-sres"></span>${btn('sprev', 'up', 'Vorheriger Treffer')}${btn('snext', 'down', 'Nächster Treffer')}</div>
      <div class="vw-body"><aside class="vw-side" hidden><div class="vw-tabs"><button type="button" data-t="thumbs" class="on">Seiten</button><button type="button" data-t="outline">Gliederung</button></div><div class="vw-thumbs-list"></div><div class="vw-outline" hidden></div></aside><div class="vw-scroll"><div class="vw-content"></div><div class="vw-load">PDF wird geladen …</div></div></div>`;
    const $ = s => el.querySelector(s), scroll = $('.vw-scroll'), content = $('.vw-content'), loadMsg = $('.vw-load');
    let pdf = null, N = 0, page1 = null, zoom = 1, mode = 'width', pages = [], io = null, tio = null, dark = false, dead = false, term = '', hits = [], hitI = -1, textCache = new Map();
    const dpr = Math.min(2, g.devicePixelRatio || 1);
    const saved = store.get(pkey) || {};
    const fitW = () => (scroll.clientWidth - 24) / page1.width;
    const fitP = () => Math.min((scroll.clientWidth - 24) / page1.width, (scroll.clientHeight - 24) / page1.height);
    const scale = () => (mode === 'width' ? fitW() : mode === 'page' ? fitP() : 1) * zoom;
    const setPct = () => { $('.vw-pct').textContent = Math.round(scale() / (fitW() || 1) * 100) + ' %'; };
    const curPage = () => { const mid = scroll.scrollTop + scroll.clientHeight * 0.35; for (let k = 0; k < pages.length; k++) { const p = pages[k]; if (p.top + p.h > mid) return k; } return Math.max(0, pages.length - 1); };

    function layout(keepAnchor) {
      const s = scale(); let y = 12;
      for (const p of pages) { p.w = p.vp1.width * s; p.h = p.vp1.height * s; p.top = y; p.div.style.width = p.w + 'px'; p.div.style.height = p.h + 'px'; p.div.style.setProperty('--scale-factor', s); p.div.style.setProperty('--total-scale-factor', s); p.div.style.top = y + 'px'; y += p.h + 12; p.rendered = false; p.canvas.width = 0; p.text.innerHTML = ''; }
      content.style.height = y + 'px'; content.style.width = Math.max(...pages.map(p => p.w)) + 24 + 'px';
      for (const p of pages) p.div.style.left = Math.max(12, (Math.max(scroll.clientWidth, parseFloat(content.style.width)) - p.w) / 2) + 'px';
      setPct(); if (keepAnchor) { scroll.scrollTop = keepAnchor.top(pages); scroll.scrollLeft = keepAnchor.left ? keepAnchor.left() : scroll.scrollLeft; }
      pages.forEach(p => { if (io) { io.unobserve(p.div); io.observe(p.div); } });
    }
    async function render(p) {
      if (p.rendering || p.rendered || dead) return; p.rendering = true;
      try {
        const page = await pdf.getPage(p.n); if (dead) return; const s = scale(), vp = page.getViewport({ scale: s });
        if (Math.abs(vp.width - p.w) > 2 || Math.abs(vp.height - p.h) > 2) { p.vp1 = page.getViewport({ scale: 1 }); layout({ top: pages => pages[p.n - 1].top - Math.max(0, 0) }); }
        const cv = p.canvas; cv.width = Math.round(vp.width * dpr); cv.height = Math.round(vp.height * dpr); cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px';
        const task = page.render({ canvasContext: cv.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null, canvas: cv }); await task.promise;
        p.text.innerHTML = ''; const tl = new (await loadPdfjs()).TextLayer({ textContentSource: page.streamTextContent(), container: p.text, viewport: vp }); await tl.render();
        p.rendered = true; if (term) highlight(p);
      } catch (err) { if (!/cancel/i.test(String(err && err.message))) console.warn('PDF-Seite', p.n, err); }
      finally { p.rendering = false; }
    }
    function release() {                                                    // weit entfernte Seiten freigeben (Speicher auf dem iPad)
      const c = curPage(); for (const p of pages) if (Math.abs(p.n - 1 - c) > 6 && p.rendered) { p.canvas.width = 0; p.text.innerHTML = ''; p.rendered = false; }
    }
    function goto(n, smooth) { n = Math.max(1, Math.min(N, n)); const p = pages[n - 1]; if (p) scroll.scrollTo({ top: p.top - 8, behavior: smooth ? 'smooth' : 'auto' }); }
    const updatePager = () => { const c = curPage() + 1; const inp = $('.vw-pg'); if (d.activeElement !== inp) inp.value = c; $('.vw-pgs').textContent = c + ' von ' + N; store.set(pkey, { page: c, zoom, mode }); };
    scroll.addEventListener('scroll', () => { updatePager(); release(); }, { passive: true });

    // Zoom: Knöpfe, Strg+Mausrad, Pinch (mit Vorschau per CSS, danach scharf neu gerendert)
    function setZoom(nz, ax, ay) {
      nz = Math.max(0.25, Math.min(6, nz)); if (nz === zoom) return;
      const sx = scroll.scrollLeft, sy = scroll.scrollTop, px = ax == null ? scroll.clientWidth / 2 : ax, py = ay == null ? scroll.clientHeight / 2 : ay, k = nz / zoom;
      const cx = (sx + px), cy = (sy + py); zoom = nz;
      layout({ top: () => cy * k - py, left: () => cx * k - px });
    }
    const zin = () => setZoom(zoom * 1.25), zout = () => setZoom(zoom / 1.25);
    scroll.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const r = scroll.getBoundingClientRect(); setZoom(zoom * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const P = new Map(); let pin = null;
    scroll.addEventListener('pointerdown', e => { P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 2) { const [a, b] = [...P.values()], r = scroll.getBoundingClientRect(); pin = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, r: 1, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top }; content.style.transformOrigin = (scroll.scrollLeft + pin.mx) + 'px ' + (scroll.scrollTop + pin.my) + 'px'; } });
    scroll.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (P.size === 2 && pin) { const [a, b] = [...P.values()]; pin.r = Math.max(0.3, Math.min(5, (Math.hypot(a.x - b.x, a.y - b.y) || 1) / pin.dist)); content.style.transform = `scale(${pin.r})`; e.preventDefault(); } });
    const pend = e => { P.delete(e.pointerId); if (pin && P.size < 2) { const q = pin; pin = null; content.style.transform = ''; setZoom(zoom * q.r, q.mx, q.my); } };
    scroll.addEventListener('pointerup', pend); scroll.addEventListener('pointercancel', pend);
    let lastTap = 0; scroll.addEventListener('dblclick', e => { if (e.target.closest('.textLayer span')) return; const r = scroll.getBoundingClientRect(); zoom > 1.05 ? setZoom(1, e.clientX - r.left, e.clientY - r.top) : setZoom(2, e.clientX - r.left, e.clientY - r.top); void lastTap; });

    // Suche
    async function pageText(n) { if (textCache.has(n)) return textCache.get(n); const page = await pdf.getPage(n), tc = await page.getTextContent(), t = tc.items.map(i => i.str).join(' ').toLowerCase(); textCache.set(n, t); return t; }
    function highlight(p) {
      if (!term) return; const t = term.toLowerCase();
      p.text.querySelectorAll('span').forEach(sp => { if (sp.textContent && sp.textContent.toLowerCase().includes(t)) sp.classList.add('hit'); });
    }
    function clearHits() { el.querySelectorAll('.textLayer .hit').forEach(s => s.classList.remove('hit')); }
    async function runSearch(q) {
      term = q.trim(); hits = []; hitI = -1; clearHits(); $('.vw-sres').textContent = '';
      if (!term) return; $('.vw-sres').textContent = 'Suche …'; const t = term.toLowerCase();
      for (let n = 1; n <= N && !dead; n++) { const tx = await pageText(n); let at = 0, c = 0; while ((at = tx.indexOf(t, at)) !== -1 && c < 50) { hits.push(n); at += t.length; c++; } if (term !== q.trim()) return; }
      $('.vw-sres').textContent = hits.length ? '1 / ' + hits.length : 'Kein Treffer'; pages.forEach(p => p.rendered && highlight(p)); if (hits.length) jump(0);
    }
    function jump(k) { if (!hits.length) return; hitI = (k + hits.length) % hits.length; $('.vw-sres').textContent = (hitI + 1) + ' / ' + hits.length; goto(hits[hitI], true); const p = pages[hits[hitI] - 1]; if (p) { render(p).then(() => highlight(p)); } }

    // Seitenleiste: Miniaturen und Gliederung
    function buildSide() {
      const list = $('.vw-thumbs-list'); list.innerHTML = pages.map(p => `<button type="button" class="vw-th" data-n="${p.n}" aria-label="Seite ${p.n}"><canvas></canvas><span>${p.n}</span></button>`).join('');
      tio = new IntersectionObserver(async es => { for (const en of es) if (en.isIntersecting && !en.target.__done) { en.target.__done = 1; const n = +en.target.dataset.n; try { const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), s = 110 / vp.width, v = page.getViewport({ scale: s * dpr }), cv = en.target.querySelector('canvas'); cv.width = v.width; cv.height = v.height; cv.style.width = '110px'; await page.render({ canvasContext: cv.getContext('2d'), viewport: v, canvas: cv }).promise; } catch {} } }, { root: list, rootMargin: '300px' });
      list.querySelectorAll('.vw-th').forEach(b => tio.observe(b));
    }
    async function buildOutline() {
      const box = $('.vw-outline'); let out = null; try { out = await pdf.getOutline(); } catch {}
      if (!out || !out.length) { box.innerHTML = '<p class="vw-muted">Dieses Dokument hat keine Gliederung.</p>'; return; }
      const mk = (items, lvl) => '<ul>' + items.map(it => `<li><button type="button" class="vw-ol" style="padding-left:${8 + lvl * 14}px" data-dest="${esc(JSON.stringify(it.dest))}">${esc(it.title || '(ohne Titel)')}</button>${it.items && it.items.length ? mk(it.items, lvl + 1) : ''}</li>`).join('') + '</ul>';
      box.innerHTML = mk(out, 0);
      box.onclick = async e => { const b = e.target.closest('.vw-ol'); if (!b) return; try { let dest = JSON.parse(b.dataset.dest); if (typeof dest === 'string') dest = await pdf.getDestination(dest); if (Array.isArray(dest)) { const idx = typeof dest[0] === 'object' ? await pdf.getPageIndex(dest[0]) : dest[0]; goto(idx + 1, true); if (innerWidth < 760) $('.vw-side').hidden = true; } } catch {} };
    }

    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a],[data-t],.vw-th'); if (!b) return;
      if (b.classList.contains('vw-th')) { goto(+b.dataset.n); if (innerWidth < 760) $('.vw-side').hidden = true; return; }
      if (b.dataset.t) { el.querySelectorAll('.vw-tabs button').forEach(x => x.classList.toggle('on', x === b)); $('.vw-thumbs-list').hidden = b.dataset.t !== 'thumbs'; $('.vw-outline').hidden = b.dataset.t !== 'outline'; if (b.dataset.t === 'outline' && !b.__o) { b.__o = 1; buildOutline(); } return; }
      const a = b.dataset.a;
      if (a === 'close') closeViewer(); else if (a === 'in') zin(); else if (a === 'out') zout(); else if (a === 'fitw') { mode = 'width'; zoom = 1; layout({ top: () => pages[curPage()].top - 8 }); }
      else if (a === 'fitp') { mode = 'page'; zoom = 1; const c = curPage(); layout({ top: () => pages[c].top - 8 }); } else if (a === 'pprev') goto(curPage()); else if (a === 'pnext') goto(curPage() + 2);
      else if (a === 'side') { const s = $('.vw-side'); s.hidden = !s.hidden; if (!s.hidden && !tio) buildSide(); setTimeout(() => layout({ top: () => pages[Math.min(curPage(), pages.length - 1)].top - 8 }), 0); }
      else if (a === 'search') { const sb = $('.vw-searchbar'); sb.hidden = !sb.hidden; if (!sb.hidden) sb.querySelector('input').focus(); else { term = ''; clearHits(); } }
      else if (a === 'dark') { dark = !dark; el.classList.toggle('vw-darkpages', dark); b.classList.toggle('on', dark); } else if (a === 'snext') jump(hitI + 1); else if (a === 'sprev') jump(hitI - 1);
    });
    $('.vw-pg').addEventListener('change', e => goto(parseInt(e.target.value, 10) || 1)); $('.vw-pg').addEventListener('keydown', e => e.stopPropagation());
    let st = null; $('.vw-searchbar input').addEventListener('input', e => { clearTimeout(st); const v = e.target.value; st = setTimeout(() => runSearch(v), 280); }); $('.vw-searchbar input').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); jump(hitI + (e.shiftKey ? -1 : 1)); } else if (e.key === 'Escape') { $('.vw-searchbar').hidden = true; term = ''; clearHits(); } });
    const key = e => {
      if (!open || open.el !== el) return; const k = e.key, mod = e.ctrlKey || e.metaKey;
      if (k === 'Escape') { e.preventDefault(); closeViewer(); } else if (mod && (k === 'f' || k === 'F')) { e.preventDefault(); $('.vw-searchbar').hidden = false; $('.vw-searchbar input').focus(); }
      else if (!mod && (k === '+' || k === '=')) zin(); else if (!mod && k === '-') zout(); else if (k === 'PageDown') { e.preventDefault(); goto(curPage() + 2, true); } else if (k === 'PageUp') { e.preventDefault(); goto(curPage(), true); }
      else if (k === 'Home' && !/INPUT/.test((e.target || {}).tagName)) goto(1); else if (k === 'End' && !/INPUT/.test((e.target || {}).tagName)) goto(N);
      else return; e.stopPropagation();
    };
    d.addEventListener('keydown', key, true);
    const rz = new ResizeObserver(() => { if (pdf && pages.length && mode !== 'free') { const c = curPage(); layout({ top: () => pages[c].top - 8 }); } }); rz.observe(scroll);
    open = { el, key, destroy() { dead = true; rz.disconnect(); io && io.disconnect(); tio && tio.disconnect(); try { pdf && pdf.destroy(); } catch {} } };

    (async () => {
      try {
        const lib = await loadPdfjs();
        const task = lib.getDocument({ url: item.src, cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', wasmUrl: '/vendor/pdfjs/wasm/', iccUrl: '/vendor/pdfjs/iccs/', isEvalSupported: false });
        task.onProgress = p => { if (p.total) loadMsg.textContent = 'PDF wird geladen … ' + Math.round(p.loaded / p.total * 100) + ' %'; };
        pdf = await task.promise; if (dead) return; N = pdf.numPages; const first = await pdf.getPage(1); page1 = first.getViewport({ scale: 1 });
        $('.vw-of').textContent = ' / ' + N; if (saved.mode) mode = saved.mode; zoom = saved.zoom || 1;
        for (let n = 1; n <= N; n++) {
          const div = d.createElement('div'); div.className = 'vw-pgbox'; div.dataset.n = n; const canvas = d.createElement('canvas'), text = d.createElement('div'); text.className = 'textLayer'; div.append(canvas, text); content.append(div);
          pages.push({ n, div, canvas, text, vp1: page1, w: 0, h: 0, top: 0, rendered: false });
        }
        io = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) { const p = pages[+en.target.dataset.n - 1]; render(p); const nx = pages[p.n], pv = pages[p.n - 2]; nx && render(nx); pv && render(pv); } }, { root: scroll, rootMargin: '600px 0px' });
        loadMsg.remove(); layout(); pages.forEach(p => io.observe(p.div)); if (saved.page > 1) goto(saved.page); updatePager();
        if (N > 1 && innerWidth >= 1000) { $('.vw-side').hidden = false; buildSide(); }
      } catch (err) { loadMsg.innerHTML = 'Das PDF konnte nicht angezeigt werden.<br><small>' + esc(err && err.message || err) + '</small><br><a class="vw-link" href="' + esc(item.download || item.src) + '" download>Datei herunterladen</a>'; }
    })();
  }

  // ======================= HEIC → JPEG beim Hochladen =======================
  async function prepareUpload(f) {
    try {
      if (!f || !(/heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name || ''))) return f;
      const bmp = await createImageBitmap(f); const max = 4096, s = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
      const c = d.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); if (!blob) return f;
      return new File([blob], (f.name || 'Foto').replace(/\.(heic|heif)$/i, '') + '.jpg', { type: 'image/jpeg' });
    } catch { return f; }
  }

  g.OCView = { openImages, openPdf, close: closeViewer, prepareUpload };

  // ======================= Einbindung in den Chat =======================
  function imageItems(roomId) {
    const list = (typeof files !== 'undefined' ? files : []).filter(f => (!roomId || f.roomId === roomId) && /^image\/(png|jpe?g|gif|webp)/.test(f.mime || '')).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return list.map(f => ({ id: f.id, name: f.name, size: f.size, by: whoIs(f.userId), at: f.createdAt, src: '/api/files/' + f.id + '?inline=1', download: '/api/files/' + f.id }));
  }
  function openImageById(id) {
    const room = typeof activeRoom !== 'undefined' ? activeRoom : null; let items = imageItems(room), k = items.findIndex(x => x.id === id);
    if (k < 0) { items = imageItems(null); k = items.findIndex(x => x.id === id); }
    if (k < 0) return false; openImages(items, k); return true;
  }
  const idOf = src => { const m = /\/api\/files\/([^/?#]+)/.exec(src || ''); return m && decodeURIComponent(m[1]); };
  function wire() {
    const ml = d.getElementById('message-list') || (typeof msgList !== 'undefined' ? msgList : null);
    if (ml && !ml.__vw) {
      ml.__vw = 1;
      ml.addEventListener('click', e => { const t = e.target; if (t.classList && t.classList.contains('attach-img')) { const id = idOf(t.getAttribute('src')); if (id && openImageById(id)) { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
    }
    if (typeof g.lightbox === 'function' && !g.lightbox.__vw) { const old = g.lightbox; g.lightbox = function (src) { const id = idOf(src); if (id && openImageById(id)) return; if (/^(data:|blob:)/.test(src || '')) return openImages([{ name: 'Bild', src }], 0); return old(src); }; g.lightbox.__vw = 1; }
    if (typeof g.previewFile === 'function' && !g.previewFile.__vw) {
      const old = g.previewFile; g.previewFile = function (id) { const f = (typeof files !== 'undefined' ? files : []).find(x => x.id === id); if (f && f.mime === 'application/pdf') { openPdf({ id: f.id, name: f.name, src: '/api/files/' + f.id + '?inline=1', download: '/api/files/' + f.id }); return; } if (f && /^image\//.test(f.mime) && openImageById(id)) return; return old(id); }; g.previewFile.__vw = 1;
    }
    if (typeof g.uploadFile === 'function' && !g.uploadFile.__vw) { const old = g.uploadFile; g.uploadFile = async function (f) { return old(await prepareUpload(f)); }; g.uploadFile.__vw = 1; }
    const fi = d.getElementById('file-input');
    if (fi && !fi.__vw && typeof g.uploadFile === 'function') { fi.__vw = 1; fi.onchange = async e => { const f = e.target.files[0]; if (!f) return; await g.uploadFile(f); e.target.value = ''; }; }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', wire); else wire();
})(window);
