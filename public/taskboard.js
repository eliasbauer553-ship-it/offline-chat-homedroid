// Aufgaben-Board 2.0 (7.8): Board, Liste, „Meine Aufgaben“, Kartendetails, Ziehen und Ablegen (Finger, Maus, Stift).
(function (g) {
  'use strict';
  const d = document, T = g.TaskOps;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = { x: '<path d="M18 6 6 18M6 6l12 12"/>', plus: '<path d="M12 5v14M5 12h14"/>', dots: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>', check: '<path d="M20 6 9 17l-5-5"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', board: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', arch: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>' };
  const ico = (n, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
  const S = { open: false, roomId: null, boards: [], cache: {}, cur: null, view: 'board', f: { q: '', user: '', label: '', due: '', archived: false }, mine: null, card: null, wantCard: null };
  const PRIO = ['Keine', 'Niedrig', 'Mittel', 'Hoch'], PRIO_C = ['', '#30a46c', '#f59e0b', '#e5484d'];
  const today = () => { const x = new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const userOf = id => (typeof users !== 'undefined' ? users : []).find(u => u.id === id);
  const nameOf = id => (userOf(id) || {}).displayName || 'Unbekannt';
  const myId = () => (typeof me !== 'undefined' && me && me.id) || '';
  const board = () => S.boards.find(b => b.id === S.cur) || S.boards[0] || null;
  const send = o => { try { return g.emit(o); } catch { return false; } };
  const op = (o) => { const b = board(); if (!b) return; send({ type: 'top', roomId: S.roomId, board: b.id, op: o }); };
  const fmtDue = s => { if (!s) return ''; const [y, m, dd] = s.split('-'); return dd + '.' + m + '.'; };
  const roomTitle = () => { try { return typeof roomLabel === 'function' ? roomLabel(S.roomId) : ''; } catch { return ''; } };
  const $ = s => d.querySelector('.tk ' + s);
  let el = null, dragging = null;

  // ---------------- Öffnen und Schließen ----------------
  function open(roomId, cardId) {
    roomId = roomId || (typeof activeRoom !== 'undefined' ? activeRoom : null); if (!roomId) return;
    if (!S.open) { el = d.createElement('div'); el.className = 'tk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Aufgaben'); d.body.append(el); d.documentElement.classList.add('vw-lock'); S.open = true; bind(); }
    if (S.roomId !== roomId) { S.roomId = roomId; S.boards = S.cache[roomId] || []; S.cur = null; S.card = null; }
    S.wantCard = cardId || null; S.view = S.view === 'mine' && !cardId ? 'mine' : (cardId ? 'board' : S.view);
    render(); send({ type: 'tget', roomId }); if (S.view === 'mine') send({ type: 'tmine' });
  }
  function close() { if (!S.open) return; el.remove(); el = null; S.open = false; S.card = null; d.documentElement.classList.remove('vw-lock'); d.removeEventListener('keydown', onKey, true); }
  const onKey = e => { if (!S.open) return; if (e.key === 'Escape') { if (d.querySelector('.modal:not(.hidden)') || d.getElementById('sh-quick')) return; e.preventDefault(); e.stopPropagation(); if (S.card) closeCard(); else close(); } };

  // ---------------- Server-Nachrichten ----------------
  function handle(m) {
    if (!m || typeof m.type !== 'string') return false;
    if (m.type === 'tasks') { S.cache[m.roomId] = m.boards; if (S.open && m.roomId === S.roomId) { S.boards = m.boards; if (!S.boards.some(b => b.id === S.cur)) S.cur = S.boards[0] && S.boards[0].id; if (S.wantCard) { openCard(S.wantCard); S.wantCard = null; } render(); } return true; }
    if (m.type === 'tboards') { S.cache[m.roomId] = m.boards; if (S.open && m.roomId === S.roomId) { S.boards = m.boards; if (m.focus && m.by === myId()) S.cur = m.focus; if (!S.boards.some(b => b.id === S.cur)) S.cur = S.boards[0] && S.boards[0].id; if (S.card && !board().cards[S.card]) S.card = null; render(); } return true; }
    if (m.type === 'top') {
      const bs = S.cache[m.roomId]; const b = bs && bs.find(x => x.id === m.board); if (!b) return true;
      T.apply(b, m.op, { trusted: true, now: m.op.at || Date.now() });
      if (S.open && m.roomId === S.roomId) { render(true); if (S.card) { const id = m.op.id || m.op.card; if (id === S.card || m.op.k === 'lbUpd' || m.op.k === 'lbDel' || m.op.k === 'lbAdd') paintCard(); if (S.card && !board().cards[S.card]) closeCard(); } }
      try { g.dispatchEvent(new CustomEvent('oc-tasks', { detail: { roomId: m.roomId } })); } catch {}
      return true;
    }
    if (m.type === 'tmine') { S.mine = m.list; if (S.open && S.view === 'mine') render(); return true; }
    return false;
  }

  // ---------------- Filter ----------------
  const visible = (k, b) => {
    const f = S.f; if (k.archived !== f.archived && !(f.archived === false && !k.archived)) return false; if (f.archived && !k.archived) return false;
    if (f.q) { const t = f.q.toLowerCase(); if (!(k.title + ' ' + k.desc).toLowerCase().includes(t)) return false; }
    if (f.user) { const u = f.user === 'me' ? myId() : f.user; if (f.user === 'none' ? k.assignees.length : !k.assignees.includes(u)) return false; }
    if (f.label && !k.labels.includes(f.label)) return false;
    if (f.due) { const st = T.dueState(k, today()); if (f.due === 'late' && st !== 'late') return false; if (f.due === 'today' && st !== 'today') return false; if (f.due === 'week' && !(k.due && !k.doneAt && k.due <= T.addDays(today(), 7))) return false; if (f.due === 'none' && k.due) return false; }
    return true;
  };
  const filtersOn = () => !!(S.f.q || S.f.user || S.f.label || S.f.due || S.f.archived);

  // ---------------- Darstellung ----------------
  function chipHtml(b, id) { const l = b.labels.find(x => x.id === id); return l ? `<span class="tk-lb" style="background:${esc(l.color)}">${esc(l.name)}</span>` : ''; }
  function avatars(ids) { return ids.slice(0, 4).map(id => { const u = userOf(id); return u ? `<span class="tk-av" title="${esc(u.displayName)}" style="background:${esc(u.color || '#5865f2')}">${u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : esc(u.displayName.slice(0, 1).toUpperCase())}</span>` : ''; }).join('') + (ids.length > 4 ? `<span class="tk-av more">+${ids.length - 4}</span>` : ''); }
  function cardHtml(k, b) {
    const st = T.dueState(k, today()), pr = T.progress(k);
    return `<div class="tk-card ${k.archived ? 'arch' : ''} ${k.doneAt ? 'done' : ''}" data-card="${esc(k.id)}" tabindex="0" role="button" aria-label="${esc(k.title)}">${k.prio ? `<i class="tk-pr" style="background:${PRIO_C[k.prio]}" title="Priorität ${PRIO[k.prio]}"></i>` : ''}${k.labels.length ? `<div class="tk-lbs">${k.labels.map(id => chipHtml(b, id)).join('')}</div>` : ''}<div class="tk-title">${esc(k.title)}</div><div class="tk-meta">${k.due ? `<span class="tk-due ${st}" title="Fällig am ${esc(k.due)}">${ico('cal', 13)}${fmtDue(k.due)}</span>` : ''}${pr.total ? `<span class="tk-cl ${pr.done === pr.total ? 'full' : ''}">${ico('check', 13)}${pr.done}/${pr.total}</span>` : ''}${k.comments.length ? `<span class="tk-cm">${ico('msg', 13)}${k.comments.length}</span>` : ''}${k.desc ? '<span class="tk-ds" title="Hat eine Beschreibung">≡</span>' : ''}<span class="tk-as">${avatars(k.assignees)}</span></div></div>`;
  }
  function boardHtml(b) {
    return `<div class="tk-cols">${b.cols.map((c, i) => {
      const cards = T.colCards(b, c.id, S.f.archived).filter(k => visible(k, b)), total = T.colCards(b, c.id, false).length, over = c.limit && total > c.limit;
      return `<section class="tk-col" data-col="${esc(c.id)}" ${c.color ? `style="--cc:${esc(c.color)}"` : ''}><header class="tk-ch"><span class="tk-cdot"></span><input class="tk-ct" value="${esc(c.title)}" maxlength="40" data-coltitle="${esc(c.id)}" aria-label="Spaltenname"><span class="tk-cn ${over ? 'over' : ''}" title="${c.limit ? 'Grenze ' + c.limit : ''}">${total}${c.limit ? '/' + c.limit : ''}</span><button type="button" class="tk-ib" data-colmenu="${esc(c.id)}" aria-label="Spaltenmenü" title="Spalte">${ico('dots')}</button></header><div class="tk-list" data-list="${esc(c.id)}">${cards.map(k => cardHtml(k, b)).join('')}</div><footer class="tk-cf"><form data-add="${esc(c.id)}" autocomplete="off"><input placeholder="+ Karte hinzufügen" maxlength="200" aria-label="Neue Karte in ${esc(c.title)}"></form></footer></section>`;
    }).join('')}${b.cols.length < T.LIM.cols ? `<section class="tk-col tk-newcol"><form data-newcol><input placeholder="+ Spalte hinzufügen" maxlength="40" aria-label="Neue Spalte"></form></section>` : ''}</div>`;
  }
  function listHtml(b) {
    const rows = Object.values(b.cards).filter(k => visible(k, b)).sort((x, y) => (x.due || '9999').localeCompare(y.due || '9999') || y.prio - x.prio || x.pos - y.pos);
    if (!rows.length) return '<p class="tk-empty">Keine Karten gefunden.</p>';
    return `<div class="tk-table" role="table"><div class="tk-tr head" role="row"><span>Aufgabe</span><span>Spalte</span><span>Fällig</span><span>Zuständig</span></div>${rows.map(k => { const c = b.cols.find(x => x.id === k.col), st = T.dueState(k, today()); return `<div class="tk-tr" data-card="${esc(k.id)}" role="row" tabindex="0"><span class="tk-tt">${k.prio ? `<i class="tk-pr in" style="background:${PRIO_C[k.prio]}"></i>` : ''}<b>${esc(k.title)}</b>${k.labels.map(id => chipHtml(b, id)).join('')}</span><span><em class="tk-cp" style="--cc:${esc((c && c.color) || '#6b7280')}">${esc(c ? c.title : '')}</em></span><span class="tk-due ${st}">${k.due ? fmtDue(k.due) : '–'}</span><span class="tk-as">${avatars(k.assignees)}</span></div>`; }).join('')}</div>`;
  }
  function mineHtml() {
    if (!S.mine) return '<p class="tk-empty">Wird geladen …</p>'; if (!S.mine.length) return '<p class="tk-empty">Nichts offen. Dir sind keine Aufgaben zugewiesen.</p>';
    const by = {}; for (const m of S.mine) (by[m.roomId] = by[m.roomId] || { name: m.room, items: [] }).items.push(m);
    return Object.entries(by).map(([rid, grp]) => `<h4 class="tk-gh">${esc(grp.name)}</h4>` + grp.items.map(m => { const st = T.dueState({ due: m.due, doneAt: 0 }, today()); return `<div class="tk-tr mine" data-mroom="${esc(rid)}" data-mcard="${esc(m.card)}" tabindex="0" role="button"><span class="tk-tt">${m.prio ? `<i class="tk-pr in" style="background:${PRIO_C[m.prio]}"></i>` : ''}<b>${esc(m.title)}</b>${(m.labels || []).map(l => `<span class="tk-lb" style="background:${esc(l.color)}">${esc(l.name)}</span>`).join('')}</span><span><em class="tk-cp">${esc(m.col)}</em></span><span class="tk-due ${st}">${m.due ? fmtDue(m.due) : '–'}</span></div>`; }).join('')).join('');
  }
  function render(keepScroll) {
    if (!S.open) return; const b = board(); const sc = keepScroll && $('.tk-cols') ? { x: $('.tk-cols').scrollLeft, lists: [...el.querySelectorAll('.tk-list')].map(l => l.scrollTop) } : null;
    const bsel = S.boards.map(x => `<option value="${esc(x.id)}" ${b && x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const filt = b ? `<div class="tk-filters ${filtersOn() ? 'on' : ''}"><input type="search" class="tk-q" placeholder="Suchen …" value="${esc(S.f.q)}" aria-label="Suchen"><select data-f="user" aria-label="Person"><option value="">Alle Personen</option><option value="me" ${S.f.user === 'me' ? 'selected' : ''}>Meine</option><option value="none" ${S.f.user === 'none' ? 'selected' : ''}>Nicht zugewiesen</option>${(typeof users !== 'undefined' ? users : []).map(u => `<option value="${esc(u.id)}" ${S.f.user === u.id ? 'selected' : ''}>${esc(u.displayName)}</option>`).join('')}</select><select data-f="label" aria-label="Etikett"><option value="">Alle Etiketten</option>${b.labels.map(l => `<option value="${esc(l.id)}" ${S.f.label === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select><select data-f="due" aria-label="Fälligkeit"><option value="">Jede Fälligkeit</option><option value="late" ${S.f.due === 'late' ? 'selected' : ''}>Überfällig</option><option value="today" ${S.f.due === 'today' ? 'selected' : ''}>Heute</option><option value="week" ${S.f.due === 'week' ? 'selected' : ''}>Diese Woche</option><option value="none" ${S.f.due === 'none' ? 'selected' : ''}>Ohne Datum</option></select><label class="tk-chk"><input type="checkbox" data-f="archived" ${S.f.archived ? 'checked' : ''}> Archiv</label>${filtersOn() ? '<button type="button" class="tk-btn" data-act="clearf">Zurücksetzen</button>' : ''}</div>` : '';
    el.innerHTML = `<div class="tk-top"><button type="button" class="tk-ib" data-act="close" aria-label="Schließen" title="Schließen (Esc)">${ico('x', 22)}</button><div class="tk-h"><b>Aufgaben</b><small>${esc(roomTitle())}</small></div><div class="tk-views" role="tablist"><button type="button" role="tab" data-view="board" class="${S.view === 'board' ? 'on' : ''}">${ico('board', 16)}<span>Board</span></button><button type="button" role="tab" data-view="list" class="${S.view === 'list' ? 'on' : ''}">${ico('list', 16)}<span>Liste</span></button><button type="button" role="tab" data-view="mine" class="${S.view === 'mine' ? 'on' : ''}">${ico('user', 16)}<span>Meine</span></button></div><div class="tk-sp"></div>${S.view !== 'mine' && b ? `<select class="tk-bsel" data-bsel aria-label="Board">${bsel}</select><button type="button" class="tk-ib" data-act="bmenu" aria-label="Board-Menü" title="Board verwalten">${ico('dots')}</button>` : ''}</div>${S.view !== 'mine' ? filt : ''}<div class="tk-body">${!b ? '<p class="tk-empty">Board wird geladen …</p>' : S.view === 'board' ? boardHtml(b) : S.view === 'list' ? listHtml(b) : mineHtml()}${S.view === 'mine' ? '' : ''}</div><div class="tk-sheet-wrap" hidden></div>`;
    if (S.view === 'mine' && !S.mine) send({ type: 'tmine' });
    if (sc && $('.tk-cols')) { $('.tk-cols').scrollLeft = sc.x; el.querySelectorAll('.tk-list').forEach((l, i) => { if (sc.lists[i] != null) l.scrollTop = sc.lists[i]; }); }
    if (S.card) paintCard();
  }

  // ---------------- Kartendetails ----------------
  function openCard(id) { const b = board(); if (!b || !b.cards[id]) return; S.card = id; paintCard(); }
  function closeCard() { S.card = null; const w = $('.tk-sheet-wrap'); if (w) { w.hidden = true; w.innerHTML = ''; } }
  function paintCard() {
    const b = board(), k = b && b.cards[S.card], w = $('.tk-sheet-wrap'); if (!w) return; if (!k) { closeCard(); return; }
    const active = d.activeElement && w.contains(d.activeElement) ? d.activeElement.dataset.fld || d.activeElement.id : null;
    if (active && !w.__rebuild) { /* Eingabe nicht stören: nur Kopf und Listen auffrischen, wenn fremde Änderungen kommen */ }
    const pr = T.progress(k), users_ = typeof users !== 'undefined' ? users : [];
    w.hidden = false;
    w.innerHTML = `<div class="tk-sheet" role="dialog" aria-label="Karte"><div class="tk-sh-top"><select data-fld="col" aria-label="Spalte">${b.cols.map(c => `<option value="${esc(c.id)}" ${c.id === k.col ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select><div class="tk-sp"></div><button type="button" class="tk-ib" data-act="archive" title="${k.archived ? 'Wiederherstellen' : 'Archivieren'}" aria-label="${k.archived ? 'Wiederherstellen' : 'Archivieren'}">${ico('arch')}</button><button type="button" class="tk-ib danger" data-act="del" title="Löschen" aria-label="Löschen">${ico('trash')}</button><button type="button" class="tk-ib" data-act="closecard" aria-label="Schließen">${ico('x', 22)}</button></div>
      <div class="tk-sh-body"><input class="tk-ti" data-fld="title" value="${esc(k.title)}" maxlength="200" aria-label="Titel">
      <label class="tk-l">Beschreibung<textarea data-fld="desc" rows="4" maxlength="4000" placeholder="Details, Links, Notizen …">${esc(k.desc)}</textarea></label>
      <div class="tk-row"><label class="tk-l">Fällig<span class="tk-dw"><input type="date" data-fld="due" value="${esc(k.due)}">${k.due ? '<button type="button" class="tk-btn" data-act="nodue">Entfernen</button>' : ''}</span></label><label class="tk-l">Priorität<select data-fld="prio">${PRIO.map((p, i) => `<option value="${i}" ${k.prio === i ? 'selected' : ''}>${p}</option>`).join('')}</select></label></div><label class="tk-l">Wiederholen<select data-fld="repeat"><option value="none" ${(k.repeat||'none')==='none'?'selected':''}>Nicht wiederholen</option><option value="daily" ${k.repeat==='daily'?'selected':''}>Täglich</option><option value="weekly" ${k.repeat==='weekly'?'selected':''}>Wöchentlich</option></select></label>
      <div class="tk-l">Zuständig<div class="tk-chips">${users_.map(u => `<button type="button" class="tk-chip ${k.assignees.includes(u.id) ? 'on' : ''}" data-assign="${esc(u.id)}" aria-pressed="${k.assignees.includes(u.id)}"><span class="tk-av sm" style="background:${esc(u.color || '#5865f2')}">${u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : esc(u.displayName.slice(0, 1).toUpperCase())}</span>${esc(u.displayName)}</button>`).join('')}</div></div>
      <div class="tk-l">Etiketten<div class="tk-chips">${b.labels.map(l => `<button type="button" class="tk-chip lb ${k.labels.includes(l.id) ? 'on' : ''}" style="--lc:${esc(l.color)}" data-label="${esc(l.id)}" aria-pressed="${k.labels.includes(l.id)}">${esc(l.name)}</button>`).join('')}<button type="button" class="tk-chip ghost" data-act="labels">Verwalten</button></div></div>
      <div class="tk-l">Checkliste ${pr.total ? `<span class="tk-pg"><i style="width:${Math.round(pr.done / pr.total * 100)}%"></i></span><small>${pr.done}/${pr.total}</small>` : ''}<div class="tk-cl-list">${k.checklist.map(it => `<div class="tk-cli ${it.done ? 'done' : ''}"><input type="checkbox" data-cl="${esc(it.id)}" ${it.done ? 'checked' : ''} aria-label="${esc(it.text)}"><input class="tk-clt" data-clt="${esc(it.id)}" value="${esc(it.text)}" maxlength="300"><button type="button" class="tk-ib sm" data-cldel="${esc(it.id)}" aria-label="Punkt löschen">${ico('x', 14)}</button></div>`).join('')}<form data-cladd autocomplete="off"><input placeholder="+ Punkt hinzufügen" maxlength="300" aria-label="Neuer Punkt"></form></div></div>
      <div class="tk-l">Kommentare<div class="tk-cm-list">${k.comments.map(c => `<div class="tk-cmi"><b>${esc(nameOf(c.by))}</b><small>${esc(new Date(c.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</small>${c.by === myId() ? `<button type="button" class="tk-ib sm" data-cmdel="${esc(c.id)}" aria-label="Kommentar löschen">${ico('x', 14)}</button>` : ''}<p>${esc(c.text).replace(/@([A-Za-z0-9_.-]{2,32})/g, '<span class="tk-men">@$1</span>')}</p></div>`).join('')}<form data-cmadd autocomplete="off"><input placeholder="Kommentar schreiben … (@name erwähnt)" maxlength="1000" aria-label="Kommentar"></form></div></div>
      <p class="tk-foot">Angelegt von ${esc(nameOf(k.createdBy))}, ${esc(new Date(k.createdAt).toLocaleDateString('de-DE'))}${k.doneAt ? ' · erledigt' : ''}${k.archived ? ' · archiviert' : ''}</p></div></div>`;
    if (active) { const n = w.querySelector(`[data-fld="${active}"]`); if (n && n !== d.activeElement) { /* Fokus bleibt bewusst in alten Feldern nicht erhalten */ } }
  }
  function labelsDialog() {
    const b = board(); const w = $('.tk-sheet-wrap'); const box = d.createElement('div'); box.className = 'tk-lbl-dlg';
    const paint = () => { box.innerHTML = `<div class="tk-lbl-card"><div class="tk-sh-top"><b>Etiketten</b><div class="tk-sp"></div><button type="button" class="tk-ib" data-lbclose aria-label="Schließen">${ico('x', 22)}</button></div><div class="tk-lbl-body">${b.labels.map(l => `<div class="tk-lbr"><input type="color" value="${esc(l.color)}" data-lbc="${esc(l.id)}" aria-label="Farbe"><input value="${esc(l.name)}" maxlength="24" data-lbn="${esc(l.id)}" aria-label="Name"><button type="button" class="tk-ib sm" data-lbd="${esc(l.id)}" aria-label="Löschen">${ico('trash', 16)}</button></div>`).join('')}<form data-lbadd><input placeholder="+ Neues Etikett" maxlength="24" aria-label="Neues Etikett"></form></div></div>`; };
    paint(); w.append(box);
    box.addEventListener('click', e => { if (e.target.closest('[data-lbclose]') || e.target === box) box.remove(); const dl = e.target.closest('[data-lbd]'); if (dl) { op({ k: 'lbDel', id: dl.dataset.lbd }); setTimeout(paint, 150); } });
    box.addEventListener('change', e => { const n = e.target; if (n.dataset.lbn) op({ k: 'lbUpd', id: n.dataset.lbn, name: n.value }); else if (n.dataset.lbc) op({ k: 'lbUpd', id: n.dataset.lbc, color: n.value }); });
    box.addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (v) { op({ k: 'lbAdd', name: v }); i.value = ''; setTimeout(paint, 200); } });
  }
  function boardMenu(anchor) {
    const b = board(); closeMenus(); const m = d.createElement('div'); m.className = 'tk-menu'; m.innerHTML = `<button type="button" data-bm="rename">Umbenennen</button><button type="button" data-bm="new">Neues Board …</button><button type="button" data-bm="dup">Board kopieren</button><button type="button" data-bm="labels">Etiketten verwalten</button><button type="button" class="danger" data-bm="del">Board löschen</button>`;
    el.append(m); const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
    m.onclick = e => { const a = e.target.closest('[data-bm]'); if (!a) return; closeMenus(); const act = a.dataset.bm;
      if (act === 'rename') { const n = prompt('Name des Boards:', b.name); if (n && n.trim()) op({ k: 'bRename', name: n.trim() }); }
      else if (act === 'new') newBoardDialog(); else if (act === 'dup') send({ type: 'tboardDup', roomId: S.roomId, board: b.id });
      else if (act === 'labels') { S.card = S.card || null; const w = $('.tk-sheet-wrap'); w.hidden = false; labelsDialog(); }
      else if (act === 'del') { if (confirm('Board „' + b.name + '“ mit allen Karten löschen?')) send({ type: 'tboardDel', roomId: S.roomId, board: b.id }); } };
  }
  function colMenu(anchor, colId) {
    const b = board(), c = b.cols.find(x => x.id === colId), i = b.cols.indexOf(c); closeMenus(); const m = d.createElement('div'); m.className = 'tk-menu'; m.innerHTML = `${i > 0 ? '<button type="button" data-cm="left">Nach links</button>' : ''}${i < b.cols.length - 1 ? '<button type="button" data-cm="right">Nach rechts</button>' : ''}<label class="tk-mrow">Farbe <input type="color" value="${esc(c.color || '#6b7280')}" data-cm="color"></label><button type="button" data-cm="nocolor">Farbe entfernen</button><button type="button" data-cm="limit">Kartengrenze${c.limit ? ' (' + c.limit + ')' : ''} …</button>${b.cols.length > 1 ? '<button type="button" class="danger" data-cm="del">Spalte löschen</button>' : ''}`;
    el.append(m); const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - 220, r.left - 140)) + 'px';
    m.onchange = e => { if (e.target.dataset.cm === 'color') { op({ k: 'colUpd', id: colId, color: e.target.value }); } };
    m.onclick = e => { const a = e.target.closest('button[data-cm]'); if (!a) return; const act = a.dataset.cm; closeMenus();
      if (act === 'left') op({ k: 'colMove', id: colId, before: b.cols[i - 1].id }); else if (act === 'right') op({ k: 'colMove', id: colId, before: b.cols[i + 2] ? b.cols[i + 2].id : null });
      else if (act === 'nocolor') op({ k: 'colUpd', id: colId, color: '' }); else if (act === 'limit') { const n = prompt('Höchstzahl Karten in dieser Spalte (0 = keine Grenze):', String(c.limit || 0)); if (n !== null) op({ k: 'colUpd', id: colId, limit: parseInt(n, 10) || 0 }); }
      else if (act === 'del') { const cnt = T.colCards(b, colId, true).length; const to = b.cols.find(x => x.id !== colId); if (confirm('Spalte „' + c.title + '“ löschen?' + (cnt ? ' Die ' + cnt + ' Karten wandern nach „' + to.title + '“.' : ''))) op({ k: 'colDel', id: colId, to: to.id }); } };
  }
  function newBoardDialog() {
    closeMenus(); const m = d.createElement('div'); m.className = 'tk-lbl-dlg'; m.innerHTML = `<div class="tk-lbl-card"><div class="tk-sh-top"><b>Neues Board</b><div class="tk-sp"></div><button type="button" class="tk-ib" data-x aria-label="Schließen">${ico('x', 22)}</button></div><form class="tk-lbl-body"><label class="tk-l">Name<input name="n" maxlength="40" placeholder="z. B. Projekt Frühling" autofocus></label><label class="tk-l">Vorlage<select name="t"><option value="kanban">Offen, In Arbeit, Erledigt</option><option value="planung">Planung (Ideen bis Fertig)</option><option value="sprint">Woche (Backlog bis Fertig)</option><option value="einkauf">Einkaufsliste</option></select></label><button class="tk-btn primary" type="submit">Anlegen</button></form></div>`;
    el.append(m); m.querySelector('[name=n]').focus(); m.onclick = e => { if (e.target.closest('[data-x]') || e.target === m) m.remove(); };
    m.querySelector('form').onsubmit = e => { e.preventDefault(); const f = e.target; send({ type: 'tboardNew', roomId: S.roomId, name: f.n.value.trim() || 'Neues Board', template: f.t.value }); m.remove(); };
  }
  const closeMenus = () => { d.querySelectorAll('.tk-menu').forEach(m => m.remove()); };

  // ---------------- Bedienung ----------------
  function bind() {
    d.addEventListener('keydown', onKey, true);
    el.addEventListener('click', e => {
      const t = e.target;
      if (!t.closest('.tk-menu')) closeMenus();
      const act = t.closest('[data-act]'); if (act) {
        const a = act.dataset.act, b = board(), k = b && b.cards[S.card];
        if (a === 'close') close(); else if (a === 'closecard') closeCard(); else if (a === 'bmenu') boardMenu(act); else if (a === 'clearf') { S.f = { q: '', user: '', label: '', due: '', archived: false }; render(); }
        else if (a === 'labels') labelsDialog(); else if (k && a === 'archive') { op({ k: 'cardArchive', id: k.id, on: !k.archived }); closeCard(); }
        else if (k && a === 'del') { if (confirm('Karte „' + k.title + '“ endgültig löschen?')) { op({ k: 'cardDel', id: k.id }); closeCard(); } }
        else if (k && a === 'nodue') op({ k: 'cardUpd', id: k.id, p: { due: '' } });
        return;
      }
      const v = t.closest('[data-view]'); if (v) { S.view = v.dataset.view; closeCard(); render(); if (S.view === 'mine') send({ type: 'tmine' }); return; }
      const cm = t.closest('[data-colmenu]'); if (cm) { e.stopPropagation(); colMenu(cm, cm.dataset.colmenu); return; }
      const mc = t.closest('[data-mcard]'); if (mc) { S.view = 'board'; open(mc.dataset.mroom, mc.dataset.mcard); return; }
      const cd = t.closest('[data-card]'); if (cd && !t.closest('.tk-sheet')) { if (suppress) return; openCard(cd.dataset.card); return; }
      // Kartenblatt
      const b = board(), k = b && b.cards[S.card]; if (!k) return;
      const as = t.closest('[data-assign]'); if (as) { const id = as.dataset.assign; op({ k: 'cardUpd', id: k.id, p: { assignees: k.assignees.includes(id) ? k.assignees.filter(x => x !== id) : [...k.assignees, id] } }); return; }
      const lb = t.closest('[data-label]'); if (lb) { const id = lb.dataset.label; op({ k: 'cardUpd', id: k.id, p: { labels: k.labels.includes(id) ? k.labels.filter(x => x !== id) : [...k.labels, id] } }); return; }
      const cdl = t.closest('[data-cldel]'); if (cdl) { op({ k: 'clDel', card: k.id, id: cdl.dataset.cldel }); return; }
      const mdl = t.closest('[data-cmdel]'); if (mdl) { op({ k: 'cmDel', card: k.id, id: mdl.dataset.cmdel }); return; }
      if (t.classList.contains('tk-sheet-wrap') && t === $('.tk-sheet-wrap')) closeCard();
    });
    el.addEventListener('change', e => {
      const t = e.target, b = board(); if (t.dataset.bsel !== undefined) { S.cur = t.value; closeCard(); render(); return; }
      if (t.dataset.f) { S.f[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; render(); return; }
      if (t.dataset.coltitle) { op({ k: 'colUpd', id: t.dataset.coltitle, title: t.value }); return; }
      const k = b && b.cards[S.card]; if (!k) return;
      if (t.dataset.fld === 'title') { if (t.value.trim()) op({ k: 'cardUpd', id: k.id, p: { title: t.value } }); else t.value = k.title; }
      else if (t.dataset.fld === 'desc') op({ k: 'cardUpd', id: k.id, p: { desc: t.value } });
      else if (t.dataset.fld === 'due') op({ k: 'cardUpd', id: k.id, p: { due: t.value } });
      else if (t.dataset.fld === 'prio') op({ k: 'cardUpd', id: k.id, p: { prio: +t.value } });
      else if (t.dataset.fld === 'repeat') op({ k: 'cardUpd', id: k.id, p: { repeat: t.value } });
      else if (t.dataset.fld === 'col') op({ k: 'cardMove', id: k.id, col: t.value, before: null });
      else if (t.dataset.cl) op({ k: 'clToggle', card: k.id, id: t.dataset.cl, done: t.checked });
      else if (t.dataset.clt) { if (t.value.trim()) op({ k: 'clUpd', card: k.id, id: t.dataset.clt, text: t.value }); }
    });
    el.addEventListener('input', e => { if (e.target.classList.contains('tk-q')) { clearTimeout(bind.qt); const v = e.target.value; bind.qt = setTimeout(() => { S.f.q = v; const pos = v.length; render(true); const q = $('.tk-q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 220); } });
    el.addEventListener('submit', e => {
      e.preventDefault(); const f = e.target, i = f.querySelector('input'), v = i && i.value.trim(); if (!v) return; const b = board(), k = b && b.cards[S.card];
      if (f.dataset.add) op({ k: 'cardAdd', col: f.dataset.add, title: v }); else if (f.hasAttribute('data-newcol')) op({ k: 'colAdd', title: v });
      else if (k && f.hasAttribute('data-cladd')) op({ k: 'clAdd', card: k.id, text: v }); else if (k && f.hasAttribute('data-cmadd')) op({ k: 'cmAdd', card: k.id, text: v });
      i.value = ''; if (f.dataset.add) setTimeout(() => { const n = el && el.querySelector(`[data-add="${f.dataset.add}"] input`); n && n.focus(); }, 60);
    });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('tk-card') || (e.key === 'Enter' && e.target.dataset && e.target.dataset.card)) { openCard(e.target.dataset.card); } if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('tk-ct')) e.target.blur(); });
    el.addEventListener('pointerdown', dragStart);
  }

  // ---------------- Ziehen und Ablegen ----------------
  function dragStart(e) {
    const card = e.target.closest('.tk-card'); if (!card || e.button > 0 || e.target.closest('input,button,a')) return; if (!board() || S.f.archived) return;
    const st = { id: card.dataset.card, el: card, x: e.clientX, y: e.clientY, pid: e.pointerId, touch: e.pointerType === 'touch', active: false, moved: false, timer: null };
    dragging = st;
    if (st.touch) st.timer = setTimeout(() => begin(st), 260);
    d.addEventListener('pointermove', dragMove); d.addEventListener('pointerup', dragEnd); d.addEventListener('pointercancel', dragCancel);
  }
  function begin(st) {
    if (dragging !== st || st.active) return; st.active = true; st.moved = true; const r = st.el.getBoundingClientRect();
    st.ghost = st.el.cloneNode(true); st.ghost.classList.add('tk-ghost'); st.ghost.style.width = r.width + 'px'; st.ghost.style.left = r.left + 'px'; st.ghost.style.top = r.top + 'px'; st.dx = st.x - r.left; st.dy = st.y - r.top;
    d.body.append(st.ghost); st.el.classList.add('tk-src'); d.body.classList.add('tk-dragging'); st.ph = d.createElement('div'); st.ph.className = 'tk-ph'; st.ph.style.height = r.height + 'px'; try { navigator.vibrate && navigator.vibrate(12); } catch {}
  }
  function dragMove(e) {
    const st = dragging; if (!st || e.pointerId !== st.pid) return;
    if (!st.active) { const mv = Math.hypot(e.clientX - st.x, e.clientY - st.y); if (st.touch) { if (mv > 9) { clearTimeout(st.timer); cleanup(); } return; } if (mv < 6) return; begin(st); }
    e.preventDefault(); st.ghost.style.left = e.clientX - st.dx + 'px'; st.ghost.style.top = e.clientY - st.dy + 'px';
    const cols = $('.tk-cols'); if (cols) { const r = cols.getBoundingClientRect(); if (e.clientX > r.right - 56) cols.scrollLeft += 18; else if (e.clientX < r.left + 56) cols.scrollLeft -= 18; }
    st.ghost.style.pointerEvents = 'none'; const under = d.elementFromPoint(e.clientX, e.clientY); const list = under && under.closest('.tk-list');
    if (list) { const items = [...list.querySelectorAll('.tk-card:not(.tk-src)')]; let before = null; for (const it of items) { const r = it.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { before = it; break; } } list.insertBefore(st.ph, before); st.col = list.dataset.list; st.before = before ? before.dataset.card : null; const lr = list.getBoundingClientRect(); if (e.clientY > lr.bottom - 40) list.scrollTop += 14; else if (e.clientY < lr.top + 40) list.scrollTop -= 14; }
  }
  let suppress = false;
  function dragEnd(e) {
    const st = dragging; if (!st || e.pointerId !== st.pid) return; clearTimeout(st.timer);
    if (st.active && st.col) op({ k: 'cardMove', id: st.id, col: st.col, before: st.before });
    const was = st.active; cleanup(); if (was) { suppress = true; setTimeout(() => { suppress = false; }, 120); }
  }
  function dragCancel() { cleanup(); }
  function cleanup() {
    const st = dragging; d.removeEventListener('pointermove', dragMove); d.removeEventListener('pointerup', dragEnd); d.removeEventListener('pointercancel', dragCancel);
    if (st) { if (st.ghost) st.ghost.remove(); if (st.el) st.el.classList.remove('tk-src'); if (st.ph) st.ph.remove(); }
    dragging = null; d.body.classList.remove('tk-dragging'); if (st && st.active) render(true);
  }
  d.addEventListener('touchmove', e => { if (dragging && dragging.active) e.preventDefault(); }, { passive: false });

  // ---------------- Einbindung ----------------
  function wire() {
    g.OCTasks = { open, close, handle, state: S, cached: roomId => S.cache[roomId] || null, request: roomId => send({ type: 'tget', roomId }) };
    const prev = g.extrasEvent; g.extrasEvent = function (m) { if (handle(m)) return true; return prev ? prev.apply(this, arguments) : false; };
    g.openBoard = function () { open(typeof activeRoom !== 'undefined' ? activeRoom : null); };
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', wire); else wire();
})(window);
