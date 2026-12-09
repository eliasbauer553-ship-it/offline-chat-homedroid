'use strict';
// Komuboard-Modul (v7.5): gemeinsames, unendliches Whiteboard mit Echtzeit-Zusammenarbeit.
//  - Boards (optional an einen Kanal gebunden) unter data/komuboard/
//  - WebSocket /komu-ws?board=<id>: Operationen (siehe public/apps/komuboard/ops.js), Cursor, Auswahl, Anwesenheit
//  - Bilder: POST /api/komu/upload, GET /api/komu/img/<hash>
// Alles läuft lokal ohne Internet.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WebSocket = require('ws');
const Ops = require('./public/apps/komuboard/ops.js');

module.exports = function createKomu({ DATA, currentUser, userById, canAccess, announce, isAdmin, getWb, getWbBoard, setWbBoard }) {
  const DIR = path.join(DATA, 'komuboard'), BOARDS = path.join(DIR, 'boards'), IMG = path.join(DIR, 'img');
  for (const d of [DIR, BOARDS, IMG]) fs.mkdirSync(d, { recursive: true });
  const INDEX = path.join(DIR, 'index.json');
  const MAX_IMG = 6 * 1024 * 1024;
  const wss = new WebSocket.Server({ noServer: true, maxPayload: 600 * 1024 });

  const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const writeJson = (f, o) => { const t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, f); };
  const newId = () => crypto.randomBytes(9).toString('base64url');
  const hdr = (extra = {}) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  const json = (res, code, obj) => { res.writeHead(code, hdr()); res.end(JSON.stringify(obj)); };

  // ---------- Board-Verzeichnis ----------
  let index = readJson(INDEX);
  if (!index || !Array.isArray(index.boards)) index = { boards: [] };
  const saveIndex = () => writeJson(INDEX, index);
  function ensureDefault() {
    if (!index.boards.length) { index.boards.push({ id: newId(), name: 'Gemeinsames Board', roomId: null, createdBy: null, createdAt: Date.now(), updatedAt: Date.now() }); saveIndex(); }
  }
  ensureDefault();
  const findBoard = id => index.boards.find(b => b.id === id);
  const canSee = (u, b) => !!u && !!b && (!b.roomId || canAccess(u.id, b.roomId));
  const canManage = (u, b) => !!u && (isAdmin(u) || u.role === 'moderator' || b.createdBy === u.id);

  // ---------- Räume (geladene Boards) ----------
  const rooms = new Map(); // boardId -> { doc, clients:Map<cid,ws>, aw:Map<cid,state>, timer, dirty }
  function loadRoom(id) {
    let r = rooms.get(id); if (r) return r;
    const doc = Ops.sanitizeDoc(readJson(path.join(BOARDS, id + '.json')));
    r = { id, doc, clients: new Map(), aw: new Map(), timer: null, dirty: false };
    rooms.set(id, r); return r;
  }
  function flush(r) {
    if (r.timer) { clearTimeout(r.timer); r.timer = null; }
    if (!r.dirty) return; r.dirty = false;
    for (const oid of r.doc.order) { const o = r.doc.objects[oid]; if (o && o.type === 'stroke' && o.live && !hasLiveOwner(r, o)) r.doc.objects[oid] = Ops.finalizeStroke(o); }
    try { writeJson(path.join(BOARDS, r.id + '.json'), { v: 1, savedAt: Date.now(), objects: r.doc.objects, order: r.doc.order }); } catch (e) { console.error('Komuboard speichern:', e.message); }
    const b = findBoard(r.id); if (b) { b.updatedAt = Date.now(); try { saveIndex(); } catch {} }
  }
  const hasLiveOwner = (r, o) => [...r.clients.values()].some(w => w.liveIds && w.liveIds.has(o.id));
  function touch(r) { r.dirty = true; if (!r.timer) r.timer = setTimeout(() => { r.timer = null; flush(r); }, 800); }
  function sendTo(ws, obj) { if (ws.readyState === 1) { try { ws.send(JSON.stringify(obj)); } catch {} } }
  function bcast(r, obj, except) { const s = JSON.stringify(obj); for (const w of r.clients.values()) if (w !== except && w.readyState === 1) { try { w.send(s); } catch {} } }
  const peerInfo = w => ({ cid: w.cid, uid: w.userId, name: w.name, color: w.color });
  const peersOf = r => [...r.clients.values()].map(peerInfo);
  const onlineCount = id => { const r = rooms.get(id); return r ? new Set([...r.clients.values()].map(w => w.userId)).size : 0; };

  function upgrade(req, socket, head, userId) {
    const url = new URL(req.url, 'http://x');
    const u = userById(userId), b = findBoard(url.searchParams.get('board'));
    if (!u || !canSee(u, b)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => join(ws, u, b));
  }
  function join(ws, u, b) {
    const r = loadRoom(b.id);
    ws.cid = newId(); ws.userId = u.id; ws.name = u.displayName; ws.color = u.color || '#6478d0'; ws.liveIds = new Set();
    ws.rate = { n: 0, t: Date.now() }; ws.board = b.id; ws.alive = true;
    r.clients.set(ws.cid, ws);
    ws.on('pong', () => { ws.alive = true; });
    sendTo(ws, { t: 'init', cid: ws.cid, board: { id: b.id, name: b.name, roomId: b.roomId }, objects: r.doc.objects, order: r.doc.order, peers: peersOf(r), aw: Object.fromEntries(r.aw) });
    bcast(r, { t: 'join', peer: peerInfo(ws) }, ws);
    ws.on('message', raw => {
      const now = Date.now();
      if (now - ws.rate.t > 10000) ws.rate = { n: 0, t: now };
      if (++ws.rate.n > 2500) return;                         // Schutz vor Dauerfeuer
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') return sendTo(ws, { t: 'pong' });
      if (m.t === 'op') {
        const ctx = { strict: true, userId: u.id };
        const probe = m.op;
        const out = Ops.apply(r.doc, probe, ctx);
        if (!out) {                                            // abgelehnt -> Absender auf Stand bringen
          const ids = collectIds(probe), fix = {};
          for (const id of ids) fix[id] = r.doc.objects[id] || null;
          sendTo(ws, { t: 'fix', objects: fix, order: r.doc.order });
          return;
        }
        trackLive(ws, out);
        touch(r);
        bcast(r, { t: 'op', op: out, from: ws.cid, seq: m.seq }, null);
      } else if (m.t === 'aw') {
        const s = cleanAw(m.s); r.aw.set(ws.cid, s);
        bcast(r, { t: 'aw', cid: ws.cid, s }, ws);
      }
    });
    ws.on('close', () => leave(r, ws));
    ws.on('error', () => {});
  }
  function collectIds(op, out = []) {
    if (!op) return out;
    if (op.id) out.push(op.id); if (op.o && op.o.id) out.push(op.o.id);
    if (Array.isArray(op.ids)) out.push(...op.ids);
    if (Array.isArray(op.ops)) for (const s of op.ops) collectIds(s, out);
    return out.filter(i => typeof i === 'string').slice(0, 500);
  }
  function trackLive(ws, op) {
    if (op.t === 'put' && op.o.live) ws.liveIds.add(op.o.id);
    else if (op.t === 'put' && ws.liveIds.has(op.o.id)) ws.liveIds.delete(op.o.id);
    else if (op.t === 'batch') op.ops.forEach(s => trackLive(ws, s));
  }
  function cleanAw(s) {
    const o = {}; if (!s || typeof s !== 'object') return o;
    const n = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7;
    if (n(s.x) && n(s.y)) { o.x = s.x; o.y = s.y; }
    if (Array.isArray(s.sel)) o.sel = s.sel.filter(i => typeof i === 'string' && i.length < 41).slice(0, 200);
    if (typeof s.tool === 'string') o.tool = s.tool.slice(0, 20);
    if (typeof s.ed === 'string') o.ed = s.ed.slice(0, 40);
    if (typeof s.chat === 'string') o.chat = s.chat.slice(0, 80);
    if (n(s.vx) && n(s.vy) && n(s.vw) && n(s.vh)) { o.vx = s.vx; o.vy = s.vy; o.vw = s.vw; o.vh = s.vh; }
    return o;
  }
  function leave(r, ws) {
    r.clients.delete(ws.cid); r.aw.delete(ws.cid);
    for (const id of ws.liveIds) {                            // unfertige Striche des Verbindungsabbruchs sauber abschließen
      const o = r.doc.objects[id]; if (o && o.live && o.pts.length >= 4) { const f = Ops.finalizeStroke(o); r.doc.objects[id] = f; bcast(r, { t: 'op', op: { t: 'put', o: f } }); }
      else if (o && o.live) { delete r.doc.objects[id]; r.doc.order = r.doc.order.filter(i => i !== id); bcast(r, { t: 'op', op: { t: 'del', ids: [id] } }); }
      r.dirty = true;
    }
    bcast(r, { t: 'leave', cid: ws.cid });
    if (!r.clients.size) { flush(r); rooms.delete(r.id); } else touch(r);
  }
  setInterval(() => { for (const w of wss.clients) { if (w.alive === false) { w.terminate(); continue; } w.alive = false; try { w.ping(); } catch {} } }, 25000).unref();

  // ---------- Bilder ----------
  function sniff(b) {
    if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ['png', 'image/png'];
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['jpg', 'image/jpeg'];
    if (b.length > 6 && b.toString('latin1', 0, 4) === 'GIF8') return ['gif', 'image/gif'];
    if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
    return null;
  }
  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0; const parts = [];
      req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('zu groß'), { big: true })); req.destroy(); } else parts.push(c); });
      req.on('end', () => resolve(Buffer.concat(parts))); req.on('error', reject);
    });
  }
  function sweepImages() {                                    // nicht mehr verwendete Bilder (älter als 7 Tage) löschen
    try {
      const used = new Set();
      for (const b of index.boards) { const d = rooms.get(b.id)?.doc || Ops.sanitizeDoc(readJson(path.join(BOARDS, b.id + '.json'))); for (const k of Ops.referencedKeys(d)) used.add(k); }
      for (const f of fs.readdirSync(IMG)) {
        const k = f.split('.')[0], p = path.join(IMG, f);
        if (!used.has(k) && Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.unlinkSync(p);
      }
    } catch (e) { console.error('Komuboard Aufräumen:', e.message); }
  }
  setTimeout(sweepImages, 60000).unref(); setInterval(sweepImages, 24 * 3600e3).unref();

  const listFor = u => index.boards.filter(b => canSee(u, b)).map(b => ({ id: b.id, name: b.name, roomId: b.roomId, createdBy: b.createdBy, updatedAt: b.updatedAt, online: onlineCount(b.id), canManage: canManage(u, b) }))
    .sort((a, b) => b.updatedAt - a.updatedAt);


  // ---------- Altes Whiteboard übernehmen (7.8) ----------
  const fixCol = c => { if (!/^#[0-9a-f]{6}$/i.test(c || '')) return '#0e1116'; const n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return lum > 0.88 ? '#0e1116' : c; };   // weiß auf dunklem Brett -> dunkel auf hellem Brett
  const okId = v => (typeof v === 'string' && Ops.isId(v)) ? v : newId();
  function convertWb(shapes) {
    const doc = Ops.newDoc(), used = new Set();
    for (const s of (Array.isArray(shapes) ? shapes : []).slice(0, 1500)) {
      let o = null, id = okId(s.id); if (used.has(id)) id = newId(); used.add(id);
      const w = Math.max(1, Math.min(40, Number(s.w) || 4)), col = fixCol(s.c);
      if ((s.t === 'pen' || s.t === 'marker') && Array.isArray(s.p) && s.p.length >= 2) { const pts = s.p.length % 2 ? s.p.slice(0, -1) : s.p; o = Ops.finalizeStroke({ id, type: 'stroke', live: true, pts, color: col, width: w, style: s.t === 'marker' ? 'highlight' : 'solid', opacity: 1 }); }
      else if (s.t === 'line' || s.t === 'arrow') o = { id, type: 'connector', kind: s.t, from: { x: s.x, y: s.y }, to: { x: s.x2, y: s.y2 }, color: col, width: w, style: 'solid', startCap: 'none', endCap: s.t === 'arrow' ? 'arrow' : 'none' };
      else if (s.t === 'rect' || s.t === 'ellipse') o = { id, type: 'shape', shape: s.t === 'rect' ? 'rectangle' : 'ellipse', x: Math.min(s.x, s.x2), y: Math.min(s.y, s.y2), w: Math.max(8, Math.abs(s.x2 - s.x)), h: Math.max(8, Math.abs(s.y2 - s.y)), fill: s.fill ? s.fill : 'transparent', line: col, border: 'solid', borderWidth: Math.min(w, 12) };
      else if (s.t === 'text') o = { id, type: 'text', x: s.x, y: s.y, w: 260, h: 40, text: String(s.text || ''), ink: col, fontSize: Math.max(10, Math.min(120, s.fs || 24)) };
      else if (s.t === 'note') o = { id, type: 'sticky', x: s.x, y: s.y, w: 200, h: 200, text: String(s.text || ''), bg: /^#[0-9a-f]{6}$/i.test(s.c || '') && fixCol(s.c) === s.c ? s.c : '#fde68a', fontSize: Math.max(10, Math.min(28, s.fs || 20)) };
      const c = o && Ops.cleanObject(o); if (c) { doc.objects[c.id] = c; doc.order.push(c.id); }
    }
    return doc;
  }

  // ---------- HTTP ----------
  function handle(req, res, url) {
    const p = url.pathname;
    if (!p.startsWith('/api/komu/')) return false;
    const u = currentUser(req);
    if (!u) { json(res, 401, { error: 'Bitte anmelden.' }); return true; }
    (async () => {
      try {
        if (req.method === 'GET' && p === '/api/komu/boards') return json(res, 200, { boards: listFor(u) });
        if (req.method === 'POST' && p === '/api/komu/boards') {
          const b = JSON.parse((await readBody(req, 4000)).toString() || '{}');
          const name = String(b.name || '').trim().slice(0, 60) || 'Neues Board';
          let roomId = b.roomId ? String(b.roomId) : null;
          if (roomId && !canAccess(u.id, roomId)) return json(res, 403, { error: 'Kein Zugriff auf diesen Kanal.' });
          if (index.boards.filter(x => x.createdBy === u.id).length >= 40) return json(res, 400, { error: 'Maximal 40 eigene Boards.' });
          const board = { id: newId(), name, roomId, createdBy: u.id, createdAt: Date.now(), updatedAt: Date.now() };
          index.boards.push(board); saveIndex();
          if (roomId && b.announce !== false && announce) announce(roomId, u.displayName + ' hat das Komuboard „' + name + '“ erstellt: ' + String(b.link || '').replace(/[^A-Za-z0-9:/#&=._?-]/g, '').replace('BOARDID', board.id), 'Komuboard');
          return json(res, 200, { board: { id: board.id, name, roomId } });
        }
        if (req.method === 'POST' && p === '/api/komu/boards/rename') {
          const b = JSON.parse((await readBody(req, 2000)).toString() || '{}'), board = findBoard(b.id);
          if (!canSee(u, board)) return json(res, 404, { error: 'Board nicht gefunden.' });
          const name = String(b.name || '').trim().slice(0, 60); if (!name) return json(res, 400, { error: 'Name fehlt.' });
          board.name = name; saveIndex();
          const r = rooms.get(board.id); if (r) bcast(r, { t: 'meta', name });
          return json(res, 200, {});
        }
        if (req.method === 'POST' && p === '/api/komu/boards/delete') {
          const b = JSON.parse((await readBody(req, 2000)).toString() || '{}'), board = findBoard(b.id);
          if (!canSee(u, board)) return json(res, 404, { error: 'Board nicht gefunden.' });
          if (!canManage(u, board)) return json(res, 403, { error: 'Nur Ersteller oder Admins können das Board löschen.' });
          index.boards = index.boards.filter(x => x !== board); ensureDefault(); saveIndex();
          const r = rooms.get(board.id); if (r) { for (const w of r.clients.values()) try { w.close(4004, 'gelöscht'); } catch {} rooms.delete(board.id); }
          try { fs.unlinkSync(path.join(BOARDS, board.id + '.json')); } catch {}
          return json(res, 200, {});
        }
        if (req.method === 'POST' && p === '/api/komu/import-wb') {
          const b = JSON.parse((await readBody(req, 2000)).toString() || '{}'), roomId = String(b.roomId || '');
          if (!roomId || !canAccess(u.id, roomId) || !getWb) return json(res, 403, { error: 'Kein Zugriff auf diesen Kanal.' });
          const prev = getWbBoard && getWbBoard(roomId), ex = prev && findBoard(prev);
          if (ex) return json(res, 200, { board: { id: ex.id, name: ex.name, roomId }, existed: true });
          const doc = convertWb(getWb(roomId)), board = { id: newId(), name: 'Whiteboard (übernommen)', roomId, createdBy: u.id, createdAt: Date.now(), updatedAt: Date.now() };
          writeJson(path.join(BOARDS, board.id + '.json'), { v: 1, savedAt: Date.now(), objects: doc.objects, order: doc.order });
          index.boards.push(board); saveIndex(); if (setWbBoard) setWbBoard(roomId, board.id);
          return json(res, 200, { board: { id: board.id, name: board.name, roomId }, count: doc.order.length });
        }
        if (req.method === 'POST' && p === '/api/komu/share') {
          const b = JSON.parse((await readBody(req, 3000)).toString() || '{}'), board = findBoard(b.board);
          if (!canSee(u, board)) return json(res, 404, { error: 'Board nicht gefunden.' });
          if (!b.roomId || !canAccess(u.id, String(b.roomId))) return json(res, 403, { error: 'Kein Zugriff auf diesen Kanal.' });
          if (announce) announce(String(b.roomId), u.displayName + ' hat das Komuboard „' + board.name + '“ geteilt: ' + String(b.link || '').replace(/[^A-Za-z0-9:/#&=._?-]/g, ''), 'Komuboard');
          return json(res, 200, {});
        }
        if (req.method === 'POST' && p === '/api/komu/upload') {
          const board = findBoard(url.searchParams.get('board'));
          if (!canSee(u, board)) return json(res, 404, { error: 'Board nicht gefunden.' });
          let buf; try { buf = await readBody(req, MAX_IMG); } catch (e) { return json(res, e.big ? 413 : 400, { error: e.big ? 'Bild zu groß (max. 6 MB).' : 'Upload fehlgeschlagen.' }); }
          const kind = sniff(buf); if (!kind) return json(res, 415, { error: 'Nur PNG, JPEG, GIF oder WebP.' });
          const key = crypto.createHash('sha256').update(buf).digest('hex');
          const f = path.join(IMG, key + '.' + kind[0]);
          if (!fs.existsSync(f)) fs.writeFileSync(f, buf); else { const t = new Date(); try { fs.utimesSync(f, t, t); } catch {} }
          return json(res, 200, { key });
        }
        const m = /^\/api\/komu\/img\/([a-f0-9]{64})$/.exec(p);
        if (req.method === 'GET' && m) {
          const hit = fs.readdirSync(IMG).find(f => f.startsWith(m[1] + '.'));
          if (!hit) return json(res, 404, { error: 'Bild nicht gefunden.' });
          const ext = hit.split('.')[1], type = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[ext];
          res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
          return fs.createReadStream(path.join(IMG, hit)).pipe(res);
        }
        json(res, 404, { error: 'Nicht gefunden.' });
      } catch (e) { json(res, 400, { error: 'Ungültige Anfrage.' }); }
    })();
    return true;
  }
  const flushAll = () => { for (const r of rooms.values()) flush(r); };
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { try { flushAll(); } catch {} process.exit(0); });
  process.on('exit', () => { try { flushAll(); } catch {} });
  return { handle, upgrade, flushAll, _rooms: rooms };
};
