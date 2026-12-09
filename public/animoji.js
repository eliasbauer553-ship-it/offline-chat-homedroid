/* Animierte Emojis für Offline Chat
 * - ersetzt Emojis in Nachrichten und Reaktionen durch animierte WebP-Bilder (/emoji/v1/)
 * - Emoji-Picker mit Kategorien, Suche und "Zuletzt benutzt"
 * - Gespeichert und gesendet wird weiterhin normales Unicode; Geräte ohne dieses Skript sehen das normale Emoji.
 * - Emojis ohne Animation bleiben unverändert (normales Systememoji).
 */
(function () {
  'use strict';
  const BASE = '/emoji/v1/';
  const RECENT_KEY = 'oc-recent-emoji';
  const DEFAULTS = ['👍','❤️','😂','🎉','😮','😢','🔥','👀','✅','🙏','💯','🤔','😊','😍','😎','🥳','😅','🤝','👏','💪','😴','🙄','😡','🤯','☕','🍕','🚀','⭐'];
  // Bereiche, in denen Emojis ersetzt werden (Nachrichten, Reaktionen, Zitate, Seitenleisten-Karten, Bearbeitungsverlauf)
  const SEL = '.message-text,.reaction,.detail-card,.hist-t,.reply-quote';
  const EMO = /(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/gu;

  let state = 'loading'; // loading | ready | failed
  let DATA = null;
  const KEYS = new Map(); // Schlüssel (Codepoints) -> Glyphe
  const waiters = [];

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function keyOf(s) {
    const parts = [];
    for (const ch of s) { const c = ch.codePointAt(0); if (c !== 0xFE0F && c !== 0xFE0E) parts.push(c.toString(16)); }
    return parts.join('-');
  }
  const src = k => BASE + k + '.webp';

  function makeImg(glyph, k) {
    const i = document.createElement('img');
    i.className = 'aemoji'; i.src = src(k); i.alt = glyph; i.draggable = false;
    i.loading = 'lazy'; i.decoding = 'async';
    return i;
  }

  /* ---------- Text -> Bilder ---------- */
  function upgradeText(n) {
    const s = n.nodeValue;
    if (!s) return false;
    EMO.lastIndex = 0;
    let m, last = 0, frag = null;
    while ((m = EMO.exec(s))) {
      const k = keyOf(m[0]);
      if (!KEYS.has(k)) continue;
      frag = frag || document.createDocumentFragment();
      if (m.index > last) frag.append(s.slice(last, m.index));
      frag.append(makeImg(m[0], k));
      last = m.index + m[0].length;
    }
    if (!frag) return false;
    if (last < s.length) frag.append(s.slice(last));
    n.replaceWith(frag);
    return true;
  }

  function markJumbo(c) {
    let n = 0, ok = true;
    for (const ch of c.childNodes) {
      if (ch.nodeType === 3) { if (ch.nodeValue.trim()) ok = false; }
      else if (ch.nodeType === 1) { if (ch.classList.contains('aemoji')) n++; else if (!ch.matches('small.edited,br')) ok = false; }
    }
    c.classList.toggle('jumbo', ok && n >= 1 && n <= 8);
  }

  function processContainer(c) {
    const todo = [];
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement && n.parentElement.closest('pre,code,textarea,input,script,style'))
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    while (w.nextNode()) todo.push(w.currentNode);
    for (const n of todo) upgradeText(n);
    if (c.classList.contains('message-text')) markJumbo(c);
  }

  function processRoot(root) {
    if (state !== 'ready' || !root) return;
    const list = new Set();
    if (root.nodeType === 1) {
      const own = root.closest(SEL);
      if (own) list.add(own);
      root.querySelectorAll(SEL).forEach(e => list.add(e));
    } else if (root.nodeType === 3) {
      const own = root.parentElement && root.parentElement.closest(SEL);
      if (own) list.add(own);
    }
    list.forEach(processContainer);
  }

  new MutationObserver(recs => {
    if (state !== 'ready') return;
    for (const r of recs) for (const n of r.addedNodes) processRoot(n);
  }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- Hilfen für andere Skripte ---------- */
  function html(text) { // einfacher Text -> HTML mit animierten Emojis
    const s = String(text == null ? '' : text);
    if (state !== 'ready') return esc(s);
    let out = '', last = 0, m;
    EMO.lastIndex = 0;
    while ((m = EMO.exec(s))) {
      const k = keyOf(m[0]);
      if (!KEYS.has(k)) continue;
      out += esc(s.slice(last, m.index)) + '<img class="aemoji" src="' + src(k) + '" alt="' + esc(m[0]) + '" draggable="false" loading="lazy" decoding="async">';
      last = m.index + m[0].length;
    }
    return out + esc(s.slice(last));
  }

  /* ---------- Zuletzt benutzt ---------- */
  function getRecent() { try { const a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 24) : []; } catch { return []; } }
  function addRecent(g) { try { const a = [g, ...getRecent().filter(x => keyOf(x) !== keyOf(g))].slice(0, 24); localStorage.setItem(RECENT_KEY, JSON.stringify(a)); } catch { /* Speicher gesperrt */ } }

  /* ---------- Picker ---------- */
  let openPicker = null;
  function closePicker() {
    if (!openPicker) return;
    document.removeEventListener('click', openPicker.onDoc, true);
    document.removeEventListener('keydown', openPicker.onKey, true);
    openPicker.el.remove();
    openPicker = null;
  }

  function cell(glyph) {
    const k = keyOf(glyph);
    return '<button type="button" class="ap-e" data-g="' + esc(glyph) + '" aria-label="' + esc(glyph) + '">' +
      (KEYS.has(k) ? '<img src="' + src(k) + '" alt="' + esc(glyph) + '" loading="lazy" decoding="async" draggable="false">' : esc(glyph)) + '</button>';
  }
  const grid = list => '<div class="ap-grid">' + list.map(cell).join('') + '</div>';

  function favHtml() {
    const rec = getRecent(), seen = new Set(rec.map(keyOf));
    const rest = DEFAULTS.filter(g => !seen.has(keyOf(g)));
    return (rec.length ? '<div class="ap-label">Zuletzt benutzt</div>' + grid(rec) : '') +
      '<div class="ap-label">Beliebt</div>' + grid(rest);
  }

  function place(p, anchor) {
    const W = Math.min(344, innerWidth - 16), H = Math.min(380, innerHeight - 16);
    p.style.setProperty('--ap-w', W + 'px'); p.style.setProperty('--ap-h', H + 'px');
    const r = anchor.getBoundingClientRect();
    let top = r.bottom + 6;
    if (top + H > innerHeight - 8) top = Math.max(8, r.top - H - 6);
    if (top + H > innerHeight - 8) top = Math.max(8, innerHeight - H - 8);
    p.style.top = top + 'px';
    p.style.left = Math.min(Math.max(8, r.left), Math.max(8, innerWidth - W - 8)) + 'px';
  }

  function picker(anchor, cb) {
    closePicker();
    const p = document.createElement('div');
    p.className = 'ap';
    p.innerHTML = '<input class="ap-search" type="search" placeholder="Suchen (englisch) …" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Emoji suchen">' +
      '<div class="ap-tabs" role="tablist"></div><div class="ap-body"></div>';
    document.body.append(p);
    place(p, anchor);
    const tabs = p.querySelector('.ap-tabs'), body = p.querySelector('.ap-body'), search = p.querySelector('.ap-search');
    let tab = 'fav';

    function renderTabs() {
      const t = [{ id: 'fav', l: 'Häufig', i: '⭐' }].concat(DATA ? DATA.g.map(g => ({ id: g.id, l: g.l, i: g.i })) : []);
      tabs.innerHTML = t.map(x => '<button type="button" class="ap-tab' + (x.id === tab ? ' on' : '') + '" data-t="' + x.id + '" title="' + esc(x.l) + '" aria-label="' + esc(x.l) + '">' + x.i + '</button>').join('');
    }
    function renderBody() {
      body.scrollTop = 0;
      if (!DATA) { body.innerHTML = '<div class="ap-label">Emojis werden geladen …</div>'; return; }
      const q = search.value.trim().toLowerCase();
      if (q) {
        const words = q.split(/\s+/);
        const hits = [];
        for (const g of DATA.g) for (const e of g.e) {
          if (q.includes(e[0]) || words.every(w => e[2].includes(w))) { hits.push(e[0]); if (hits.length >= 150) break; }
        }
        body.innerHTML = hits.length ? '<div class="ap-label">Treffer</div>' + grid(hits) : '<div class="ap-label">Keine Treffer</div>';
        return;
      }
      if (tab === 'fav') { body.innerHTML = favHtml(); return; }
      const g = DATA.g.find(x => x.id === tab) || DATA.g[0];
      body.innerHTML = '<div class="ap-label">' + esc(g.l) + '</div>' + grid(g.e.map(e => e[0]));
    }

    p.addEventListener('click', ev => {
      const b = ev.target.closest('.ap-e');
      if (b) { const g = b.dataset.g; addRecent(g); closePicker(); cb(g); return; }
      const t = ev.target.closest('.ap-tab');
      if (t) { tab = t.dataset.t; search.value = ''; renderTabs(); renderBody(); }
    });
    search.addEventListener('input', renderBody);

    const onDoc = ev => { if (!p.contains(ev.target)) closePicker(); };
    const onKey = ev => { if (ev.key === 'Escape') closePicker(); };
    openPicker = { el: p, onDoc, onKey };
    // Erst nach dem öffnenden Klick scharf schalten
    setTimeout(() => { if (openPicker && openPicker.el === p) { document.addEventListener('click', onDoc, true); document.addEventListener('keydown', onKey, true); } }, 0);

    renderTabs(); renderBody();
    if (state === 'loading') waiters.push(() => { if (openPicker && openPicker.el === p) { renderTabs(); renderBody(); } });
    if (matchMedia('(pointer:fine)').matches) search.focus(); // am iPad keine Tastatur aufpoppen lassen
  }

  /* ---------- Start ---------- */
  fetch(BASE + 'map.json')
    .then(r => { if (!r.ok) throw new Error('map'); return r.json(); })
    .then(d => {
      DATA = d;
      for (const g of d.g) for (const e of g.e) KEYS.set(e[1], e[0]);
      state = 'ready';
      processRoot(document.body);
      waiters.splice(0).forEach(f => f());
    })
    .catch(() => { state = 'failed'; waiters.splice(0).forEach(f => f()); });

  function search(q, limit) { // Emoji nach englischem Stichwort (für :kürzel:) -> [{g, w}]
    q = String(q || '').toLowerCase().trim();
    if (state !== 'ready' || !q) return [];
    const hits = [];
    for (const g of DATA.g) for (const e of g.e) {
      const w = e[2].split(/\s+/).filter(Boolean);
      let sc = 9;
      if (w.includes(q)) sc = 0; else if (w.some(x => x.startsWith(q))) sc = 1; else if (e[2].includes(q)) sc = 2;
      if (sc < 9) hits.push({ sc, g: e[0], w: w[0] || '', n: w.length });
    }
    hits.sort((x, y) => x.sc - y.sc || x.n - y.n);
    return hits.slice(0, limit || 8);
  }

  window.Animoji = {
    picker,
    search,
    html,
    upgrade: processRoot,
    usable: () => state !== 'failed',
    get ready() { return state === 'ready'; },
    has: g => KEYS.has(keyOf(g))
  };
})();
