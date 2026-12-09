// Office-Oberfläche (v6.3): Panel, Dateiliste, Karten im Chat, Suche, Verknüpfungen.
// Läuft als klassisches Skript NACH app.js und nutzt dessen Globals (activeRoom, rooms, emit, toast, md, handleEvent, selectRoom, roomLabel).
(function () {
  'use strict';
const OC_ICO={
  sheet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 9v12"/>',
  doc:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/>',
  slide:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>',
  board:'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  note:'<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>',
  chat:'<path d="M4 5h16v11H9l-5 4z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>',
  down:'<path d="M12 5v14M6 13l6 6 6-6"/>',
  rect:'<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
  circle:'<circle cx="12" cy="12" r="8"/>',
  line:'<path d="M4 12h16"/>',
  image:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  table:'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 10h18M3 15h18M9 5v14M15 5v14"/>',
  chart:'<path d="M3 20h18M6 20v-7M12 20V5M18 20v-10"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  align:'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  play:'<path d="M7 4l13 8-13 8z"/>',
  back:'<path d="M15 5l-7 7 7 7"/>',
  full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
  };
  const ocIco=(n,s=18)=>'<svg class="oi" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(OC_ICO[n]||'')+'</svg>';
  
  const $q = s => document.querySelector(s), app = $q('#app'), panel = $q('#office-panel'); if (!panel) return;
  const frame = $q('#of-frame'), listEl = $q('#of-list'), railBtn = $q('#office-rail');
  const ICON = { sheet: ocIco('sheet', 22), doc: ocIco('doc', 22), slide: ocIco('slide', 22) }, LABEL = { sheet: 'Tabelle', doc: 'Dokument', slide: 'Präsentation' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const meta = new Map(); let list = [], cur = null, scope = 'room', trash = false, scopeRoom = null;
  const T = m => { try { toast(m); } catch { alert(m); } };
  async function j(url, body) {
    try { const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined }); const d = await r.json().catch(() => ({})); return { status: r.status, ...d }; } catch { return { status: 0, error: 'Keine Verbindung.' }; }
  }
  const roomName = id => { try { return roomLabel(id); } catch { return ''; } };
  const when = t => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  // ---------- kleine Dialoge ----------
  function ask(title, value) {
    return new Promise(res => { const d = document.createElement('div'); d.className = 'of-dlg'; d.innerHTML = `<form class="c"><b>${esc(title)}</b><input maxlength="80" value="${esc(value || '')}" autocomplete="off"><div class="r"><button type="button" class="of-btn" data-c>Abbrechen</button><button class="of-btn pri">OK</button></div></form>`; document.body.append(d); const inp = d.querySelector('input'); inp.focus(); inp.select();
      const fin = v => { d.remove(); res(v); }; d.querySelector('[data-c]').onclick = () => fin(null); d.onclick = e => { if (e.target === d) fin(null); }; d.querySelector('form').onsubmit = e => { e.preventDefault(); fin(inp.value.trim()); }; });
  }
  function popMenu(anchor, items) {
    document.querySelectorAll('.of-menu').forEach(x => x.remove()); const m = document.createElement('div'); m.className = 'of-menu';
    items.forEach(it => { if (it === '-') return m.append(document.createElement('hr')); const b = document.createElement('button'); b.innerHTML = (it[2] ? ocIco(it[2], 16) + ' ' : '') + esc(it[0]); b.onclick = () => { m.remove(); it[1](); }; m.append(b); });
    document.body.append(m); const r = anchor.getBoundingClientRect(); m.style.top = Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8) + 'px'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
    setTimeout(() => document.addEventListener('click', function f(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', f); } }), 0);
  }

  // ---------- Liste ----------
  async function refresh() {
    const rid = scope === 'room' ? scopeRoom : '';
    const r = await j('/api/office/list' + (trash ? '?trash=1' : (rid ? '?roomId=' + encodeURIComponent(rid) : '')) + (trash && rid ? '&roomId=' + encodeURIComponent(rid) : ''));
    list = r.list || []; for (const n of list) meta.set(n.id, n); paintList(); labelRefs();
  }
  async function refreshAllMeta() { const r = await j('/api/office/list'); for (const n of r.list || []) meta.set(n.id, n); labelRefs(); }
  function paintList() {
    listEl.innerHTML = '';
    if (!list.length) { listEl.innerHTML = `<div class="of-empty">${trash ? 'Der Papierkorb ist leer.' : 'Noch keine Dateien' + (scope === 'room' ? ' in diesem Raum' : '') + '. Lege oben mit „Neu“ eine Tabelle, ein Dokument oder eine Präsentation an.'}</div>`; return; }
    for (const n of list) {
      const b = document.createElement('button'); b.className = 'of-item' + (n.id === cur ? ' on' : ''); b.type = 'button';
      b.innerHTML = `<span class="ic">${ICON[n.kind]}</span><span class="tx"><b>${esc(n.title)}</b><small>${LABEL[n.kind]} · ${esc(n.updatedBy || n.owner)} · ${when(n.updated)}${scope === 'all' ? ' · ' + esc(roomName(n.roomId)) : ''}</small></span>`;
      if (trash) { const rs = document.createElement('span'); rs.className = 'rs'; rs.innerHTML = '<span data-r>Zurück</span><span data-p>Löschen</span>'; b.append(rs); rs.querySelector('[data-r]').onclick = async e => { e.stopPropagation(); const r = await j('/api/office/restore', { id: n.id }); if (r.error) T(r.error); refresh(); }; rs.querySelector('[data-p]').onclick = async e => { e.stopPropagation(); if (!confirm('Endgültig löschen?')) return; const r = await j('/api/office/purge', { id: n.id }); if (r.error) T(r.error); refresh(); }; }
      else b.onclick = () => openDoc(n.id);
      listEl.append(b);
    }
  }
  function openDoc(id) { cur = id; panel.classList.add('of-has-doc'); frame.src = '/office/editor.html?id=' + encodeURIComponent(id); paintList(); }
  function closeDoc() { cur = null; panel.classList.remove('of-has-doc'); frame.src = 'about:blank'; paintList(); }

  // ---------- Panel ----------
  function openPanel(id) {
    try { if (app.classList.contains('game-open')) $q('#game-close').click(); } catch {}
    scopeRoom = (typeof activeRoom !== 'undefined' && activeRoom) || scopeRoom; app.classList.add('office-open'); railBtn.classList.add('selected'); $q('#channel-sidebar')?.classList.remove('open');
    $q('#of-scope').value = scope; $q('#of-room-label').textContent = scope === 'room' && scopeRoom ? roomName(scopeRoom) : 'Alle Räume';
    refresh(); if (id) openDoc(id);
  }
  function closePanel() { if (!app.classList.contains('office-open')) return; closeDoc(); app.classList.remove('office-open'); railBtn.classList.remove('selected'); try { if (document.fullscreenElement) document.exitFullscreen(); } catch {} }
  window.closeOffice = () => closePanel();
  window.openOffice = id => { if (/^[a-f0-9-]{36}$/.test(id || '')) openPanel(id); else openPanel(); };
  railBtn.onclick = () => (app.classList.contains('office-open') ? closePanel() : openPanel());
  $q('#of-close').onclick = closePanel; $q('#of-close2').onclick = closePanel; $q('#of-back').onclick = closeDoc;
  $q('#of-full').onclick = () => { const s = $q('.of-stage'); try { (s.requestFullscreen || s.webkitRequestFullscreen).call(s); } catch { T('Vollbild wird hier nicht unterstützt.'); } };
  $q('#of-scope').onchange = e => { scope = e.target.value; $q('#of-room-label').textContent = scope === 'room' && scopeRoom ? roomName(scopeRoom) : 'Alle Räume'; refresh(); };
  $q('#of-trash').onclick = e => { trash = !trash; e.currentTarget.innerHTML = trash ? ocIco('back', 16) + ' Dateien' : ocIco('trash', 18); refresh(); };
  async function create(kind, title, extra) {
    if (!scopeRoom) return T('Bitte zuerst einen Raum öffnen.');
    const r = await j('/api/office/create', { roomId: scopeRoom, kind, title, ...(extra || {}) }); if (r.error) return T(r.error); await refresh(); openDoc(r.node.id);
  }
  async function newMenu(anchor) {
    const mk = (kind, def) => async () => { const t = await ask('Name der Datei', def); if (t) create(kind, t); };
    const from = (path, label, def) => async () => { if (!scopeRoom) return T('Bitte zuerst einen Raum öffnen.'); const r = await j('/api/office/' + path, { roomId: scopeRoom, title: def }); if (r.error) return T(r.error); await refresh(); openDoc(r.node.id); };
    popMenu(anchor, [['Tabelle', mk('sheet', 'Neue Tabelle'), 'sheet'], ['Dokument', mk('doc', 'Neues Dokument'), 'doc'], ['Präsentation', mk('slide', 'Neue Präsentation'), 'slide'], '-', ['Dokument aus den Raum-Notizen', from('from-note', 'Notizen', 'Notizen'), 'note'], ['Tabelle aus dem Aufgaben-Board', from('from-board', 'Board', 'Aufgaben'), 'board'], ['Tabelle aus den Terminen', from('from-events', 'Termine', 'Termine'), 'calendar']]);
  }
  $q('#of-new').onclick = e => newMenu(e.currentTarget);
  document.querySelectorAll('[data-newkind]').forEach(b => b.onclick = async () => { const k = b.dataset.newkind; const t = await ask('Name der Datei', { sheet: 'Neue Tabelle', doc: 'Neues Dokument', slide: 'Neue Präsentation' }[k]); if (t) create(k, t); });

  // ---------- Nachrichten vom Editor ----------
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.src !== 'oc-office') return; const d = e.data;
    if (d.type === 'share') { const text = `[[office:${d.id}]] ${d.title || ''}`.trim(); try { if (emit({ type: 'message', roomId: d.roomId, text })) T('Im Chat geteilt.'); } catch { T('Teilen fehlgeschlagen.'); } }
    else if (d.type === 'created') { refresh(); if (d.newId) cur = d.newId; }
    else if (d.type === 'title' || d.type === 'saved') { refresh(); }
    else if (d.type === 'closed') { closeDoc(); refresh(); }
  });

  // ---------- Live-Aktualisierung über die vorhandene WebSocket-Verbindung ----------
  if (typeof handleEvent === 'function') {
    const _he = handleEvent;
    handleEvent = function (d) { if (d && d.type === 'office') { if (app.classList.contains('office-open')) refresh(); else refreshAllMeta(); } return _he.apply(this, arguments); };
  }
  // Navigation im Chat schließt das Panel (nur bei echter Nutzeraktion, nicht bei Neuverbindung)
  if (typeof selectRoom === 'function') {
    const _sr = selectRoom;
    selectRoom = function (id) { if (app.classList.contains('office-open') && (navigator.userActivation ? navigator.userActivation.isActive : true)) closePanel(); return _sr.apply(this, arguments); };
  }

  // ---------- Karten im Chat: [[office:<id>]] ----------
  const REF = /\[\[office:([a-f0-9-]{36})(?:#([^\]\s]{1,40}))?\]\]/g;
  if (typeof md === 'function') {
    const _md = md;
    md = function (s) { const h = _md.apply(this, arguments); return typeof h === 'string' ? h.replace(REF, (a, id, anc) => { const m = meta.get(id); return `<a href="#" class="office-ref" data-office="${id}" data-anchor="${esc(anc || '')}"><span>${m ? ICON[m.kind] : ocIco('doc', 22)}</span><span class="ot">${esc(m ? m.title : 'Office-Datei')}</span>${anc ? `<small>${esc(anc)}</small>` : ''}</a>`; }) : h; };
  }
  let labelT = 0;
  function labelRefs() { cancelAnimationFrame(labelT); labelT = requestAnimationFrame(() => document.querySelectorAll('a.office-ref:not([data-done])').forEach(a => { const m = meta.get(a.dataset.office); if (!m) return; a.dataset.done = '1'; const sp = a.querySelectorAll('span'); sp[0].innerHTML = ICON[m.kind]; sp[1].textContent = m.title; })); }
  new MutationObserver(() => labelRefs()).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a.office-ref'); if (!a) return; e.preventDefault(); e.stopPropagation(); openPanel(a.dataset.office); }, true);

  // ---------- Suche: Office-Treffer unter der Chat-Suche ----------
  const sInput = $q('#search-input'), sBar = $q('#search-bar');
  if (sInput && sBar) {
    const box = document.createElement('div'); box.id = 'of-search-res'; box.className = 'of-res'; sBar.after(box); let st;
    sInput.addEventListener('input', () => { clearTimeout(st); st = setTimeout(async () => { const q = sInput.value.trim(); if (q.length < 2) { box.innerHTML = ''; return; } const r = await j('/api/office/search?q=' + encodeURIComponent(q)); const rs = r.results || []; box.innerHTML = rs.length ? '<h5>Office</h5>' : ''; rs.slice(0, 8).forEach(n => { const b = document.createElement('button'); b.className = 'of-item'; b.type = 'button'; b.innerHTML = `<span class="ic">${ICON[n.kind]}</span><span class="tx"><b>${esc(n.title)}</b><small>${esc(n.snippet || LABEL[n.kind])}</small></span>`; b.onclick = () => openPanel(n.id); box.append(b); }); }, 350); });
    const clr = $q('#search-close'); if (clr) clr.addEventListener('click', () => { box.innerHTML = ''; });
  }

  // Deep-Link #office=<id> (z. B. aus Apps) und Anbindung an die App-Schnittstelle
  const hashOffice = () => { const m = /(?:^|[#&])office=([a-f0-9-]{36})/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); let n = 0; const t = setInterval(() => { if (++n > 80) return clearInterval(t); if (!app.classList.contains('hidden')) { clearInterval(t); openPanel(m[1]); } }, 250); };
  addEventListener('hashchange', hashOffice); hashOffice();
  if (window.OCAPP) window.OCAPP.openOffice = id => window.openOffice(id);

  // Start: Metadaten sammeln, sobald die App sichtbar ist
  const boot = () => { if (!app.classList.contains('hidden')) refreshAllMeta(); else setTimeout(boot, 1500); }; setTimeout(boot, 1200);
})();
