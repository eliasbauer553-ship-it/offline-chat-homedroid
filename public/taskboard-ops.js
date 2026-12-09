/* Aufgaben-Board 2.0: Datenmodell und Operationen (läuft im Server und im Browser, damit beide immer denselben Stand berechnen).
   Board: { id, name, cols:[{id,title,color,limit}], cards:{id:Card}, labels:[{id,name,color}], createdAt, createdBy }
   Card:  { id, col, pos, title, desc, due('YYYY-MM-DD'|''), prio(0-3), labels:[id], assignees:[userId], checklist:[{id,text,done}],
            comments:[{id,by,at,text}], createdAt, createdBy, updatedAt, doneAt, archived }
   Der Server prüft und ergänzt jede Operation (Ids, Zeit, Position) und schickt sie ausgeführt an alle. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TaskOps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LIM = { cols: 12, cards: 600, labels: 16, checklist: 60, comments: 120, assignees: 12, title: 200, desc: 4000, text: 300, name: 40, boards: 12 };
  const ID = /^[A-Za-z0-9_-]{6,40}$/, DATE = /^\d{4}-\d{2}-\d{2}$/, COLOR = /^#[0-9a-fA-F]{6}$/;
  const PALETTE = ['#e5484d', '#f59e0b', '#30a46c', '#3e63dd', '#8e4ec6', '#12a594', '#d6409f', '#6b7280'];
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const isId = v => typeof v === 'string' && ID.test(v);
  const rid = () => { const c = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; let s = ''; const g = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(12)) : Array.from({ length: 12 }, () => Math.floor(Math.random() * 256)); for (const b of g) s += c[b % c.length]; return s; };
  const validDate = s => { if (!DATE.test(s)) return false; const d = new Date(s + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };

  function newBoard(name, who, template) {
    const col = (t, color) => ({ id: rid(), title: t, color: color || '', limit: 0 });
    const tpl = { kanban: ['Offen', 'In Arbeit', 'Erledigt'], planung: ['Ideen', 'Geplant', 'In Arbeit', 'Prüfen', 'Fertig'], einkauf: ['Besorgen', 'Im Korb', 'Erledigt'], sprint: ['Backlog', 'Diese Woche', 'In Arbeit', 'Review', 'Fertig'] }[template] || ['Offen', 'In Arbeit', 'Erledigt'];
    return { id: rid(), name: str(name, LIM.name).trim() || 'Aufgaben', cols: tpl.map(t => col(t)), cards: {}, labels: [{ id: rid(), name: 'Wichtig', color: PALETTE[0] }, { id: rid(), name: 'Idee', color: PALETTE[3] }], createdAt: Date.now(), createdBy: who || '' };
  }
  const colCards = (b, colId, withArchived) => Object.values(b.cards).filter(c => c.col === colId && (withArchived || !c.archived)).sort((x, y) => x.pos - y.pos);
  const lastCol = b => b.cols[b.cols.length - 1];
  function posFor(b, colId, beforeId, ignoreId) {
    const list = colCards(b, colId, true).filter(c => c.id !== ignoreId);
    if (!list.length) return 1024;
    let bi = beforeId ? list.findIndex(c => c.id === beforeId) : -1;
    if (bi < 0) return list[list.length - 1].pos + 1024;
    const next = list[bi].pos, prev = bi > 0 ? list[bi - 1].pos : next - 2048;
    return (prev + next) / 2;
  }
  function renormalize(b, colId) { colCards(b, colId, true).forEach((c, i) => { c.pos = (i + 1) * 1024; }); }

  function cleanPatch(p, board) {
    const o = {}; if (!p || typeof p !== 'object') return o;
    if ('title' in p) { const t = str(p.title, LIM.title).trim(); if (t) o.title = t; }
    if ('desc' in p) o.desc = str(p.desc, LIM.desc);
    if ('due' in p) { if (p.due === '' || p.due === null) o.due = ''; else if (validDate(String(p.due))) o.due = String(p.due); }     // ungültiges Datum wird ignoriert, nicht gelöscht
    if ('prio' in p) { const n = Number(p.prio); o.prio = Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0; }
    if ('repeat' in p) o.repeat = ['none', 'daily', 'weekly'].includes(p.repeat) ? p.repeat : 'none';
    if ('labels' in p && Array.isArray(p.labels)) { const ok = new Set(board.labels.map(l => l.id)); o.labels = [...new Set(p.labels.filter(x => ok.has(x)))].slice(0, LIM.labels); }
    if ('assignees' in p && Array.isArray(p.assignees)) o.assignees = [...new Set(p.assignees.filter(isIdLike))].slice(0, LIM.assignees);
    return o;
  }
  const isIdLike = v => typeof v === 'string' && v.length > 0 && v.length <= 64;

  // Operation ausführen. ctx: { userId, now, trusted (Server hat die Operation schon ergänzt), canAssign(userId) }
  function apply(b, op, ctx) {
    ctx = ctx || {}; const now = ctx.now || Date.now(), trusted = !!ctx.trusted;
    if (!op || typeof op !== 'object') return null;
    const col = id => b.cols.find(c => c.id === id), card = id => b.cards[id];
    const touch = c => { c.updatedAt = now; };
    switch (op.k) {
      case 'colAdd': { if (b.cols.length >= LIM.cols) return null; const id = trusted && isId(op.id) ? op.id : rid(); b.cols.push({ id, title: str(op.title, LIM.name).trim() || 'Neu', color: COLOR.test(op.color || '') ? op.color : '', limit: 0 }); return { k: 'colAdd', id, title: b.cols[b.cols.length - 1].title, color: b.cols[b.cols.length - 1].color }; }
      case 'colUpd': { const c = col(op.id); if (!c) return null; const out = { k: 'colUpd', id: c.id }; if ('title' in op) { c.title = str(op.title, LIM.name).trim() || c.title; out.title = c.title; } if ('color' in op) { c.color = COLOR.test(op.color || '') ? op.color : ''; out.color = c.color; } if ('limit' in op) { const n = Math.max(0, Math.min(99, parseInt(op.limit, 10) || 0)); c.limit = n; out.limit = n; } return out; }
      case 'colMove': { const i = b.cols.findIndex(c => c.id === op.id); if (i < 0) return null; const [c] = b.cols.splice(i, 1); let j = op.before ? b.cols.findIndex(x => x.id === op.before) : -1; if (j < 0) j = b.cols.length; b.cols.splice(j, 0, c); return { k: 'colMove', id: c.id, before: op.before && j < b.cols.length - 1 ? b.cols[j + 1].id : null }; }
      case 'colDel': {
        if (b.cols.length < 2) return null; const c = col(op.id); if (!c) return null; const to = col(op.to) && op.to !== c.id ? op.to : b.cols.find(x => x.id !== c.id).id;
        for (const k of colCards(b, c.id, true)) { k.col = to; k.pos = posFor(b, to, null, k.id); touch(k); }
        b.cols = b.cols.filter(x => x.id !== c.id); return { k: 'colDel', id: c.id, to };
      }
      case 'cardAdd': {
        const c = col(op.col); if (!c || Object.keys(b.cards).length >= LIM.cards) return null; const title = str(op.title, LIM.title).trim(); if (!title) return null;
        const id = trusted && isId(op.id) ? op.id : rid();
        const k = { id, col: c.id, pos: trusted && typeof op.pos === 'number' ? op.pos : posFor(b, c.id, op.before), title, desc: '', due: '', prio: 0, repeat: 'none', labels: [], assignees: [], checklist: [], comments: [], createdAt: now, createdBy: ctx.userId || op.by || '', updatedAt: now, doneAt: c.id === lastCol(b).id ? now : 0, archived: false };
        Object.assign(k, cleanPatch(op.p, b)); b.cards[id] = k; return { k: 'cardAdd', id, col: c.id, pos: k.pos, title, p: op.p ? cleanPatch(op.p, b) : undefined, by: k.createdBy, at: now };
      }
      case 'cardUpd': { const k = card(op.id); if (!k) return null; const p = cleanPatch(op.p, b); if (!Object.keys(p).length) return null; Object.assign(k, p); touch(k); return { k: 'cardUpd', id: k.id, p, at: now }; }
      case 'cardMove': {
        const k = card(op.id), c = col(op.col); if (!k || !c) return null;
        let pos = trusted && typeof op.pos === 'number' ? op.pos : posFor(b, c.id, op.before, k.id);
        k.col = c.id; k.pos = pos; k.doneAt = c.id === lastCol(b).id ? (k.doneAt || now) : 0; touch(k);
        const near = colCards(b, c.id, true); const gap = near.some((x, i) => i && Math.abs(x.pos - near[i - 1].pos) < 1e-6);
        if (gap) { renormalize(b, c.id); pos = k.pos; }
        return { k: 'cardMove', id: k.id, col: c.id, pos, renorm: gap || undefined, at: now };
      }
      case 'cardDel': { if (!card(op.id)) return null; delete b.cards[op.id]; return { k: 'cardDel', id: op.id }; }
      case 'cardArchive': { const k = card(op.id); if (!k) return null; k.archived = !!op.on; touch(k); return { k: 'cardArchive', id: k.id, on: k.archived, at: now }; }
      case 'clAdd': { const k = card(op.card); if (!k || k.checklist.length >= LIM.checklist) return null; const text = str(op.text, LIM.text).trim(); if (!text) return null; const id = trusted && isId(op.id) ? op.id : rid(); k.checklist.push({ id, text, done: false }); touch(k); return { k: 'clAdd', card: k.id, id, text }; }
      case 'clToggle': { const k = card(op.card), it = k && k.checklist.find(x => x.id === op.id); if (!it) return null; it.done = !!op.done; touch(k); return { k: 'clToggle', card: k.id, id: it.id, done: it.done }; }
      case 'clUpd': { const k = card(op.card), it = k && k.checklist.find(x => x.id === op.id); if (!it) return null; const t = str(op.text, LIM.text).trim(); if (!t) return null; it.text = t; touch(k); return { k: 'clUpd', card: k.id, id: it.id, text: t }; }
      case 'clDel': { const k = card(op.card); if (!k) return null; const n = k.checklist.length; k.checklist = k.checklist.filter(x => x.id !== op.id); if (k.checklist.length === n) return null; touch(k); return { k: 'clDel', card: k.id, id: op.id }; }
      case 'cmAdd': { const k = card(op.card); if (!k || k.comments.length >= LIM.comments) return null; const text = str(op.text, 1000).trim(); if (!text) return null; const id = trusted && isId(op.id) ? op.id : rid(); const by = trusted ? str(op.by, 64) : (ctx.userId || ''); k.comments.push({ id, by, at: trusted ? Number(op.at) || now : now, text }); touch(k); return { k: 'cmAdd', card: k.id, id, by, at: k.comments[k.comments.length - 1].at, text }; }
      case 'cmDel': { const k = card(op.card); if (!k) return null; const cm = k.comments.find(x => x.id === op.id); if (!cm) return null; if (!trusted && cm.by !== ctx.userId && !ctx.manager) return null; k.comments = k.comments.filter(x => x.id !== op.id); touch(k); return { k: 'cmDel', card: k.id, id: op.id }; }
      case 'lbAdd': { if (b.labels.length >= LIM.labels) return null; const name = str(op.name, 24).trim(); if (!name) return null; const id = trusted && isId(op.id) ? op.id : rid(); const color = COLOR.test(op.color || '') ? op.color : PALETTE[b.labels.length % PALETTE.length]; b.labels.push({ id, name, color }); return { k: 'lbAdd', id, name, color }; }
      case 'lbUpd': { const l = b.labels.find(x => x.id === op.id); if (!l) return null; if ('name' in op) l.name = str(op.name, 24).trim() || l.name; if ('color' in op && COLOR.test(op.color || '')) l.color = op.color; return { k: 'lbUpd', id: l.id, name: l.name, color: l.color }; }
      case 'lbDel': { if (!b.labels.some(x => x.id === op.id)) return null; b.labels = b.labels.filter(x => x.id !== op.id); for (const k of Object.values(b.cards)) k.labels = k.labels.filter(x => x !== op.id); return { k: 'lbDel', id: op.id }; }
      case 'bRename': { const n = str(op.name, LIM.name).trim(); if (!n) return null; b.name = n; return { k: 'bRename', name: n }; }
    }
    return null;
  }
  // Aus dem alten Board (nur Text) übernehmen
  function fromLegacy(cols, nameOf) {
    const b = newBoard('Aufgaben', '', 'kanban'); b.cols = (cols || []).slice(0, LIM.cols).map(c => ({ id: isId(c.id) ? c.id : rid(), title: str(c.title, LIM.name) || 'Spalte', color: '', limit: 0 }));
    if (!b.cols.length) return newBoard('Aufgaben', '', 'kanban');
    b.cols.forEach((c, ci) => { (cols[ci].cards || []).slice(0, 200).forEach((k, i) => { const id = isId(k.id) ? k.id : rid(); b.cards[id] = { id, col: c.id, pos: (i + 1) * 1024, title: str(k.text, LIM.title) || '(ohne Titel)', desc: k.by ? 'Angelegt von ' + str(k.by, 40) + ' (altes Board).' : '', due: '', prio: 0, repeat: 'none', labels: [], assignees: [], checklist: [], comments: [], createdAt: Date.now(), createdBy: '', updatedAt: Date.now(), doneAt: ci === cols.length - 1 ? Date.now() : 0, archived: false }; }); });
    return b;
  }
  const progress = k => { const t = k.checklist.length, d = k.checklist.filter(x => x.done).length; return { total: t, done: d }; };
  const dueState = (k, today) => !k.due ? '' : k.doneAt ? 'done' : k.due < today ? 'late' : k.due === today ? 'today' : (k.due <= addDays(today, 2) ? 'soon' : 'later');
  function addDays(s, n) { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  return { LIM, PALETTE, newBoard, apply, fromLegacy, colCards, posFor, progress, dueState, addDays, validDate, rid, isId };
});
