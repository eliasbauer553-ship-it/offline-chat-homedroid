// Sende-Warteschlange (7.7): Nachrichten gehen nie verloren. Jede Nachricht bekommt eine Kennung, wird sofort als „wird gesendet“
// angezeigt, bei Verbindungsproblemen automatisch erneut gesendet (der Server erkennt Doppelte) und bleibt auch nach
// einem Neuladen der Seite erhalten, bis sie bestätigt ist.
(function (g) {
  'use strict';
  const d = document, KEYP = 'oc.outbox.';
  let box = [], loadedFor = null, lastPaint = '';
  const key = () => KEYP + ((typeof me !== 'undefined' && me && me.id) || 'x');
  const rnd = () => { const c = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', r = g.crypto.getRandomValues(new Uint8Array(16)); let s = ''; for (const b of r) s += c[b % c.length]; return s; };
  const save = () => { try { localStorage.setItem(key(), JSON.stringify(box.map(({ cid, payload, at, tries }) => ({ cid, payload, at, tries })))); } catch {} };
  function load() {
    const k = key(); if (loadedFor === k) return; loadedFor = k;
    try { box = (JSON.parse(localStorage.getItem(k)) || []).filter(x => x && x.cid && Date.now() - x.at < 24 * 3600e3).map(x => ({ ...x, state: 'waiting', last: 0, tries: x.tries || 0 })); } catch { box = []; }
  }
  const wsOpen = () => { try { return typeof ws !== 'undefined' && ws && ws.readyState === 1; } catch { return false; } };
  function trySend(it) {
    if (!wsOpen()) { it.state = 'waiting'; return; }
    try { ws.send(JSON.stringify(it.payload)); it.tries++; it.last = Date.now(); it.state = 'sending'; } catch { it.state = 'failed'; }
  }
  function enqueue(o) {
    load(); const cid = rnd(), payload = { ...o, cid };
    const it = { cid, payload, at: Date.now(), tries: 0, last: 0, state: 'waiting' }; box.push(it); trySend(it); save(); paint(true); return true;
  }
  const delivered = it => (typeof messages !== 'undefined' ? messages : []).some(m => m.cid === it.cid);
  function tick() {
    load(); let changed = false;
    for (const it of [...box]) {
      if (delivered(it)) { box.splice(box.indexOf(it), 1); changed = true; continue; }
      if (it.state === 'waiting' && wsOpen()) { trySend(it); changed = true; }
      else if (it.state === 'sending' && Date.now() - it.last > 7000) { if (it.tries < 4 && wsOpen()) trySend(it); else it.state = 'failed'; changed = true; }
      else if (it.state === 'failed' && it.tries < 4 && wsOpen() && Date.now() - it.last > 12000) { trySend(it); changed = true; }
    }
    if (changed) { save(); paint(); }
  }
  const label = it => it.state === 'failed' ? 'Nicht gesendet' : it.state === 'waiting' ? 'Warte auf Verbindung …' : it.tries > 1 ? 'Wird erneut gesendet …' : 'Wird gesendet …';
  function paint(scroll) {
    const list = d.getElementById('message-list'); if (!list || typeof activeRoom === 'undefined') return;
    const mine = box.filter(it => it.payload.roomId === activeRoom && (it.payload.parentId || null) === ((typeof currentThread !== 'undefined' && currentThread) || null));
    const sig = JSON.stringify(mine.map(i => [i.cid, i.state, i.tries])) + activeRoom;
    let wrap = list.querySelector('.ob-wrap');
    if (!mine.length) { if (wrap) wrap.remove(); lastPaint = ''; return; }
    if (wrap && sig === lastPaint && wrap === list.lastElementChild) return;
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 140;
    if (!wrap) { wrap = d.createElement('div'); wrap.className = 'ob-wrap'; wrap.setAttribute('aria-live', 'polite'); } list.append(wrap); lastPaint = sig;
    wrap.innerHTML = mine.map(it => `<div class="ob-msg ob-${it.state}" data-cid="${esc(it.cid)}"><div class="ob-text">${esc(it.payload.text)}</div><div class="ob-state"><span>${label(it)}</span>${it.state === 'failed' ? `<button type="button" data-ob="retry">Erneut senden</button><button type="button" data-ob="drop">Verwerfen</button>` : ''}</div></div>`).join('');
    if (scroll || near) list.scrollTop = list.scrollHeight;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  d.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ob]'); if (!b) return; const row = b.closest('[data-cid]'), it = box.find(x => x.cid === (row && row.dataset.cid)); if (!it) return;
    if (b.dataset.ob === 'drop') { box.splice(box.indexOf(it), 1); const inp = d.getElementById('message-input'); if (inp && !inp.value) inp.value = it.payload.text; save(); paint(); }
    else { it.tries = 0; trySend(it); save(); paint(); }
  });
  function wire() {
    if (typeof g.emit === 'function' && !g.emit.__ob) { const orig = g.emit; g.emit = function (o) { if (o && o.type === 'message' && typeof o.text === 'string' && o.text.trim()) return enqueue(o); return orig.apply(this, arguments); }; g.emit.__ob = 1; }
    if (typeof g.renderMessages === 'function' && !g.renderMessages.__ob) { const prev = g.renderMessages; g.renderMessages = function () { const r = prev.apply(this, arguments); try { lastPaint = ''; paint(); } catch {} return r; }; g.renderMessages.__ob = 1; }
    setInterval(tick, 1000);
    g.addEventListener('online', tick);
  }
  g.OCOutbox = { get pending() { return box.slice(); }, tick };
  const st = d.createElement('style'); st.textContent = '.ob-wrap{padding:2px 16px 8px}.ob-msg{margin:6px 0;padding:8px 12px;border-radius:10px;background:rgba(88,101,242,.16);border-left:3px solid #5865f2;max-width:min(680px,100%);opacity:.85}.ob-msg.ob-failed{background:rgba(242,63,67,.14);border-left-color:#f23f43;opacity:1}.ob-text{white-space:pre-wrap;word-break:break-word}.ob-state{margin-top:4px;font-size:12px;color:#9aa0a8;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ob-failed .ob-state{color:#f23f43;font-weight:600}.ob-state button{background:none;border:1px solid currentColor;border-radius:8px;color:inherit;padding:4px 10px;font:inherit;cursor:pointer;min-height:30px}';
  d.head.append(st);
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', wire); else wire();
})(window);
