'use strict';
// Komuboard: Server-Modul (Boards, Echtzeit-Operationen, Sperren, Bilder) ohne den restlichen Chat.
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const WebSocket = require('ws');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'komu-'));
const users = { a: { id: 'a', displayName: 'Anna', color: '#f00', role: 'admin' }, b: { id: 'b', displayName: 'Ben', color: '#0f0', role: 'user' }, c: { id: 'c', displayName: 'Cem', color: '#00f', role: 'user' } };
const komu = require('../komuboard')({
  DATA, currentUser: req => users[req.headers['x-user']] || null, userById: id => users[id],
  canAccess: (u, r) => r !== 'secret' || u === 'a' || u === 'b', announce: (r, t) => announced.push([r, t]), isAdmin: u => u.role === 'admin',
  getWb: r => (r === 'wbroom' ? WB : []), getWbBoard: r => migrated[r], setWbBoard: (r, b) => { migrated[r] = b; },
});
const announced = [], migrated = {};
const WB = [{ id: 'old-pen-1', t: 'pen', c: '#ffffff', w: 4, p: [10, 10, 60, 40, 120, 20] }, { t: 'marker', c: '#ffcc00', w: 12, p: [0, 0, 50, 0] }, { id: 'rect1234567', t: 'rect', c: '#ffffff', w: 2, x: 200, y: 100, x2: 80, y2: 50, fill: '#336699' }, { t: 'arrow', c: '#ff0000', w: 3, x: 0, y: 0, x2: 100, y2: 50 }, { t: 'text', c: '#ffffff', x: 5, y: 5, text: 'Hallo', fs: 30 }, { t: 'note', c: '#aaffaa', x: 300, y: 300, text: 'Notiz' }, { t: 'ellipse', c: '#00ff00', w: 2, x: 0, y: 0, x2: 40, y2: 40, fill: '' }, { t: 'pen', p: [1] }];
let server, base;
test.before(async () => {
  server = http.createServer((req, res) => { if (!komu.handle(req, res, new URL(req.url, 'http://x'))) { res.writeHead(404); res.end(); } });
  server.on('upgrade', (req, sock, head) => { const u = req.headers['x-user'] || new URL(req.url, 'http://x').searchParams.get('u'); komu.upgrade(req, sock, head, u); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = server.address().port;
});
test.after(() => { komu.flushAll(); server.close(); setTimeout(() => process.exit(0), 100); });
const api = (u, method, p, body, raw) => new Promise((res, rej) => {
  const req = http.request({ port: base, path: p, method, headers: { 'x-user': u, ...(raw ? {} : { 'content-type': 'application/json' }) } }, r => { const ch = []; r.on('data', c => ch.push(c)); r.on('end', () => { const b = Buffer.concat(ch); let j; try { j = JSON.parse(b); } catch {} res({ code: r.statusCode, j, b, h: r.headers }); }); });
  req.on('error', rej); req.end(raw ? body : body ? JSON.stringify(body) : undefined);
});
function client(u, board) {
  const ws = new WebSocket(`ws://127.0.0.1:${base}/komu-ws?board=${board}&u=${u}`); const msgs = [];
  const waiters = [];
  ws.on('message', d => { const m = JSON.parse(d); msgs.push(m); for (const w of [...waiters]) if (w.f(m)) { waiters.splice(waiters.indexOf(w), 1); w.r(m); } });
  ws.next = f => { const hit = msgs.find(f); return hit ? Promise.resolve(hit) : new Promise(r => waiters.push({ f, r })); };
  ws.msgs = msgs; ws.op = op => ws.send(JSON.stringify({ t: 'op', op })); return new Promise(r => ws.on('open', () => r(ws)));
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('Standard-Board, anlegen, Sichtbarkeit, Kanalbindung', async () => {
  let l = await api('a', 'GET', '/api/komu/boards'); assert.equal(l.j.boards.length, 1);
  const c = await api('a', 'POST', '/api/komu/boards', { name: 'Geheim', roomId: 'secret', link: 'http://h/#app=komuboard&board=BOARDID' });
  assert.equal(c.code, 200); assert.match(announced[0][1], /Geheim.*board=/);
  assert.equal((await api('c', 'GET', '/api/komu/boards')).j.boards.length, 1);
  assert.equal((await api('b', 'GET', '/api/komu/boards')).j.boards.length, 2);
  assert.equal((await api('c', 'POST', '/api/komu/boards', { name: 'x', roomId: 'secret' })).code, 403);
  const sock = new WebSocket(`ws://127.0.0.1:${base}/komu-ws?board=${c.j.board.id}&u=c`);
  await new Promise(r => { sock.on('error', r); sock.on('close', r); sock.on('open', () => r('offen')); });
  assert.notEqual(sock.readyState, 1);
});
test('Echtzeit: Anlegen, Ändern, Cursor, Verlassen, Persistenz', async () => {
  const id = (await api('a', 'GET', '/api/komu/boards')).j.boards.find(b => !b.roomId).id;
  const A = await client('a', id), B = await client('b', id);
  const init = await B.next(m => m.t === 'init'); assert.equal(init.peers.length, 2);
  await A.next(m => m.t === 'join');
  A.op({ t: 'put', o: { id: 'note-0001', type: 'sticky', x: 10, y: 20, w: 200, h: 200, bg: '#fde68a', text: 'Hallo' } });
  const got = await B.next(m => m.t === 'op' && m.op.t === 'put');
  assert.equal(got.op.o.authorId, 'a'); assert.equal(got.op.o.text, 'Hallo');
  B.op({ t: 'upd', id: 'note-0001', p: { x: 99, text: 'Welt', evil: 1, color: 'rot' } });
  const upd = await A.next(m => m.t === 'op' && m.op.t === 'upd'); assert.deepEqual(upd.op.p, { x: 99, text: 'Welt' });
  B.send(JSON.stringify({ t: 'aw', s: { x: 5, y: 6, sel: ['note-0001'], junk: 1 } }));
  const aw = await A.next(m => m.t === 'aw'); assert.deepEqual(aw.s, { x: 5, y: 6, sel: ['note-0001'] });
  // Strich live zeichnen: add ist idempotent, fin normiert
  A.op({ t: 'put', o: { id: 'stroke-001', type: 'stroke', live: true, pts: [0, 0, 10, 10], color: '#000000', width: 4, style: 'solid', opacity: 1 } });
  A.op({ t: 'add', id: 'stroke-001', at: 4, pts: [20, 0] });
  A.op({ t: 'add', id: 'stroke-001', at: 4, pts: [20, 0] });
  A.op({ t: 'fin', id: 'stroke-001' });
  const fin = await B.next(m => m.t === 'op' && m.op.t === 'put' && m.op.o.id === 'stroke-001' && !m.op.o.live);
  assert.equal(fin.op.o.w, 20); assert.equal(fin.op.o.pts.length, 6);
  // Sperre
  A.op({ t: 'upd', id: 'note-0001', p: { locked: true } }); await wait(80);
  B.op({ t: 'upd', id: 'note-0001', p: { x: 1 } });
  const fix = await B.next(m => m.t === 'fix'); assert.equal(fix.objects['note-0001'].x, 99);
  B.op({ t: 'del', ids: ['note-0001'] }); const fix2 = await B.next(m => m.t === 'fix' && m !== fix); assert.ok(fix2.objects['note-0001']);
  // Ungültige Daten
  A.op({ t: 'put', o: { id: 'bad-00001', type: 'shape', x: 'a', y: 1 } }); A.op({ t: 'put', o: { id: 'svg-00001', type: 'shape', x: 1, y: 1, shapeSvg: '<script>x</script>' } });
  await wait(100);
  const sv = komu._rooms.get(id).doc; assert.ok(!sv.objects['bad-00001']); assert.ok(!sv.objects['svg-00001'].shapeSvg);
  // z-Reihenfolge und Stapel
  A.op({ t: 'batch', ops: [{ t: 'put', o: { id: 'rect-0001', type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 50, h: 50 } }, { t: 'front', ids: ['note-0001'] }] }); await wait(80);
  assert.equal(sv.order.at(-1), 'note-0001');
  A.close(); await B.next(m => m.t === 'leave'); B.close(); await wait(200);
  const C = await client('a', id); const re = await C.next(m => m.t === 'init');
  assert.ok(re.objects['note-0001'] && re.objects['stroke-001'] && re.order.includes('rect-0001')); C.close();
});
test('Bilder: Prüfung und Auslieferung', async () => {
  const id = (await api('a', 'GET', '/api/komu/boards')).j.boards[0].id;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
  const up = await api('a', 'POST', '/api/komu/upload?board=' + id, png, true); assert.equal(up.code, 200); assert.match(up.j.key, /^[a-f0-9]{64}$/);
  const g = await api('c', 'GET', '/api/komu/img/' + up.j.key); assert.equal(g.code, 200); assert.equal(g.h['content-type'], 'image/png'); assert.ok(g.b.equals(png));
  assert.equal((await api('a', 'POST', '/api/komu/upload?board=' + id, Buffer.from('<svg onload=1>'), true)).code, 415);
  assert.equal((await api('', 'GET', '/api/komu/img/' + up.j.key)).code, 401);
});
test('Umbenennen und Löschen mit Rechten', async () => {
  const c = await api('b', 'POST', '/api/komu/boards', { name: 'Bens Board' }); const id = c.j.board.id;
  assert.equal((await api('c', 'POST', '/api/komu/boards/delete', { id })).code, 403);
  assert.equal((await api('c', 'POST', '/api/komu/boards/rename', { id, name: 'Neu' })).code, 200);
  assert.equal((await api('b', 'POST', '/api/komu/boards/delete', { id })).code, 200);
  assert.ok(!(await api('a', 'GET', '/api/komu/boards')).j.boards.some(b => b.id === id));
});

test('Altes Whiteboard wird ins Komuboard übernommen (einmalig, mit Farbkorrektur)', async () => {
  assert.equal((await api('c', 'POST', '/api/komu/import-wb', { roomId: 'secret' })).code, 403);
  const r = await api('a', 'POST', '/api/komu/import-wb', { roomId: 'wbroom' }); assert.equal(r.code, 200); assert.equal(r.j.count, 7, 'ungültiger Strich wird übersprungen');
  const c = await client('a', r.j.board.id); const init = await c.next(m => m.t === 'init'); const o = Object.values(init.objects);
  const pen = o.find(x => x.id === 'old-pen-1'); assert.equal(pen.type, 'stroke'); assert.equal(pen.color, '#0e1116', 'weiß wird dunkel'); assert.ok(pen.w >= 110 && pen.h >= 30);
  assert.equal(o.find(x => x.type === 'stroke' && x.style === 'highlight').color, '#ffcc00', 'bunte Farbe bleibt');
  const rect = o.find(x => x.shape === 'rectangle'); assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [80, 50, 120, 50]); assert.equal(rect.fill, '#336699');
  assert.equal(o.find(x => x.type === 'connector').endCap, 'arrow'); assert.equal(o.find(x => x.type === 'text').ink, '#0e1116'); assert.equal(o.find(x => x.type === 'sticky').bg, '#aaffaa'); assert.equal(o.find(x => x.shape === 'ellipse').fill, 'transparent');
  c.close(); const again = await api('a', 'POST', '/api/komu/import-wb', { roomId: 'wbroom' }); assert.equal(again.j.existed, true); assert.equal(again.j.board.id, r.j.board.id);
});
