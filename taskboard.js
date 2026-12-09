'use strict';
// Aufgaben-Board 2.0 (7.8): mehrere Boards pro Kanal, Karten mit Inhalt, Operationen statt Gesamtstand (kein Überschreiben),
// Benachrichtigungen bei Zuweisung und Erwähnung, Erinnerung am Fälligkeitstag, „Meine Aufgaben“ über alle Kanäle.
const T = require('./public/taskboard-ops.js');

module.exports = function createTaskboard({ getDb, saveDb, broadcast, toUser, canAccess, pushToUser, isManager, userById, roomName }) {
  const db = () => getDb();
  const rate = new Map();
  const rateOk = uid => { const now = Date.now(), r = rate.get(uid) || { n: 0, t: now }; if (now - r.t > 10000) { r.n = 0; r.t = now; } r.n++; rate.set(uid, r); return r.n <= 150; };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function room(roomId) {
    const d = db(); d.tasks = d.tasks || {};
    let r = d.tasks[roomId];
    if (!r) {
      const legacy = d.boards && d.boards[roomId], has = Array.isArray(legacy) && legacy.some(c => c.cards && c.cards.length);
      r = d.tasks[roomId] = { boards: [has ? T.fromLegacy(legacy) : T.newBoard('Aufgaben', '', 'kanban')] };
      saveDb();
    }
    return r;
  }
  const find = (roomId, boardId) => room(roomId).boards.find(b => b.id === boardId);
  const view = b => b;     // Klartext, kein Geheimnis: wer Zugriff auf den Kanal hat, sieht das Board

  function notifyAssigned(me, roomId, board, card, added) {
    for (const uid of added) {
      if (uid === me.id || !userById(uid) || !canAccess(uid, roomId)) continue;
      const text = me.displayName + ' hat dir die Aufgabe „' + card.title.slice(0, 60) + '“ zugewiesen';
      toUser(uid, { type: 'notice', text });
      Promise.resolve(pushToUser && pushToUser(uid, { title: 'Neue Aufgabe', body: text, roomId, url: '/?room=' + encodeURIComponent(roomId) })).catch(() => {});
    }
  }
  function notifyMentions(me, roomId, card, text) {
    const names = new Set((String(text).match(/@([A-Za-z0-9_.-]{2,32})/g) || []).map(s => s.slice(1).toLowerCase()));
    if (!names.size) return;
    for (const u of db().users) if (names.has(String(u.username).toLowerCase()) && u.id !== me.id && canAccess(u.id, roomId)) {
      const t = me.displayName + ' hat dich bei „' + card.title.slice(0, 50) + '“ erwähnt';
      toUser(u.id, { type: 'notice', text: t }); Promise.resolve(pushToUser && pushToUser(u.id, { title: 'Aufgabe: Erwähnung', body: t, roomId, url: '/?room=' + encodeURIComponent(roomId) })).catch(() => {});
    }
  }

  function wsHandle(ws, me, b) {
    const t = b.type; if (typeof t !== 'string' || t[0] !== 't' || !['tget', 'tmine', 'tboardNew', 'tboardDel', 'tboardDup', 'top'].includes(t)) return false;
    const send = o => { try { ws.send(JSON.stringify(o)); } catch {} };
    const roomId = String(b.roomId || '');
    if (t === 'tmine') { send({ type: 'tmine', list: mine(me.id) }); return true; }
    if (!roomId || !canAccess(me.id, roomId)) return true;
    if (!rateOk(me.id)) return true;
    if (t === 'tget') { send({ type: 'tasks', roomId, boards: room(roomId).boards.map(view) }); return true; }
    if (me.muted) return true;
    const r = room(roomId);
    if (t === 'tboardNew') {
      if (r.boards.length >= T.LIM.boards) { send({ type: 'notice', text: 'Maximal ' + T.LIM.boards + ' Boards pro Kanal.' }); return true; }
      const nb = T.newBoard(b.name, me.id, String(b.template || '')); r.boards.push(nb); saveDb(); broadcast({ type: 'tboards', roomId, boards: r.boards.map(view), focus: nb.id, by: me.id }, roomId); return true;
    }
    if (t === 'tboardDup') {
      const src = r.boards.find(x => x.id === b.board); if (!src || r.boards.length >= T.LIM.boards) return true;
      const copy = JSON.parse(JSON.stringify(src)); copy.id = T.rid(); copy.name = (src.name + ' (Kopie)').slice(0, T.LIM.name); copy.createdAt = Date.now(); copy.createdBy = me.id;
      r.boards.push(copy); saveDb(); broadcast({ type: 'tboards', roomId, boards: r.boards.map(view), focus: copy.id, by: me.id }, roomId); return true;
    }
    if (t === 'tboardDel') {
      const bd = r.boards.find(x => x.id === b.board); if (!bd) return true;
      if (bd.createdBy && bd.createdBy !== me.id && me.role !== 'admin' && !isManager(me.id, roomId)) { send({ type: 'notice', text: 'Nur der Ersteller oder Moderatoren können das Board löschen.' }); return true; }
      r.boards = r.boards.filter(x => x !== bd); if (!r.boards.length) r.boards.push(T.newBoard('Aufgaben', me.id, 'kanban'));
      saveDb(); broadcast({ type: 'tboards', roomId, boards: r.boards.map(view), by: me.id }, roomId); return true;
    }
    if (t === 'top') {
      const bd = r.boards.find(x => x.id === b.board); const op = b.op; if (!bd || !op || typeof op.k !== 'string') return true;
      if (op.k === 'cardUpd' && op.p && Array.isArray(op.p.assignees)) op.p = { ...op.p, assignees: op.p.assignees.filter(u => userById(u) && canAccess(u, roomId)) };
      if (op.k === 'cardAdd' && op.p && Array.isArray(op.p.assignees)) op.p = { ...op.p, assignees: op.p.assignees.filter(u => userById(u) && canAccess(u, roomId)) };
      const before = op.k === 'cardUpd' && bd.cards[op.id] ? bd.cards[op.id].assignees.slice() : [];
      const wasDone = op.k === 'cardMove' && bd.cards[op.id] && !!bd.cards[op.id].doneAt;
      const out = T.apply(bd, op, { userId: me.id, now: Date.now(), manager: isManager(me.id, roomId) });
      if (!out) return true;
      const card = bd.cards[out.card || out.id];
      saveDb(); broadcast({ type: 'top', roomId, board: bd.id, op: out, by: me.id }, roomId);
      if(out.k==='cardMove'&&card&&card.doneAt&&!wasDone&&['daily','weekly'].includes(card.repeat)){
        const step=card.repeat==='daily'?1:7, base=card.due||today(), next=T.addDays(base,step), first=bd.cols[0];
        const follow=T.apply(bd,{k:'cardAdd',col:first.id,title:card.title,p:{desc:card.desc,due:next,prio:card.prio,repeat:card.repeat,labels:card.labels,assignees:card.assignees}},{userId:me.id,now:Date.now(),manager:isManager(me.id,roomId)});
        if(follow){saveDb();broadcast({type:'top',roomId,board:bd.id,op:follow,by:me.id},roomId);notifyAssigned(me,roomId,bd,bd.cards[follow.id],follow.p?.assignees||[]);}
      }
      if (out.k === 'cardUpd' && out.p.assignees) notifyAssigned(me, roomId, bd, card, out.p.assignees.filter(u => !before.includes(u)));
      if (out.k === 'cardAdd' && out.p && out.p.assignees) notifyAssigned(me, roomId, bd, card, out.p.assignees);
      if (out.k === 'cmAdd') { notifyMentions(me, roomId, card, out.text); if (card.createdBy && card.createdBy !== me.id && canAccess(card.createdBy, roomId) && !(card.assignees || []).includes(card.createdBy)) toUser(card.createdBy, { type: 'notice', text: me.displayName + ' hat „' + card.title.slice(0, 50) + '“ kommentiert' }); }
      return true;
    }
    return false;
  }

  function mine(uid) {
    const out = [], d = db();
    for (const rid of Object.keys(d.tasks || {})) {
      if (!canAccess(uid, rid)) continue;
      for (const bd of d.tasks[rid].boards) for (const k of Object.values(bd.cards)) {
        if (k.archived || k.doneAt || !(k.assignees || []).includes(uid)) continue;
        const c = bd.cols.find(x => x.id === k.col);
        out.push({ roomId: rid, room: roomName(rid), board: bd.id, boardName: bd.name, card: k.id, title: k.title, due: k.due, prio: k.prio, col: c ? c.title : '', labels: k.labels.map(id => bd.labels.find(l => l.id === id)).filter(Boolean) });
      }
    }
    return out.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.prio - a.prio).slice(0, 300);
  }
  // Fällige Karten (für den Kalender): { roomId, board, card, title, due, done, assignees }
  function dueCards(uid) {
    const out = [], d = db();
    for (const rid of Object.keys(d.tasks || {})) {
      if (!canAccess(uid, rid)) continue;
      for (const bd of d.tasks[rid].boards) for (const k of Object.values(bd.cards)) if (k.due && !k.archived) out.push({ roomId: rid, room: roomName(rid), board: bd.id, card: k.id, title: k.title, due: k.due, done: !!k.doneAt, mine: (k.assignees || []).includes(uid) });
    }
    return out.slice(0, 1500);
  }
  // Erinnerung am Fälligkeitstag (ab 8 Uhr, einmal pro Karte und Tag)
  function tick() {
    const now = new Date(); if (now.getHours() < 8) return; const td = today(); let changed = false;
    for (const rid of Object.keys(db().tasks || {})) for (const bd of db().tasks[rid].boards) for (const k of Object.values(bd.cards)) {
      if (!k.due || k.due > td || k.archived || k.doneAt || k.rem === td) continue;
      const who = (k.assignees && k.assignees.length ? k.assignees : [k.createdBy]).filter(u => u && userById(u) && canAccess(u, rid)); k.rem = td; changed = true;
      const late = k.due < td, text = (late ? 'Überfällig: ' : 'Heute fällig: ') + k.title.slice(0, 80);
      for (const u of who) { toUser(u, { type: 'notice', text }); Promise.resolve(pushToUser && pushToUser(u, { title: late ? 'Aufgabe überfällig' : 'Aufgabe fällig', body: text, roomId: rid, url: '/?room=' + encodeURIComponent(rid) })).catch(() => {}); }
    }
    if (changed) saveDb();
  }
  const timer = setInterval(() => { try { tick(); } catch (e) { console.error('Aufgaben-Erinnerung:', e.message); } }, 5 * 60 * 1000); if (timer.unref) timer.unref();
  return { wsHandle, mine, dueCards, tick, room };
};
