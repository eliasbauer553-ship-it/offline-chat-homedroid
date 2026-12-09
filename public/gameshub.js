'use strict';
// Spiele-Hub 6.3: (1) Autosave aller Spiele auf dem Server (pro Konto), (2) Mitspieler-Anzeige + Einladung für alle Spiele,
// (3) window.OCMP – Schnittstelle, über die Spiele (iframes) Live-Daten an Mitspieler senden/empfangen.
(function () {
  const wsSend = o => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch {} };
  const frame = document.getElementById('game-frame');
  const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let games = [];
  const gameIdFromSrc = () => { const s = frame && frame.getAttribute('src'); const m = s && /\/(?:games|apps)\/([a-z0-9_-]+)\//i.exec(s); return m ? m[1] : null; };

  // ===================== Autosave =====================
  const hashes = {};
  const hash = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return str.length + ':' + h; };
  function keysFor(g) {
    const out = {}; const pre = g.storage || []; if (!pre.length) return out;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (pre.some(p => k.startsWith(p)) && !/rescue/i.test(k)) out[k] = localStorage.getItem(k);
      }
    } catch {}
    return out;
  }
  async function push(g, keepalive) {
    if (!me) return;
    const keys = keysFor(g); if (!Object.keys(keys).length) return;
    const h = hash(JSON.stringify(keys)); if (hashes[g.id] === h) return;
    try {
      const r = await fetch('/api/gamedata', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, keepalive: !!keepalive, body: JSON.stringify({ game: g.id, keys }) });
      if (r.ok) { const d = await r.json(); hashes[g.id] = h; lsSet('oc-gs-at-' + me.id + '-' + g.id, String(d.at)); }
    } catch {}
  }
  const pushAll = keepalive => { for (const g of games) push(g, keepalive); };
  async function pull() {
    if (!me || !games.length) return;
    let d; try { const r = await fetch('/api/gamedata'); if (!r.ok) return; d = await r.json(); } catch { return; }
    for (const g of games) {
      const srv = d.games && d.games[g.id]; const local = keysFor(g);
      const lastAt = Number(lsGet('oc-gs-at-' + me.id + '-' + g.id) || 0);
      if (srv && srv.keys && Object.keys(srv.keys).length && (srv.at > lastAt) && (lastAt > 0 || !Object.keys(local).length)) {
        for (const [k, v] of Object.entries(srv.keys)) lsSet(k, v);          // neuerer Stand vom Server (anderes Gerät / Wiederherstellung)
        lsSet('oc-gs-at-' + me.id + '-' + g.id, String(srv.at));
        hashes[g.id] = hash(JSON.stringify(keysFor(g)));
      }
    }
    pushAll(false); // lokaler Stand ohne Serverkopie wird jetzt gesichert
  }
  setInterval(() => { if (document.hidden) return; const id = gameIdFromSrc(); if (id) { const g = games.find(x => x.id === id); if (g) push(g, false); } }, 12000);
  setInterval(() => pushAll(false), 90000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pushAll(true); });
  window.addEventListener('pagehide', () => pushAll(true));

  // ===================== Mehrspieler =====================
  const presence = {};              // gameId -> [{id,name,level}]
  const stateFns = new Set(), playerFns = new Set();
  let current = null;               // aktuell geöffnetes Spiel
  window.OCMP = {
    get game() { return current; },
    get me() { return me ? { id: me.id, name: me.displayName } : null; },
    players() { return (presence[current] || []).filter(p => me && p.id !== me.id); },
    send(data) { if (current) wsSend({ type: 'game', op: 'state', game: current, data }); },
    setLevel(level) { if (current) wsSend({ type: 'game', op: 'level', game: current, level }); },
    onState(fn) { stateFns.add(fn); return () => stateFns.delete(fn); },
    onPlayers(fn) { playerFns.add(fn); return () => playerFns.delete(fn); }
  };

  // Server-authoritative platform for turn-based games. Unlike OCMP.send(),
  // clients cannot forge board state or scores: they request one action and
  // receive snapshots emitted by the local server.
  const gameFns = new Set(), gamePending = new Map();
  let gameRequest = 0;
  window.OCGAME = {
    get me() { return me ? { id: me.id, name: me.displayName } : null; },
    request(action) { return new Promise((resolve, reject) => { const requestId = 'g' + Date.now().toString(36) + (++gameRequest); gamePending.set(requestId, { resolve, reject }); wsSend({ type: 'game', op: 'ocgame', requestId, action }); setTimeout(() => { const p = gamePending.get(requestId); if (p) { gamePending.delete(requestId); reject(new Error('Spielserver antwortet nicht.')); } }, 8000); }); },
    onLobby(fn) { gameFns.add(fn); return () => gameFns.delete(fn); },
    invite(lobby, roomId) { if (!lobby || !roomId) return; wsSend({ type: 'game', op: 'invite', game: 'tabletop', roomId, title: (lobby.title || 'Spiel') + ' · Lobby ' + lobby.id }); }
  };

  function paintBadges() {
    const btns = document.querySelectorAll('#rail-games .game-btn');
    games.forEach((g, i) => {
      const b = btns[i]; if (!b) return;
      const n = (presence[g.id] || []).length;
      let badge = b.querySelector('.game-badge');
      if (n > 0) { if (!badge) { badge = document.createElement('span'); badge.className = 'game-badge'; b.append(badge); } badge.textContent = String(n); badge.title = n + ' spielen gerade'; }
      else if (badge) badge.remove();
    });
  }
  function paintHeader() {
    const actions = document.querySelector('.game-head .header-actions'); if (!actions) return;
    let btn = document.getElementById('game-mp');
    if (!btn) {
      btn = document.createElement('button'); btn.id = 'game-mp'; btn.type = 'button'; btn.className = 'icon-btn game-mp'; btn.title = 'Mitspieler';
      btn.onclick = openMpDialog; actions.insertBefore(btn, actions.firstChild);
    }
    const others = current ? (presence[current] || []).filter(p => me && p.id !== me.id).length : 0;
    btn.innerHTML = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.2c2.6.2 4.5 2 4.5 4.8"/></svg><span class="mp-n">' + (others ? others : '') + '</span>';
    btn.classList.toggle('has', others > 0);
  }
  function openMpDialog() {
    const g = games.find(x => x.id === current); if (!g) return;
    const list = presence[g.id] || [];
    const rows = list.length ? list.map(p => `<div class="mp-row"><span class="mp-dot"></span><b>${esc(p.name)}</b>${me && p.id === me.id ? ' (du)' : ''}<span class="muted">${p.level ? ' · Level ' + esc(p.level) : ''}</span></div>`).join('') : '<p class="muted">Gerade spielt niemand.</p>';
    openModal('Mitspieler – ' + esc(g.name), `<div class="mp-list">${rows}</div><p class="muted tiny">${g.id === 'gd' ? 'In Geometry Dash siehst du Mitspieler im selben Level live als Geister.' : 'Hier siehst du, wer dieses Spiel gerade spielt. Live-Mehrspieler gibt es bisher in Geometry Dash.'}</p><div class="modal-actions"><button type="button" class="primary" id="mp-inv"${typeof activeRoom !== 'undefined' && activeRoom ? '' : ' disabled'}>Im Chat einladen</button></div>`);
    const inv = document.getElementById('mp-inv');
    if (inv) inv.onclick = () => { wsSend({ type: 'game', op: 'invite', game: g.id, roomId: activeRoom, title: g.name }); toast('Einladung gesendet.'); try { closeModal(); } catch {} };
  }
  function syncCurrent() {
    const id = gameIdFromSrc();
    if (id === current) return;
    if (current) { const g = games.find(x => x.id === current); if (g) push(g, false); wsSend({ type: 'game', op: 'leave', game: current }); }
    current = id;
    if (current) wsSend({ type: 'game', op: 'join', game: current });
    paintHeader(); playerFns.forEach(f => { try { f(window.OCMP.players()); } catch {} });
  }
  setInterval(syncCurrent, 500);

  // ===================== App-SDK (für Office-Apps und alle weiteren Apps) =====================
  const docFns = new Set();
  const jfetch = async (url, opt) => { const r = await fetch(url, opt); let d = {}; try { d = await r.json(); } catch {} if (!r.ok) { const e = new Error(d.error || 'Fehler ' + r.status); e.status = r.status; e.data = d; throw e; } return d; };
  const jbody = (method, o) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o || {}) });
  const appLink = (id, query) => location.origin + '/#app=' + id + (query ? '&' + query : '');
  window.OCAPP = {
    version: 1,
    get caps() { return window.OCCAPS ? window.OCCAPS.caps : null; },      // Fähigkeiten dieses Browsers (HTTPS-abhängig), siehe occaps.js
    get occaps() { return window.OCCAPS || null; },                         // Ersatzwege: copy(), keepAwake(), capture(), explain()
    get user() { return me ? { id: me.id, name: me.displayName, color: me.color, role: me.role } : null; },
    get activeRoom() { return typeof activeRoom !== 'undefined' ? activeRoom : null; },
    rooms() { return (typeof rooms !== 'undefined' ? rooms : []).map(r => ({ id: r.id, name: r.name, dm: !!r.dm })); },
    users() { return (typeof users !== 'undefined' ? users : []).map(u => ({ id: u.id, name: u.displayName, color: u.color })); },
    mp: window.OCMP,                                  // Live-Zusammenarbeit: setLevel(dokumentId), send(daten), onState(fn), players()
    toast: t => toast(t),
    link: appLink,                                    // Deep-Link zu einer App (z. B. link('office','doc=<id>'))
    open: (id, query) => window.OCOpenApp && window.OCOpenApp(id, query),
    close: () => window.OCCloseApp && window.OCCloseApp(),
    docs: {                                           // versionierter Dokumentenspeicher (Text, Tabellen, Folien …)
      list: (o = {}) => jfetch('/api/docs?' + new URLSearchParams(o)).then(d => d.docs),
      get: id => jfetch('/api/docs/' + id),
      create: o => jfetch('/api/docs', jbody('POST', o)).then(d => d.meta),
      save: (id, o) => jfetch('/api/docs/' + id, jbody('PUT', o)),     // o = {content,title,baseVersion}; bei Konflikt: Fehler mit status 409 und data.content
      remove: id => jfetch('/api/docs/' + id, { method: 'DELETE' }),
      share: (id, roomId, query) => jfetch('/api/docs/' + id + '/share', jbody('POST', { roomId, link: appLink(window.OCAPP.currentApp || '', 'doc=' + id + (query ? '&' + query : '')) })),
      history: id => jfetch('/api/docs/' + id + '/history').then(d => d.history),
      version: (id, v) => jfetch('/api/docs/' + id + '/history', jbody('POST', { v })),
      onChange: fn => { docFns.add(fn); return () => docFns.delete(fn); }
    },
    async uploadFile(blob, name, roomId) {           // Datei (z. B. Export als .docx/.xlsx/.pptx/.pdf) in einen Kanal legen
      const r = await jfetch('/api/upload?room=' + encodeURIComponent(roomId || window.OCAPP.activeRoom) + '&name=' + encodeURIComponent(name), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
      if (typeof files !== 'undefined' && !files.some(x => x.id === r.file.id)) files.push(r.file); return r.file;
    },
    get currentApp() { return current; }
  };
  document.addEventListener('click', e => {           // Chat-Links auf Apps (…/#app=office&doc=…) öffnen die App direkt
    const a = e.target.closest && e.target.closest('a[href*="#app="]'); if (!a) return;
    try { const u = new URL(a.href); if (u.origin !== location.origin) return; e.preventDefault(); location.hash = u.hash; } catch {}
  });

  const prevEvent = window.extrasEvent;
  window.extrasEvent = function (d) {
    if (d.type === 'gamePresence') {
      if (d.kicked) { if (current === d.game) { /* auf anderem Gerät geöffnet */ } return true; }
      presence[d.game] = d.players || []; paintBadges(); paintHeader();
      if (d.game === current) playerFns.forEach(f => { try { f(window.OCMP.players()); } catch {} });
      return true;
    }
    if (d.type === 'docChanged') { docFns.forEach(f => { try { f(d); } catch {} }); return true; }
    if (d.type === 'gameState') { if (d.game === current) stateFns.forEach(f => { try { f(d); } catch {} }); return true; }
    if (d.type === 'ocgame') {
      if (d.op === 'result') { const p = gamePending.get(d.requestId); if (p) { gamePending.delete(d.requestId); d.error ? p.reject(new Error(d.error)) : p.resolve(d); } }
      if (d.op === 'lobby') gameFns.forEach(f => { try { f(d.lobby); } catch {} });
      return true;
    }
    if (d.type === 'init') { if (current) wsSend({ type: 'game', op: 'join', game: current }); setTimeout(pull, 400); }
    return prevEvent ? prevEvent(d) : false;
  };

  (window.OCAPPS || Promise.resolve([])).then(l => {
    games = (Array.isArray(l) ? l : []).filter(g => g && g.id && g.url && g.name);
    setTimeout(paintBadges, 300); if (me) pull();
  }).catch(() => {});
  new MutationObserver(() => setTimeout(paintBadges, 50)).observe(document.getElementById('rail-games') || document.body, { childList: true });
})();
