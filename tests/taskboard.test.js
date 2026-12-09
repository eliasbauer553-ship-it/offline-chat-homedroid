'use strict';
// Aufgaben-Board 2.0: Operationen, Rechte, Benachrichtigungen, Erinnerung, Übernahme des alten Boards.
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../public/taskboard-ops.js'), create = require('../taskboard.js');

const users = [{ id: 'u1', username: 'anna', displayName: 'Anna', role: 'admin' }, { id: 'u2', username: 'ben', displayName: 'Ben' }, { id: 'u3', username: 'cem', displayName: 'Cem', muted: true }, { id: 'u4', username: 'fremd', displayName: 'Fremd' }];
const db = { boards: {}, tasks: {}, users };
const access = { r1: new Set(['u1', 'u2', 'u3']), r2: new Set(['u1']) };
const sent = [], pushes = [], bcasts = [];
const tb = create({ getDb: () => db, saveDb() {}, broadcast: (p, r) => bcasts.push([r, p]), toUser: (u, o) => sent.push([u, o]), canAccess: (u, r) => !!(access[r] && access[r].has(u)), pushToUser: async (u, o) => { pushes.push([u, o]); }, userById: id => users.find(u => u.id === id), roomName: id => 'Raum ' + id, isManager: (u, r) => u === 'u1' });
const sock = () => { const out = []; return { out, send: s => out.push(JSON.parse(s)) }; };
const me = id => users.find(u => u.id === id);
const run = (u, msg) => { const ws = sock(); tb.wsHandle(ws, me(u), msg); return ws.out; };

