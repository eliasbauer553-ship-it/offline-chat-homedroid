// Oberfläche aufräumen und iPad-Feinschliff (7.75):
//  - Kopfleiste: wenige Hauptknöpfe + Menü „Mehr“
//  - Eingabefeld: Plus-Menü (Datei, Foto, Video, Umfrage, Planen)
//  - Serverleiste: angeheftete Apps + „Apps“-Starter mit Suche
//  - Schnellsuche (Strg/Cmd+K) und Tastenkürzel-Übersicht (?)
//  - Einstellungen mit Reitern
//  - iPad: Bildschirmtastatur (visualViewport), System-Hell/Dunkel
(function (g) {
  'use strict';
  const d = document, $ = s => d.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = {
    dots: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', vid: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', key: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  };
  const ico = (n, s = 20) => `<svg class="ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
  const lsGet = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const meId = () => (typeof me !== 'undefined' && me && me.id) || 'x';

  // ---------- kleines Popover-Menü ----------
  let openMenuEl = null, openAnchor = null;
  function closeMenu() { if (openMenuEl) { openMenuEl.hidden = true; if (openAnchor) openAnchor.setAttribute('aria-expanded', 'false'); } openMenuEl = null; openAnchor = null; }
  function toggleMenu(menu, anchor, align) {
    if (openMenuEl === menu) { closeMenu(); return; }
    closeMenu(); menu.hidden = false; openMenuEl = menu; openAnchor = anchor; anchor.setAttribute('aria-expanded', 'true');
    const r = anchor.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    let x = align === 'left' ? r.left : r.right - mw; x = Math.max(8, Math.min(innerWidth - mw - 8, x));
    let y = align === 'up' ? r.top - mh - 8 : r.bottom + 8; if (y + mh > innerHeight - 8) y = Math.max(8, r.top - mh - 8); if (y < 8) y = 8;
    if (align === 'up') { x = Math.max(8, Math.min(innerWidth - mw - 8, r.left)); }
    menu.style.left = x + 'px'; menu.style.top = y + 'px'; menu.style.maxHeight = Math.max(160, innerHeight - 24) + 'px';
  }
  d.addEventListener('pointerdown', e => { if (openMenuEl && !openMenuEl.contains(e.target) && !(openAnchor && openAnchor.contains(e.target))) closeMenu(); }, true);
  d.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenuEl) { closeMenu(); e.stopPropagation(); } }, true);
  const mkMenu = cls => { const m = d.createElement('div'); m.className = 'sh-menu ' + cls; m.hidden = true; m.setAttribute('role', 'menu'); d.body.append(m); m.addEventListener('click', e => { if (e.target.closest('button,a')) setTimeout(closeMenu, 0); }); return m; };
  const row = (icon, label, fn) => { const b = d.createElement('button'); b.type = 'button'; b.className = 'sh-row'; b.setAttribute('role', 'menuitem'); b.innerHTML = ico(icon) + '<span>' + esc(label) + '</span>'; b.onclick = fn; return b; };

  // ---------- Kopfleiste ----------
  function initHeader() {
    const acts = $('.header-actions'); if (!acts || acts.__sh) return; acts.__sh = 1;
    const menu = mkMenu('sh-hdr-menu');
    menu.append(row('search', 'Schnellsuche', () => openQuick()));
    ['mentions-open', 'pins-open', 'files-open', 'notes-open', 'export-room', 'manage-room', 'room-pref', 'notify-toggle'].forEach(id => { const b = d.getElementById(id); if (b) { b.classList.add('sh-row', 'sh-moved'); menu.append(b); } });
    const more = d.createElement('button'); more.type = 'button'; more.id = 'more-actions'; more.className = 'icon-btn'; more.title = 'Mehr'; more.setAttribute('aria-label', 'Mehr'); more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false'); more.innerHTML = ico('dots', 20);
    more.onclick = () => toggleMenu(menu, more); acts.append(more);
    const dot = () => { const has = [...menu.querySelectorAll('.sh-moved')].some(b => !b.classList.contains('hidden') && b.querySelector('.badge,.mini-badge,.dot,[class*=badge]:not(:empty)')); more.classList.toggle('sh-dot', has); };
    new MutationObserver(dot).observe(menu, { subtree: true, childList: true, characterData: true, attributes: true }); dot();
  }

  // ---------- Eingabefeld: Plus-Menü ----------
  function initComposer() {
    const at = $('#attach'); if (!at || at.__sh) return; at.__sh = 1;
    const menu = mkMenu('sh-plus-menu');
    const file = row('file', 'Datei hochladen', () => $('#file-input').click());
    const cam = row('cam', 'Foto aufnehmen', async () => capture('image'));
    const vid = row('vid', 'Video aufnehmen', async () => capture('video'));
    menu.append(file, cam, vid);
    for (const id of ['poll-open', 'schedule-btn']) { const b = d.getElementById(id); if (b) { b.classList.add('sh-row', 'sh-moved'); menu.append(b); } }
    at.onclick = () => toggleMenu(menu, at, 'up'); at.title = 'Hinzufügen'; at.setAttribute('aria-haspopup', 'menu'); at.setAttribute('aria-label', 'Hinzufügen'); at.setAttribute('aria-expanded', 'false');
  }
  async function capture(kind) {
    if (!g.OCCAPS) return; let f = await g.OCCAPS.capture(kind); if (!f) return;
    try { if (g.OCView) f = await g.OCView.prepareUpload(f); await g.uploadFile(f); } catch (e) { toast(e.message || 'Senden fehlgeschlagen.'); }
  }

  // ---------- Apps-Starter ----------
  let appList = [];
  const OFFICE = { id: 'office', name: 'Office', desc: 'Tabellen, Dokumente und Präsentationen', kind: 'office', color: '#3a7bd5', builtin: true };
  const pinned = () => { const p = lsGet('oc.pinned.' + meId(), null); return Array.isArray(p) ? p : ['office', 'komuboard', 'taos']; };
  const setPinned = p => lsSet('oc.pinned.' + meId(), p.slice(0, 5));
  function iconHtml(a) {
    if (a.builtin) return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/></svg>';
    return /\.(svg|png|webp)$/i.test(a.icon || '') ? `<img src="${esc(a.icon)}" alt="" draggable="false">` : esc(a.icon || (a.short || a.name.slice(0, 2)).toUpperCase());
  }
  function applyRail() {
    const rail = $('#rail-games'), p = pinned(); if (!rail) return;
    const btns = [...rail.querySelectorAll('.game-btn')]; let hiddenBadge = 0;
    appList.forEach((a, i) => { const b = btns[i]; if (!b) return; const show = p.includes(a.id) || b.classList.contains('selected'); b.style.display = show ? '' : 'none'; if (!show) { const bd = b.querySelector('.game-badge'); if (bd) hiddenBadge += parseInt(bd.textContent) || 0; } });
    const of = $('#office-rail'); if (of) of.style.display = (p.includes('office') || of.classList.contains('selected')) ? '' : 'none';
    let l = $('#apps-launcher');
    if (!l) { l = d.createElement('button'); l.type = 'button'; l.id = 'apps-launcher'; l.className = 'rail-btn'; l.title = 'Alle Apps und Spiele'; l.setAttribute('aria-label', 'Alle Apps und Spiele'); l.innerHTML = ico('grid', 22); l.onclick = openLauncher; const dv = $('#games-divider'); (dv && dv.parentNode ? dv.parentNode : rail.parentNode).insertBefore(l, dv || rail); }
    let bd = l.querySelector('.game-badge'); if (hiddenBadge) { if (!bd) { bd = d.createElement('span'); bd.className = 'game-badge'; l.append(bd); } bd.textContent = hiddenBadge; bd.title = hiddenBadge + ' spielen gerade'; } else if (bd) bd.remove();
  }
  function openApp(a) { if (a.builtin) { const b = $('#office-rail'); b && b.click(); } else if (typeof g.OCOpenApp === 'function') g.OCOpenApp(a.id); }
  function openLauncher() {
    const all = [OFFICE, ...appList], p = pinned();
    const card = a => `<div class="sh-app" data-id="${esc(a.id)}" tabindex="0" role="button" aria-label="${esc(a.name)} öffnen"><span class="sh-ai" style="background:${esc(a.color || '#5865f2')}">${iconHtml(a)}</span><span class="sh-at"><b>${esc(a.name)}</b><small>${esc(a.desc || '')}</small></span><button type="button" class="sh-pin ${p.includes(a.id) ? 'on' : ''}" data-pin="${esc(a.id)}" title="${p.includes(a.id) ? 'Von der Leiste lösen' : 'An die Leiste anheften'}" aria-label="${p.includes(a.id) ? 'Von der Leiste lösen' : 'An die Leiste anheften'}">${ico('star', 18)}</button></div>`;
    const render = q => { const t = (q || '').toLowerCase(), f = a => !t || (a.name + ' ' + (a.desc || '')).toLowerCase().includes(t); const apps = all.filter(a => a.kind !== 'game' && f(a)), gm = all.filter(a => a.kind === 'game' && f(a)).sort((x, y) => x.name.localeCompare(y.name, 'de')); return (apps.length ? '<h4 class="sh-h">Apps</h4><div class="sh-apps">' + apps.map(card).join('') + '</div>' : '') + (gm.length ? '<h4 class="sh-h">Spiele</h4><div class="sh-apps">' + gm.map(card).join('') + '</div>' : '') + (!apps.length && !gm.length ? '<p class="muted">Nichts gefunden.</p>' : ''); };
    openModal('Apps und Spiele', `<input id="sh-app-q" class="sh-q" placeholder="Apps suchen …" autocomplete="off" aria-label="Apps suchen"><p class="tiny muted">Mit dem Stern heftest du bis zu 5 Apps an die Serverleiste.</p><div id="sh-app-list">${render('')}</div>`);
    const list = $('#sh-app-list'); $('#sh-app-q').oninput = e => { list.innerHTML = render(e.target.value); };
    const act = e => {
      const pin = e.target.closest('[data-pin]');
      if (pin) { e.stopPropagation(); const id = pin.dataset.pin; let cur = pinned(); if (cur.includes(id)) cur = cur.filter(x => x !== id); else { if (cur.length >= 5) { toast('Es können höchstens 5 Apps angeheftet werden.'); return; } cur.push(id); } setPinned(cur); applyRail(); list.innerHTML = render($('#sh-app-q').value); return; }
      const c = e.target.closest('.sh-app'); if (!c) return; const a = all.find(x => x.id === c.dataset.id); if (a) { closeModal(); setTimeout(() => openApp(a), 50); }
    };
    list.onclick = act; list.onkeydown = e => { if (e.key === 'Enter' && e.target.classList.contains('sh-app')) act(e); };
  }
  function initApps() {
    const done = ls => { appList = ls; applyRail(); const rail = $('#rail-games'); if (rail && !rail.__sh) { rail.__sh = 1; new MutationObserver(() => applyRail()).observe(rail, { childList: true }); } };
    if (g.OCAPPS && g.OCAPPS.then) g.OCAPPS.then(done); else setTimeout(initApps, 400);
    const of = $('#office-rail'); if (of && !of.__sh) { of.__sh = 1; new MutationObserver(() => applyRail()).observe(of, { attributes: true, attributeFilter: ['class'] }); }
  }

  // ---------- Schnellsuche ----------
  function quickItems() {
    const items = [], rs = typeof rooms !== 'undefined' ? rooms : [], us = typeof users !== 'undefined' ? users : [];
    const label = id => { try { return typeof roomLabel === 'function' ? roomLabel(id) : id; } catch { return id; } };
    for (const r of rs) items.push({ k: r.dm ? 'Direktnachricht' : 'Kanal', icon: r.dm ? 'user' : 'hash', t: label(r.id), run: () => selectRoom(r.id) });
    const dmed = new Set(rs.filter(r => r.dm).map(r => label(r.id)));
    for (const u of us) { if (typeof me !== 'undefined' && me && u.id === me.id) continue; if (dmed.has(u.displayName)) continue; items.push({ k: 'Person', icon: 'user', t: u.displayName, sub: '@' + u.username, run: async () => { try { const r = await fetch('/api/dm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: u.id }) }); const dd = await r.json(); if (!r.ok) throw new Error(dd.error); if (!rooms.some(x => x.id === dd.room.id)) rooms.push(dd.room); selectRoom(dd.room.id); } catch (e) { toast(e.message || 'Konnte Direktnachricht nicht öffnen.'); } } }); }
    for (const a of [OFFICE, ...appList]) items.push({ k: a.kind === 'game' ? 'Spiel' : 'App', icon: 'grid', t: a.name, sub: a.desc, run: () => openApp(a) });
    const click = id => () => { const b = d.getElementById(id); b && b.click(); };
    items.push({ k: 'Aktion', icon: 'search', t: 'In diesem Kanal suchen', run: click('search-open') }, { k: 'Aktion', icon: 'gear', t: 'Einstellungen', run: click('prefs-btn') }, { k: 'Aktion', icon: 'globe', t: 'Verbindung und Funktionen (HTTP/HTTPS)', run: () => g.OCCAPS && g.OCCAPS.statusDialog() }, { k: 'Aktion', icon: 'key', t: 'Tastenkürzel anzeigen', run: () => shortcutsDialog() }, { k: 'Aktion', icon: 'grid', t: 'Alle Apps und Spiele', run: () => openLauncher() });
    return items;
  }
  function openQuick() {
    closeMenu(); if (d.getElementById('sh-quick')) return;
    const items = quickItems(), box = d.createElement('div'); box.id = 'sh-quick'; box.className = 'sh-quick';
    box.innerHTML = '<div class="sh-qcard" role="dialog" aria-modal="true" aria-label="Schnellsuche"><input class="sh-q" placeholder="Springe zu Kanal, Person, App … (↑ ↓ Enter)" autocomplete="off" aria-label="Schnellsuche"><div class="sh-qlist" role="listbox"></div></div>';
    d.body.append(box); const inp = box.querySelector('input'), list = box.querySelector('.sh-qlist'); let sel = 0, shown = [];
    const score = (it, t) => { const s = (it.t + ' ' + (it.sub || '')).toLowerCase(); if (!t) return it.k === 'Kanal' ? 2 : it.k === 'Direktnachricht' ? 1 : 0; const toks = t.split(/\s+/); if (!toks.every(x => s.includes(x))) return -1; return (it.t.toLowerCase().startsWith(t) ? 5 : it.t.toLowerCase().includes(t) ? 3 : 1) + (it.k === 'Kanal' ? 1 : 0); };
    const paint = () => { const t = inp.value.trim().toLowerCase(); shown = items.map(it => [it, score(it, t)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); if (sel >= shown.length) sel = Math.max(0, shown.length - 1); list.innerHTML = shown.map((it, i) => `<button type="button" class="sh-qi ${i === sel ? 'on' : ''}" role="option" data-i="${i}">${ico(it.icon, 18)}<span class="sh-qt">${esc(it.t)}${it.sub ? '<small>' + esc(it.sub) + '</small>' : ''}</span><em>${esc(it.k)}</em></button>`).join('') || '<p class="muted" style="padding:12px">Nichts gefunden.</p>'; const on = list.querySelector('.on'); on && on.scrollIntoView({ block: 'nearest' }); };
    const close = () => { box.remove(); d.removeEventListener('keydown', key, true); }, go = i => { const it = shown[i]; if (it) { close(); setTimeout(() => it.run(), 30); } };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); } else if (e.key === 'Enter') { e.preventDefault(); go(sel); } };
    d.addEventListener('keydown', key, true); inp.oninput = () => { sel = 0; paint(); }; list.onclick = e => { const b = e.target.closest('.sh-qi'); if (b) go(+b.dataset.i); }; box.addEventListener('pointerdown', e => { if (e.target === box) close(); });
    paint(); inp.focus();
  }
  function shortcutsDialog() {
    const rows = [['Strg/Cmd + K', 'Schnellsuche: Kanal, Person, App, Aktion'], ['?', 'Diese Übersicht'], ['Enter', 'Nachricht senden'], ['Umschalt + Enter', 'Neue Zeile'], ['Esc', 'Fenster, Menü oder Betrachter schließen'], ['↑ ↓ Enter', 'In der Schnellsuche wählen'], ['← →', 'Im Foto-Betrachter blättern'], ['+ − 0', 'Zoom in Foto-Betrachter, PDF-Betrachter und Komuboard'], ['Strg/Cmd + F', 'Im PDF suchen'], ['V P M E N T R L S', 'Werkzeuge im Komuboard (siehe dort „Hilfe“)']];
    openModal('Tastenkürzel', '<div class="sh-keys">' + rows.map(r => `<div><kbd>${esc(r[0])}</kbd><span>${esc(r[1])}</span></div>`).join('') + '</div><p class="tiny muted">Am iPad mit Hardware-Tastatur funktionieren dieselben Kürzel (Cmd statt Strg).</p>');
  }
  d.addEventListener('keydown', e => {
    const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')) { if (typeof me === 'undefined' || !me || d.querySelector('#app.hidden')) return; if (d.querySelector('.vw,.modal:not(.hidden)') && !d.getElementById('sh-quick')) return; e.preventDefault(); openQuick(); return; }
    if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !d.querySelector('.vw')) { e.preventDefault(); shortcutsDialog(); }
  });

  // ---------- Einstellungen mit Reitern ----------
  function tabify(body) {
    if (!body || body.__tabs) return; body.__tabs = 1;
    const bar = d.createElement('div'); bar.className = 'sh-tabs'; bar.setAttribute('role', 'tablist'); const secs = [];
    const NAMES = { 'Akzentfarbe': 'Darstellung', 'Weitere Geräte verbinden': 'Geräte', 'Konto und Sicherheit': 'Konto' };
    const newSec = title => { title = NAMES[title] || title; const s = d.createElement('div'); s.className = 'sh-sec'; s.hidden = true; s.dataset.title = title; secs.push(s); const b = d.createElement('button'); b.type = 'button'; b.className = 'sh-tab'; b.setAttribute('role', 'tab'); b.textContent = title; b.onclick = () => activate(s); s.__tab = b; bar.append(b); return s; };
    const activate = s => { secs.forEach(x => { x.hidden = x !== s; x.__tab.classList.toggle('on', x === s); x.__tab.setAttribute('aria-selected', x === s); }); g.__shTab = s.dataset.title; bar.parentNode && s.__tab.scrollIntoView && s.__tab.scrollIntoView({ block: 'nearest', inline: 'center' }); };
    let cur = null; const kids = [...body.childNodes];
    const place = n => {
      if (n === bar || (n.classList && n.classList.contains('sh-sec'))) return;
      if (n.nodeType === 1 && n.matches('h3.mini-h,h3')) { const t = n.textContent.trim() || 'Weiteres'; n.remove(); cur = newSec(t); body.append(cur); return; }
      if (n.nodeType === 3 && !n.textContent.trim()) return;
      if (!cur) { cur = newSec('Allgemein'); body.append(cur); } cur.append(n);
    };
    body.prepend(bar); kids.forEach(place);
    if (secs.length < 2) { bar.hidden = true; secs.forEach(s => s.hidden = false); } else activate(secs.find(s => s.dataset.title === g.__shTab) || secs[0]);
    const obs = new MutationObserver(ms => {
      if (!body.contains(bar)) { obs.disconnect(); return; }                       // anderes Fenster hat den Inhalt ersetzt
      for (const m of ms) for (const n of m.addedNodes) if (n.parentNode === body) place(n);
      if (secs.length >= 2) { bar.hidden = false; if (!secs.some(s => !s.hidden)) activate(secs[0]); }
    });
    obs.observe(body, { childList: true }); setTimeout(() => obs.disconnect(), 15000);
  }
  function initPrefs() {
    const p = $('#prefs-btn'); if (!p || p.__sh) return; p.__sh = 1; const prev = p.onclick;
    p.onclick = function () { prev && prev.apply(this, arguments); const body = d.getElementById('modal-body'); if (body) { body.__tabs = 0; setTimeout(() => tabify(body), 0); } };
  }

  // ---------- iPad: Bildschirmtastatur und Hell/Dunkel ----------
  function initViewport() {
    const vv = g.visualViewport; if (!vv) return;
    const upd = () => { const kb = g.innerHeight - vv.height - vv.offsetTop > 120; d.documentElement.style.setProperty('--vvh', vv.height + 'px'); d.documentElement.classList.toggle('sh-kb', kb); if (kb) { g.scrollTo(0, 0); const l = d.getElementById('message-list'); if (l && d.activeElement && d.activeElement.id === 'message-input') requestAnimationFrame(() => { l.scrollTop = l.scrollHeight; }); } };
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd();
  }
  function initTheme() {
    const mq = g.matchMedia && g.matchMedia('(prefers-color-scheme: light)'); if (!mq) return;
    const explicit = () => { try { return localStorage.getItem('offline-theme'); } catch { return null; } };
    const apply = () => { if (explicit()) return; d.body.classList.toggle('light', mq.matches); const t = d.getElementById('theme-toggle'); if (t && typeof I === 'function') t.innerHTML = I(mq.matches ? 'sun' : 'moon'); };
    apply(); (mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply));
  }

  // ---------- Altes Whiteboard: Übernahme ins Komuboard (7.8) ----------
  function initWb() {
    const add = () => {
      const ov = d.getElementById('wb-ov'); if (!ov || ov.querySelector('#wb-komu')) return; const anchor = ov.querySelector('#wb-png'); if (!anchor) return;
      const b = d.createElement('button'); b.className = 'wb-b'; b.id = 'wb-komu'; b.type = 'button'; b.title = 'Ins Komuboard übernehmen (neu: Sticker, Formen, Bilder, Zusammenarbeit)'; b.setAttribute('aria-label', b.title); b.innerHTML = typeof I === 'function' ? I('grid', 19) : 'KB';
      b.onclick = async () => {
        try {
          const r = await fetch('/api/komu/import-wb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomId: typeof activeRoom !== 'undefined' ? activeRoom : '' }) }), dd = await r.json(); if (!r.ok) throw new Error(dd.error || 'Fehler');
          toast(dd.existed ? 'Dieses Whiteboard wurde schon übernommen. Das Komuboard wird geöffnet.' : dd.count + ' Objekte ins Komuboard übernommen. Das alte Whiteboard bleibt unverändert.');
          const c = ov.querySelector('#wb-close'); c && c.click(); setTimeout(() => g.OCOpenApp && g.OCOpenApp('komuboard', 'board=' + dd.board.id), 150);
        } catch (e) { toast(e.message || 'Übernahme fehlgeschlagen.'); }
      };
      anchor.parentNode.insertBefore(b, anchor);
    };
    new MutationObserver(add).observe(d.body, { childList: true });
  }

  function init() { initHeader(); initComposer(); initApps(); initPrefs(); initViewport(); initTheme(); initWb(); }
  g.OCShell = { openQuick, openLauncher, shortcutsDialog, closeMenu };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(window);
