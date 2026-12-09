// Zentraler Zustand, Operationen (lokal + Netz), Verlauf (Rückgängig/Wiederholen) und Aktionen.
import { H, worldBounds, unionBounds } from './engine.js';
const Ops = window.KomuOps;

const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
export const SWATCHES = ['#0e1116', '#dc2626', '#f59e0b', '#facc15', '#16a34a', '#2563eb', '#7c3aed', '#ec4899', '#ffffff'];
export const NOTE_COLORS = ['#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0', '#fed7aa', '#ddd6fe', '#e5e7eb', '#ffffff'];
export const FILLS = ['#ffffff', '#fde68a', '#fecaca', '#bfdbfe', '#bbf7d0', '#ddd6fe', '#fbcfe8', '#e5e7eb', 'transparent'];

const DEFAULTS = {
  pen: { color: '#0e1116', width: 4, style: 'solid', opacity: 1 },
  highlighter: { color: '#facc15', width: 8, style: 'highlight', opacity: 1 },
  sticky: { bg: '#fde68a', fontSize: 20 },
  text: { ink: '#0e1116', fontSize: 24, bold: false, italic: false, underline: false, strike: false, align: 'left', hl: null },
  shape: { fill: '#ffffff', line: '#1f2937', border: 'solid', borderWidth: 2, fontSize: 20 },
  connector: { color: '#0e1116', width: 3, style: 'solid', kind: 'arrow', startCap: 'none', endCap: 'arrow' },
};
export const K = {
  objects: {}, order: [],                       // das Dokument (wird direkt an Ops.apply übergeben)
  sel: new Set(), view: { x: -200, y: -150, z: 1 }, tool: 'select',
  opt: { shape: 'rectangle', conn: 'arrow', stamp: null, custom: null },
  defaults: Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), store.get('komu.defaults', {})),
  peers: new Map(), aw: new Map(), cid: null, me: { id: '', name: 'Ich', color: '#635bff' }, users: [],
  board: null, status: 'connecting', editing: null, follow: null, dirty: true, grid: store.get('komu.grid', true),
  clip: [], net: null, store,
};
for (const k of Object.keys(DEFAULTS)) K.defaults[k] = Object.assign({}, DEFAULTS[k], K.defaults[k]);
export const saveDefaults = () => store.set('komu.defaults', K.defaults);

// ---- kleine Ereignisleiste ----
const L = {};
export const on = (ev, fn) => { (L[ev] = L[ev] || []).push(fn); };
export const emitEv = (ev, ...a) => { for (const f of L[ev] || []) try { f(...a); } catch (e) { console.error(e); } };
export const redraw = () => { K.dirty = true; };

export const uid = () => { const c = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(12)); for (const b of r) s += c[b % c.length]; return s; };
export const snap = o => { const r = {}; for (const k in o) if (k[0] !== '_') r[k] = o[k]; return JSON.parse(JSON.stringify(r)); };
export const obj = id => K.objects[id];
export const selObjs = () => [...K.sel].map(obj).filter(Boolean);

// ---- Operationen ----
export function applyLocal(op) { const r = Ops.apply(K, op, {}); if (r) { redraw(); emitEv('doc'); } return r; }
export function emit(op) { const r = Ops.apply(K, op, {}); if (!r) return null; redraw(); emitEv('doc'); K.net && K.net.send(op); return r; }
export function applyRemote(op) {
  Ops.apply(K, op, {}); redraw();
  for (const id of [...K.sel]) if (!K.objects[id]) K.sel.delete(id);
  if (K.editing && !K.objects[K.editing]) emitEv('edit-gone');
  emitEv('doc'); emitEv('sel');
}
// Gesten: lokal sofort anwenden, Netz gedrosselt (alle ~45 ms, nur die letzte Änderung je Objekt)
const live = { map: new Map(), timer: null };
export function liveOp(key, op) { applyLocal(op); live.map.set(key, op); if (!live.timer) live.timer = setTimeout(flushLive, 45); }
export function flushLive() {
  clearTimeout(live.timer); live.timer = null;
  const ops = [...live.map.values()]; live.map.clear();
  if (ops.length && K.net) K.net.send(ops.length === 1 ? ops[0] : { t: 'batch', ops });
}
export function setDoc(msg) {
  K.objects = msg.objects || {}; K.order = (msg.order || []).filter(id => K.objects[id]);
  for (const id of [...K.sel]) if (!K.objects[id]) K.sel.delete(id);
  redraw(); emitEv('doc'); emitEv('sel');
}