test('Ops: Karte anlegen, ändern, verschieben, Position, Checkliste, Kommentare', () => {
  const b = T.newBoard('X', 'u1', 'kanban'), [c1, c2, c3] = b.cols, ctx = { userId: 'u1', now: 1000 };
  const a = T.apply(b, { k: 'cardAdd', col: c1.id, title: ' Eins ' }, ctx), z = T.apply(b, { k: 'cardAdd', col: c1.id, title: 'Zwei' }, ctx), y = T.apply(b, { k: 'cardAdd', col: c1.id, title: 'Drei', before: z.id }, ctx);
  assert.deepEqual(T.colCards(b, c1.id).map(k => k.title), ['Eins', 'Drei', 'Zwei']);
  assert.equal(T.apply(b, { k: 'cardAdd', col: 'nix', title: 'x' }, ctx), null); assert.equal(T.apply(b, { k: 'cardAdd', col: c1.id, title: '  ' }, ctx), null);
  T.apply(b, { k: 'cardUpd', id: a.id, p: { desc: 'Text', due: '2026-12-24', prio: 9, labels: [b.labels[0].id, 'unbekannt'], assignees: ['u2', 'u2'], evil: 1 } }, ctx);
  const k = b.cards[a.id]; assert.equal(k.due, '2026-12-24'); assert.equal(k.prio, 0); assert.deepEqual(k.labels, [b.labels[0].id]); assert.deepEqual(k.assignees, ['u2']); assert.equal(k.evil, undefined);
  assert.equal(T.apply(b, { k: 'cardUpd', id: a.id, p: { due: '2026-02-31' } }, ctx), null);                // ungültiges Datum: keine Änderung
  T.apply(b, { k: 'cardMove', id: a.id, col: c3.id }, ctx); assert.ok(b.cards[a.id].doneAt, 'letzte Spalte = erledigt'); T.apply(b, { k: 'cardMove', id: a.id, col: c2.id, before: null }, ctx); assert.equal(b.cards[a.id].doneAt, 0);
  const l = T.apply(b, { k: 'clAdd', card: a.id, text: 'Teil 1' }, ctx); T.apply(b, { k: 'clAdd', card: a.id, text: 'Teil 2' }, ctx); T.apply(b, { k: 'clToggle', card: a.id, id: l.id, done: true }, ctx);
  assert.deepEqual(T.progress(b.cards[a.id]), { total: 2, done: 1 });
  const cm = T.apply(b, { k: 'cmAdd', card: a.id, text: 'Hallo @ben' }, ctx); assert.equal(b.cards[a.id].comments[0].by, 'u1');
  assert.equal(T.apply(b, { k: 'cmDel', card: a.id, id: cm.id }, { userId: 'u2' }), null); assert.ok(T.apply(b, { k: 'cmDel', card: a.id, id: cm.id }, { userId: 'u2', manager: true }));
  assert.ok(T.apply(b, { k: 'colDel', id: c2.id, to: c1.id }, ctx)); assert.equal(b.cards[a.id].col, c1.id, 'Karten wandern in die Zielspalte');
  assert.equal(T.apply(b, { k: 'colDel', id: b.cols[0].id }, ctx) && b.cols.length, 1); assert.equal(T.apply(b, { k: 'colDel', id: b.cols[0].id }, ctx), null, 'letzte Spalte bleibt');
});
test('Ops: dieselben Operationen ergeben auf Server und Client denselben Stand', () => {
  const sv = T.newBoard('X', 'u1', 'kanban'), cl = JSON.parse(JSON.stringify(sv)); const ctx = { userId: 'u1', now: 5000 };
  const ops = [{ k: 'cardAdd', col: sv.cols[0].id, title: 'A' }, { k: 'cardAdd', col: sv.cols[0].id, title: 'B' }];
  const outs = ops.map(o => T.apply(sv, o, ctx));
  outs.push(T.apply(sv, { k: 'cardMove', id: outs[0].id, col: sv.cols[1].id }, ctx), T.apply(sv, { k: 'cmAdd', card: outs[1].id, text: 'x' }, ctx), T.apply(sv, { k: 'lbAdd', name: 'Neu' }, ctx), T.apply(sv, { k: 'colMove', id: sv.cols[2].id, before: sv.cols[0].id }, ctx));
  for (const o of outs) T.apply(cl, o, { trusted: true, now: o.at || 5000 });
  assert.deepEqual(cl.cols, sv.cols); assert.deepEqual(cl.labels, sv.labels); assert.deepEqual(Object.keys(cl.cards).sort(), Object.keys(sv.cards).sort());
  for (const id of Object.keys(sv.cards)) assert.deepEqual(cl.cards[id], sv.cards[id]);
});
test('Server: erstes Öffnen legt ein Board an, altes Board wird übernommen', () => {
  const r = run('u1', { type: 'tget', roomId: 'r1' }); assert.equal(r[0].type, 'tasks'); assert.equal(r[0].boards.length, 1); assert.equal(r[0].boards[0].cols.length, 3);
  db.boards.r2 = [{ id: 'cola1234', title: 'Offen', cards: [{ id: 'kard1234', text: 'Alte Karte', by: 'Anna' }] }, { id: 'colb1234', title: 'Fertig', cards: [] }];
  const r2 = run('u1', { type: 'tget', roomId: 'r2' }).at(0).boards[0]; assert.equal(Object.values(r2.cards)[0].title, 'Alte Karte'); assert.equal(r2.cols[0].title, 'Offen');
  assert.ok(db.boards.r2[0].cards.length, 'altes Board bleibt unverändert erhalten');
});
test('Server: Rechte (kein Zugriff, stumm) und Weiterleitung an alle', () => {
  assert.deepEqual(run('u4', { type: 'tget', roomId: 'r1' }), []); const b = run('u1', { type: 'tget', roomId: 'r1' })[0].boards[0];
  bcasts.length = 0; run('u3', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardAdd', col: b.cols[0].id, title: 'stumm' } }); assert.equal(bcasts.length, 0);
  run('u4', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardAdd', col: b.cols[0].id, title: 'fremd' } }); assert.equal(bcasts.length, 0);
  run('u2', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardAdd', col: b.cols[0].id, title: 'Ben schreibt' } }); assert.equal(bcasts.length, 1); assert.equal(bcasts[0][1].type, 'top'); assert.equal(bcasts[0][1].op.by, 'u2');
});
test('Server: Zuweisen und Erwähnen benachrichtigt, Fremde nicht', async () => {
  const b = db.tasks.r1.boards[0], id = Object.values(b.cards)[0].id; sent.length = 0; pushes.length = 0;
  run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardUpd', id, p: { assignees: ['u2', 'u4'] } } });
  assert.deepEqual(sent.map(s => s[0]), ['u2'], 'nur Ben (u4 hat keinen Zugriff)'); assert.match(sent[0][1].text, /Anna hat dir die Aufgabe/); await Promise.resolve(); assert.equal(pushes.length, 1);
  sent.length = 0; run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardUpd', id, p: { assignees: ['u2'] } } }); assert.equal(sent.length, 0, 'keine doppelte Meldung');
  run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cmAdd', card: id, text: 'Schau mal @ben und @fremd' } }); assert.ok(sent.some(s => s[0] === 'u2' && /erwähnt/.test(s[1].text))); assert.ok(!sent.some(s => s[0] === 'u4'));
});
test('Server: Boards anlegen, kopieren, löschen (Rechte), Meine Aufgaben, Fälligkeit', () => {
  bcasts.length = 0; run('u2', { type: 'tboardNew', roomId: 'r1', name: 'Planung', template: 'planung' }); const boards = db.tasks.r1.boards; assert.equal(boards.length, 2); assert.equal(boards[1].cols.length, 5);
  run('u2', { type: 'tboardDup', roomId: 'r1', board: boards[1].id }); assert.equal(boards.length, 3);
  sent.length = 0; run('u3', { type: 'tboardDel', roomId: 'r1', board: boards[1].id }); assert.equal(boards.length, 3, 'stumm: nichts');
  const bd = boards[0]; const id = Object.values(bd.cards)[0].id; run('u1', { type: 'top', roomId: 'r1', board: bd.id, op: { k: 'cardUpd', id, p: { due: '2020-01-01' } } });
  const mine = run('u2', { type: 'tmine' })[0].list; assert.ok(mine.length >= 1 && mine[0].title && mine[0].room === 'Raum r1'); assert.deepEqual(run('u4', { type: 'tmine' })[0].list, []);
  assert.ok(tb.dueCards('u1').some(c => c.card === id && c.due === '2020-01-01')); assert.ok(!tb.dueCards('u4').length);
  sent.length = 0; tb.tick(); const h = new Date().getHours(); if (h >= 8) { assert.ok(sent.some(s => /Überfällig/.test(s[1].text)), 'überfällig gemeldet'); const n = sent.length; tb.tick(); assert.equal(sent.length, n, 'nur einmal pro Tag'); }
  run('u1', { type: 'tboardDel', roomId: 'r1', board: boards[2].id }); assert.equal(db.tasks.r1.boards.length, 2);
});

test('Server: wiederkehrende Karte erzeugt beim ersten Erledigen genau eine Folgekart', () => {
  const b = db.tasks.r1.boards[0], first = b.cols[0], done = b.cols[b.cols.length - 1];
  const before = Object.keys(b.cards).length;
  run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardAdd', col: first.id, title: 'Wöchentlicher Check', p: { due: '2026-12-01', repeat: 'weekly' } } });
  const card = Object.values(b.cards).find(x => x.title === 'Wöchentlicher Check' && x.col === first.id);
  run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardMove', id: card.id, col: done.id } });
  const copies = Object.values(b.cards).filter(x => x.title === 'Wöchentlicher Check');
  assert.equal(copies.length, 2); assert.equal(copies.find(x => x.id !== card.id).due, '2026-12-08');
  run('u1', { type: 'top', roomId: 'r1', board: b.id, op: { k: 'cardMove', id: card.id, col: done.id } });
  assert.equal(Object.values(b.cards).filter(x => x.title === 'Wöchentlicher Check').length, 2, 'bereits erledigte Karte dupliziert nicht erneut');
  assert.ok(Object.keys(b.cards).length >= before + 2);
});
