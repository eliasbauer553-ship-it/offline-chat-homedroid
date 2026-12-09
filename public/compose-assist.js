/* Schreib-Hilfen für Offline Chat
 * 1. Vorschlagsliste beim Tippen: @Person, #Kanal, :emoji
 * 2. #kanal in Nachrichten ist anklickbar
 * 3. Pfeil hoch im leeren Eingabefeld bearbeitet die letzte eigene Nachricht
 * 4. Strg/Cmd + K: Schnellwechsler für Kanäle, Direktnachrichten und Personen
 * Nutzt die Daten von app.js (users, rooms, activeRoom, activeServer, me, onlineIds).
 */
(function () {
  'use strict';
  const $q = s => document.querySelector(s);
  const input = $q('#message-input'), composer = $q('#composer');
  if (!input || !composer) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toLowerCase();
  const slug = s => norm(s).trim().replace(/\s+/g, '-');
  const isOnline = u => { try { return onlineIds.includes(u.id); } catch { return false; } };
  const dm = r => !!(r && r.dm);

  /* ---------- Text an der Cursorposition einfügen (auch für den Emoji-Picker) ---------- */
  window.insertAtCaret = function (el, text) {
    const a = el.selectionStart == null ? el.value.length : el.selectionStart, b = el.selectionEnd == null ? a : el.selectionEnd;
    el.value = el.value.slice(0, a) + text + el.value.slice(b);
    el.selectionStart = el.selectionEnd = a + text.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };

  /* ---------- Vorschlagsliste ---------- */
  const ac = document.createElement('div');
  ac.className = 'ac hidden'; ac.setAttribute('role', 'listbox');
  document.body.append(ac);
  let items = [], sel = 0, tok = null;

  function candidates(kind, q) {
    q = norm(q);
    if (kind === '@') {
      const list = [];
      for (const u of users) {
        if (me && u.id === me.id) continue;
        const un = norm(u.username), dn = norm(u.displayName);
        let sc = 9;
        if (!q) sc = 5;
        else if (un.startsWith(q) || dn.startsWith(q)) sc = 0;
        else if (dn.split(/[\s._-]+/).some(w => w.startsWith(q))) sc = 1;
        else if (un.includes(q) || dn.includes(q)) sc = 2;
        if (sc < 9) list.push({ sc: sc + (isOnline(u) ? 0 : 0.5), u });
      }
      list.sort((a, b) => a.sc - b.sc || norm(a.u.displayName).localeCompare(norm(b.u.displayName)));
      const out = list.slice(0, 8).map(x => ({ kind, insert: '@' + x.u.username + ' ', u: x.u }));
      const cur = rooms.find(r => r.id === activeRoom);
      if (!dm(cur) && ('everyone'.startsWith(q) || 'alle'.startsWith(q)) && out.length < 8) out.push({ kind, insert: '@everyone ', all: true });
      return out;
    }
    if (kind === '#') {
      const list = [];
      for (const r of rooms) {
        if (dm(r) || r.serverId !== activeServer) continue;
        const nm = norm(r.name), sl = slug(r.name);
        let sc = 9;
        if (!q) sc = 5;
        else if (nm.startsWith(q) || sl.startsWith(q)) sc = 0;
        else if (nm.split(/[\s._-]+/).some(w => w.startsWith(q))) sc = 1;
        else if (nm.includes(q)) sc = 2;
        if (sc < 9) list.push({ sc, r });
      }
      list.sort((a, b) => a.sc - b.sc || (a.r.position || 0) - (b.r.position || 0));
      return list.slice(0, 8).map(x => ({ kind, insert: '#' + slug(x.r.name) + ' ', r: x.r }));
    }
    if (kind === ':' && window.Animoji && Animoji.ready) {
      return Animoji.search(q, 8).map(x => ({ kind, insert: x.g, g: x.g, w: x.w }));
    }
    return [];
  }

  function rowHtml(it, i) {
    let inner;
    if (it.u) inner = '<span class="avatar" style="background:' + esc(it.u.color || '#6478d0') + '">' + esc((it.u.displayName || '?')[0].toUpperCase()) + '</span>' +
      '<span class="ac-main"><b>' + esc(it.u.displayName) + '</b> <small>@' + esc(it.u.username) + '</small></span>' +
      '<i class="ac-dot' + (isOnline(it.u) ? ' on' : '') + '"></i>';
    else if (it.all) inner = '<span class="avatar ac-all">@</span><span class="ac-main"><b>everyone</b> <small>alle im Kanal benachrichtigen</small></span>';
    else if (it.r) inner = '<span class="ac-hash">' + (it.r.private ? '🔒' : '#') + '</span><span class="ac-main"><b>' + esc(it.r.name) + '</b>' +
      (it.r.description ? ' <small>' + esc(it.r.description) + '</small>' : '') + '</span>';
    else inner = '<span class="ac-emoji">' + (window.Animoji ? Animoji.html(it.g) : esc(it.g)) + '</span><span class="ac-main"><small>:' + esc(it.w) + ':</small></span>';
    return '<button type="button" class="ac-item' + (i === sel ? ' on' : '') + '" role="option" aria-selected="' + (i === sel) + '" data-i="' + i + '">' + inner + '</button>';
  }

  function place() {
    const r = composer.getBoundingClientRect();
    ac.style.left = Math.max(8, r.left) + 'px';
    ac.style.width = Math.min(r.width, innerWidth - 16) + 'px';
    ac.style.bottom = Math.max(8, innerHeight - r.top + 6) + 'px';
  }

  function close() { ac.classList.add('hidden'); items = []; tok = null; }

  function render() {
    if (!items.length) { close(); return; }
    const label = { '@': 'Personen', '#': 'Kanäle', ':': 'Emojis' }[items[0].kind];
    ac.innerHTML = '<div class="ac-label">' + label + '</div>' + items.map(rowHtml).join('');
    ac.classList.remove('hidden');
    place();
    const on = ac.querySelector('.ac-item.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }

  function detect() {
    const pos = input.selectionStart;
    if (pos == null || input.selectionEnd !== pos) { close(); return; }
    const before = input.value.slice(0, pos);
    const m = /(^|[\s(])([@#:])([^\s@#:]{0,32})$/u.exec(before);
    if (!m) { close(); return; }
    const kind = m[2], q = m[3];
    if (kind === ':' && q.length < 2) { close(); return; }
    if (kind === ':' && !/^[a-z0-9_+-]+$/i.test(q)) { close(); return; }
    const start = pos - q.length - 1;
    const list = candidates(kind, q);
    if (!list.length) { close(); return; }
    const same = tok && tok.kind === kind && tok.start === start;
    tok = { kind, start, end: pos };
    items = list;
    sel = same ? Math.min(sel, items.length - 1) : 0;
    render();
  }

  function choose(i) {
    const it = items[i];
    if (!it || !tok) return;
    const v = input.value, t = tok;
    input.value = v.slice(0, t.start) + it.insert + v.slice(t.end);
    input.selectionStart = input.selectionEnd = t.start + it.insert.length;
    close();
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  ac.addEventListener('mousedown', e => e.preventDefault()); // Fokus im Textfeld behalten
  ac.addEventListener('click', e => { const b = e.target.closest('.ac-item'); if (b) choose(+b.dataset.i); });
  ac.addEventListener('mousemove', e => { const b = e.target.closest('.ac-item'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; ac.querySelectorAll('.ac-item').forEach((x, k) => x.classList.toggle('on', k === sel)); } });

  input.addEventListener('input', detect);
  input.addEventListener('click', detect);
  input.addEventListener('keyup', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) detect(); });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 150));
  window.addEventListener('resize', () => { if (!ac.classList.contains('hidden')) place(); });

  // Tasten: im Formular (Erfassungsphase), damit sie vor dem Senden mit Enter greifen
  composer.addEventListener('keydown', e => {
    if (e.target !== input || e.isComposing) return;
    if (!ac.classList.contains('hidden') && items.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
        render(); return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); choose(sel); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    }
    // Pfeil hoch im leeren Feld: letzte eigene Nachricht bearbeiten
    if (e.key === 'ArrowUp' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && input.value === '') {
      const mine = [...document.querySelectorAll('#message-list .message')].filter(x => x.querySelector('[data-edit]'));
      const last = mine[mine.length - 1];
      if (last) { e.preventDefault(); last.querySelector('[data-edit]').click(); const ta = last.querySelector('.edit-box'); if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; } }
    }
  }, true);

  /* ---------- #kanal in Nachrichten anklickbar ---------- */
  const roomBySlug = () => { const m = new Map(); for (const r of rooms) if (!dm(r) && r.serverId === activeServer) m.set(slug(r.name), r); return m; };
  function linkChannels(root) {
    const els = root.nodeType === 1 ? (root.matches('.message-text') ? [root] : [...root.querySelectorAll('.message-text')]) : [];
    if (!els.length) return;
    const map = roomBySlug();
    if (!map.size) return;
    for (const el of els) {
      const todo = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('pre,code,a,textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      while (w.nextNode()) if (w.currentNode.nodeValue.includes('#')) todo.push(w.currentNode);
      for (const n of todo) {
        const s = n.nodeValue; let last = 0, frag = null, m; const re = /(^|[\s(])#([\p{L}\p{N}_-]+)/gu;
        while ((m = re.exec(s))) {
          const r = map.get(norm(m[2])); if (!r) continue;
          frag = frag || document.createDocumentFragment();
          const st = m.index + m[1].length;
          frag.append(s.slice(last, st));
          const a = document.createElement('a'); a.className = 'chan-link'; a.href = '#'; a.dataset.room = r.id; a.textContent = '#' + m[2]; frag.append(a);
          last = st + 1 + m[2].length;
        }
        if (frag) { frag.append(s.slice(last)); n.replaceWith(frag); }
      }
    }
  }
  new MutationObserver(recs => { for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) linkChannels(n); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a.chan-link');
    if (!a) return;
    e.preventDefault();
    if (rooms.some(r => r.id === a.dataset.room)) selectRoom(a.dataset.room);
  });

  /* ---------- Schnellwechsler (Strg/Cmd + K) ---------- */
  let qs = null;
  function closeSwitcher() { if (qs) { qs.el.remove(); qs = null; } }
  function switchTargets(q) {
    q = norm(q).trim();
    const out = [];
    for (const r of rooms) {
      const name = dm(r) ? dmName(r) : r.name;
      const sv = (typeof servers !== 'undefined' && servers.find(x => x.id === r.serverId)) || null;
      if (!dm(r) && r.serverId !== activeServer && !sv) continue;
      const n = norm(name);
      if (q && !n.includes(q)) continue;
      out.push({ sc: n.startsWith(q) ? 0 : 1, kind: 'room', r, label: (dm(r) ? '@ ' : r.private ? '🔒 ' : '# ') + name, sub: dm(r) ? 'Direktnachricht' : (sv ? sv.name : '') });
    }
    if (q) for (const u of users) {
      if (me && u.id === me.id) continue;
      if (!(norm(u.displayName).includes(q) || norm(u.username).includes(q))) continue;
      if (rooms.some(r => dm(r) && r.dm.includes(u.id))) continue; // hat schon eine Direktnachricht
      out.push({ sc: 2, kind: 'user', u, label: '@ ' + u.displayName, sub: 'Direktnachricht beginnen' });
    }
    return out.sort((a, b) => a.sc - b.sc).slice(0, 10);
  }
  function openSwitcher() {
    if (qs) { closeSwitcher(); return; }
    const el = document.createElement('div');
    el.className = 'qs';
    el.innerHTML = '<div class="qs-card"><input class="qs-input" placeholder="Kanal oder Person suchen …" autocomplete="off" spellcheck="false"><div class="qs-list"></div></div>';
    document.body.append(el);
    const inp = el.querySelector('.qs-input'), list = el.querySelector('.qs-list');
    qs = { el, res: [], sel: 0 };
    const draw = () => {
      qs.res = switchTargets(inp.value); qs.sel = Math.min(qs.sel, Math.max(0, qs.res.length - 1));
      list.innerHTML = qs.res.length ? qs.res.map((x, i) => '<button type="button" class="qs-item' + (i === qs.sel ? ' on' : '') + '" data-i="' + i + '"><b>' + esc(x.label) + '</b><small>' + esc(x.sub) + '</small></button>').join('') : '<div class="qs-empty">Nichts gefunden</div>';
    };
    const go = async i => {
      const x = qs.res[i]; if (!x) return;
      closeSwitcher();
      if (x.kind === 'room') {
        if (x.r.serverId && x.r.serverId !== activeServer && !dm(x.r)) { activeServer = x.r.serverId; }
        selectRoom(x.r.id);
      } else {
        try {
          const d = await api('/api/dm', { method: 'POST', body: JSON.stringify({ userId: x.u.id }) });
          if (d && d.room) { if (!rooms.some(r => r.id === d.room.id)) rooms.push(d.room); selectRoom(d.room.id); }
        } catch (err) { toast('Direktnachricht konnte nicht geöffnet werden.'); }
      }
    };
    inp.addEventListener('input', () => { qs.sel = 0; draw(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeSwitcher(); input.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (qs.res.length) { qs.sel = (qs.sel + (e.key === 'ArrowDown' ? 1 : qs.res.length - 1)) % qs.res.length; draw(); } }
      else if (e.key === 'Enter') { e.preventDefault(); go(qs.sel); }
    });
    list.addEventListener('click', e => { const b = e.target.closest('.qs-item'); if (b) go(+b.dataset.i); });
    el.addEventListener('mousedown', e => { if (e.target === el) closeSwitcher(); });
    draw(); inp.focus();
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      if (!me || document.querySelector('#app.hidden')) return;
      if (window.OCShell) return;                       // ab 7.75 übernimmt die erweiterte Schnellsuche (shell.js: Kanäle, Personen, Apps, Aktionen)
      e.preventDefault(); openSwitcher();
    }
  });
})();