// ---- Auswahl ----
export function select(ids, add = false) {
  const set = add ? new Set(K.sel) : new Set();
  for (const id of ids) {
    const o = K.objects[id]; if (!o) continue; set.add(id);
    if (o.groupId) for (const k of K.order) if (K.objects[k].groupId === o.groupId) set.add(k);
  }
  K.sel = set; redraw(); emitEv('sel');
}
export const clearSel = () => { if (K.sel.size) { K.sel = new Set(); redraw(); emitEv('sel'); } };
export const toggleSel = id => { const o = K.objects[id]; if (!o) return; const ids = o.groupId ? K.order.filter(k => K.objects[k].groupId === o.groupId) : [id]; const has = K.sel.has(id); const n = new Set(K.sel); for (const i of ids) has ? n.delete(i) : n.add(i); K.sel = n; redraw(); emitEv('sel'); };
export const unlocked = ids => ids.filter(id => K.objects[id] && !K.objects[id].locked);

// ---- Verlauf ----
const hist = { undo: [], redo: [] };
export function snapshotOf(ids) {
  const m = new Map();
  for (const id of ids) { const o = K.objects[id]; m.set(id, o ? { o: snap(o), idx: K.order.indexOf(id) } : null); }
  return m;
}
export function commit(before) {
  const after = snapshotOf([...before.keys()]);
  let same = true; for (const [id, b] of before) if (JSON.stringify(b && b.o) !== JSON.stringify(after.get(id) && after.get(id).o)) { same = false; break; }
  if (same) return;
  hist.undo.push({ before, after }); if (hist.undo.length > 200) hist.undo.shift(); hist.redo = []; emitEv('hist');
}
function restore(target) {
  const ops = [], put = (o, idx) => ops.push({ t: 'put', o, idx });
  for (const [id, t] of target) {
    const cur = K.objects[id];
    if (!t) { if (cur) { if (cur.locked) ops.push({ t: 'upd', id, p: { locked: false } }); ops.push({ t: 'del', ids: [id] }); } continue; }
    if (!cur) { put(t.o, t.idx); continue; }
    const p = {}, keys = new Set([...Object.keys(t.o), ...Object.keys(cur)]);
    for (const k of keys) { if (k[0] === '_' || k === 'id' || k === 'type' || k === 'authorId') continue; if (JSON.stringify(t.o[k]) !== JSON.stringify(cur[k])) p[k] = t.o[k] === undefined ? null : t.o[k]; }
    if (!Object.keys(p).length) continue;
    const lk = p.locked; delete p.locked;
    if (cur.locked && lk !== undefined && !lk) ops.push({ t: 'upd', id, p: { locked: false } });
    if (Object.keys(p).length) ops.push({ t: 'upd', id, p });
    if (lk) ops.push({ t: 'upd', id, p: { locked: true } });
  }
  for (const op of ops) emit(op);
  select([...target].filter(([id, t]) => t && K.objects[id]).map(([id]) => id));
}
export function undo() { const e = hist.undo.pop(); if (!e) return; flushLive(); restore(e.before); hist.redo.push(e); emitEv('hist'); }
export function redo() { const e = hist.redo.pop(); if (!e) return; flushLive(); restore(e.after); hist.undo.push(e); emitEv('hist'); }
export const canUndo = () => hist.undo.length > 0, canRedo = () => hist.redo.length > 0;
export const resetHistory = () => { hist.undo = []; hist.redo = []; emitEv('hist'); };

// ---- Anlegen ----
export function addObject(o, idx) {
  o.id = o.id || uid(); o.authorId = K.me.id;
  const r = emit({ t: 'put', o, idx });
  return r ? o.id : null;
}
export function create(o) { const before = new Map([[o.id = o.id || uid(), null]]); const id = addObject(o); if (id) commit(before); return id; }

// ---- Aktionen auf der Auswahl ----
export function patchSel(patchFn, ids = [...K.sel]) {
  const list = unlocked(ids); if (!list.length) return;
  const before = snapshotOf(list);
  const ops = [];
  for (const id of list) { const p = patchFn(K.objects[id]); if (p && Object.keys(p).length) ops.push({ t: 'upd', id, p }); }
  if (!ops.length) return;
  for (const op of ops) applyLocal(op);
  K.net && K.net.send(ops.length === 1 ? ops[0] : { t: 'batch', ops });
  commit(before);
}
export function deleteSel() {
  const ids = unlocked([...K.sel]); if (!ids.length) return;
  const before = snapshotOf(ids); emit({ t: 'del', ids }); commit(before); clearSel();
}
export function duplicate(ids = [...K.sel], dx = 28, dy = 28) {
  const src = ids.map(obj).filter(Boolean); if (!src.length) return [];
  const map = {}, gmap = {}, ops = [], newIds = [];
  for (const o of src) map[o.id] = uid();
  for (const o of src) {
    const c = snap(o); c.id = map[o.id]; c.authorId = K.me.id; delete c.locked;
    if (c.groupId) c.groupId = gmap[c.groupId] = gmap[c.groupId] || uid();
    if (c.type === 'connector') {
      for (const e of [c.from, c.to]) { e.x += dx; e.y += dy; if (e.shapeId) { if (map[e.shapeId]) e.shapeId = map[e.shapeId]; else { delete e.shapeId; delete e.side; } } }
    } else { c.x += dx; c.y += dy; }
    ops.push({ t: 'put', o: c }); newIds.push(c.id);
  }
  const before = new Map(newIds.map(i => [i, null]));
  for (const op of ops) emit(op);
  commit(before); select(newIds); return newIds;
}
export function copySel() { K.clip = selObjs().map(snap); return K.clip.length; }
export function paste(at) {
  if (!K.clip.length) return;
  const b = unionBounds(K.clip.map(o => ({ ...o })), Object.fromEntries(K.clip.map(o => [o.id, o])));
  const dx = at ? at.x - (b.x0 + b.x1) / 2 : 30, dy = at ? at.y - (b.y0 + b.y1) / 2 : 30;
  const hold = K.sel; const ids = [];
  const map = {}, gmap = {};
  for (const o of K.clip) map[o.id] = uid();
  const before = new Map(), ops = [];
  for (const o of K.clip) {
    const c = JSON.parse(JSON.stringify(o)); c.id = map[o.id]; c.authorId = K.me.id; delete c.locked;
    if (c.groupId) c.groupId = gmap[c.groupId] = gmap[c.groupId] || uid();
    if (c.type === 'connector') { for (const e of [c.from, c.to]) { e.x += dx; e.y += dy; if (e.shapeId) { if (map[e.shapeId]) e.shapeId = map[e.shapeId]; else { delete e.shapeId; delete e.side; } } } }
    else { c.x += dx; c.y += dy; }
    before.set(c.id, null); ops.push({ t: 'put', o: c }); ids.push(c.id);
  }
  for (const op of ops) emit(op);
  commit(before); select(ids); void hold;
  K.clip = K.clip.map(o => { const c = JSON.parse(JSON.stringify(o)); if (c.type === 'connector') { c.from.x += 24; c.from.y += 24; c.to.x += 24; c.to.y += 24; } else { c.x += 24; c.y += 24; } return c; });
}
export function groupSel() { const ids = unlocked([...K.sel]); if (ids.length < 2) return; const g = uid(); patchSel(() => ({ groupId: g }), ids); }
export function ungroupSel() { patchSel(o => o.groupId ? { groupId: null } : null); }
export function lockSel(lock) {
  const ids = [...K.sel].filter(id => K.objects[id]); if (!ids.length) return;
  const before = snapshotOf(ids); const ops = [];
  for (const id of ids) if (!!K.objects[id].locked !== lock) ops.push({ t: 'upd', id, p: { locked: lock } });
  for (const op of ops) emit(op); commit(before);
}
export function reorder(dir) { const ids = [...K.sel].filter(id => K.objects[id]); if (ids.length) emit({ t: dir, ids }); }
export function selectAll() { select(K.order.slice()); }
export function nudge(dx, dy) {
  const ids = unlocked([...K.sel]); if (!ids.length) return;
  patchSel(o => o.type === 'connector' ? { from: { ...o.from, x: o.from.x + dx, y: o.from.y + dy }, to: { ...o.to, x: o.to.x + dx, y: o.to.y + dy } } : { x: o.x + dx, y: o.y + dy }, ids);
}
export function boundsOfAll() { const l = K.order.map(obj); return l.length ? unionBounds(l, K.objects) : null; }
export { H, worldBounds, unionBounds };
