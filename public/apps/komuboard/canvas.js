// Zeichenfläche: Darstellung, Zeigerbedienung (Maus, Finger, Stift), Auswahl-Griffe, Textbearbeitung, Export-Rendering.
import { shapeDef } from './shapes.js';
import {
  H, FONT, center, toLocal, toWorld, corners, worldBounds, unionBounds, hit, drawObject, drawGrid, connectorPath, endPoint, sidePoint,
  fitLayout, textLayout, fontOf, getImage,
} from './engine.js';
import {
  K, uid, obj, snap, select, clearSel, toggleSel, selObjs, unlocked, applyLocal, emit, liveOp, flushLive, snapshotOf, commit, create,
  duplicate, redraw, on, emitEv, saveDefaults,
} from './core.js';

const DEG = Math.PI / 180;
let cv, ctx, W = 0, Hh = 0, dpr = 1, mode = null, g = null, spaceDown = false, hoverId = null, ptr = { x: 0, y: 0, w: { x: 0, y: 0 }, in: false };
const ptrs = new Map();
let lastTap = { t: 0, x: 0, y: 0 };
let awT = null, awLast = '', editor = null, edit = null;
const HANDLE_R = 7;

export const s2w = (sx, sy) => ({ x: sx / K.view.z + K.view.x, y: sy / K.view.z + K.view.y });
export const w2s = (wx, wy) => ({ x: (wx - K.view.x) * K.view.z, y: (wy - K.view.y) * K.view.z });
export const viewCenterWorld = () => s2w(W / 2, Hh / 2);
export const canvasSize = () => ({ W, H: Hh });

export function initCanvas(canvas, editorEl) {
  cv = canvas; ctx = cv.getContext('2d'); editor = editorEl;
  new ResizeObserver(resize).observe(document.body); resize();
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { ptr.in = false; hoverId = null; sendAware(true); redraw(); });
  cv.addEventListener('wheel', wheel, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => { if (e.code === 'Space' && !isTyping(e)) { spaceDown = true; setCursor(); if (e.target === document.body) e.preventDefault(); } });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; setCursor(); } });
  editor.addEventListener('input', onEditInput);
  editor.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); endEdit(true); } else if (e.key === 'Enter' && edit && edit.single) { e.preventDefault(); endEdit(true); } e.stopPropagation(); });
  editor.addEventListener('blur', () => setTimeout(() => { if (edit && document.activeElement !== editor) endEdit(true); }, 60));
  on('sel', () => { sendAware(); });
  on('edit-gone', () => endEdit(false));
  requestAnimationFrame(loop);
}
const isTyping = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target && e.target.isContentEditable);
function resize() {
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const r = document.body.getBoundingClientRect(); W = Math.max(100, r.width); Hh = Math.max(100, r.height);
  cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.style.width = W + 'px'; cv.style.height = Hh + 'px'; redraw();
}
function setCursor() {
  let c = 'default';
  if (spaceDown || K.tool === 'hand') c = mode === 'pan' ? 'grabbing' : 'grab';
  else if (['pen', 'highlighter', 'sticky', 'text', 'shape', 'connector', 'stamp'].includes(K.tool)) c = 'crosshair';
  else if (K.tool === 'eraser') c = 'cell';
  cv.style.cursor = c;
}
on('tool', () => { setCursor(); cancelGesture(); redraw(); });

// ---------- Ansicht ----------
export function zoomAt(sx, sy, factor) {
  const z0 = K.view.z, z1 = Math.max(0.08, Math.min(5, z0 * factor)); if (z1 === z0) return;
  const w = s2w(sx, sy); K.view.z = z1; K.view.x = w.x - sx / z1; K.view.y = w.y - sy / z1; viewChanged();
}
export const zoomBy = f => zoomAt(W / 2, Hh / 2, f);
export function setZoom(z) { zoomAt(W / 2, Hh / 2, z / K.view.z); }
export function fitView(ids) {
  const list = (ids && ids.length ? ids : K.order).map(obj).filter(Boolean);
  if (!list.length) { K.view = { x: -W / 2, y: -Hh / 2, z: 1 }; viewChanged(); return; }
  const b = unionBounds(list, K.objects), pad = 70, bw = Math.max(40, b.x1 - b.x0), bh = Math.max(40, b.y1 - b.y0);
  const z = Math.max(0.1, Math.min(2, Math.min((W - pad * 2) / bw, (Hh - pad * 2 - 60) / bh)));
  K.view.z = z; K.view.x = (b.x0 + b.x1) / 2 - W / z / 2; K.view.y = (b.y0 + b.y1) / 2 - Hh / z / 2 + 20 / z; viewChanged();
}
function viewChanged() { redraw(); emitEv('view'); sendAware(); }
function wheel(e) {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) { zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.01)); return; }
  const mouseLike = e.deltaMode === 1 || (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 100 && e.deltaX === 0);
  if (mouseLike && !e.shiftKey) { zoomAt(e.offsetX, e.offsetY, Math.exp(-Math.sign(e.deltaY) * 0.18)); return; }
  K.view.x += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) / K.view.z; K.view.y += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) / K.view.z; viewChanged();
}

// ---------- Auswahl-Griffe ----------
const isBox = o => o.type !== 'connector';
function selectionGeom() {
  const list = selObjs(); if (!list.length) return null;
  if (list.length === 1 && list[0].type === 'connector') {
    const o = list[0], a = endPoint(K.objects, o.from), b = endPoint(K.objects, o.to);
    return { kind: 'conn', o, handles: [{ id: 'from', ...w2s(a.x, a.y) }, { id: 'to', ...w2s(b.x, b.y) }] };
  }
  if (list.length === 1 && isBox(list[0])) {
    const o = list[0], h = H(o), pt = (lx, ly) => { const w = toWorld(o, lx, ly); return w2s(w.x, w.y); };
    const hs = [['nw', 0, 0], ['n', o.w / 2, 0], ['ne', o.w, 0], ['e', o.w, h / 2], ['se', o.w, h], ['s', o.w / 2, h], ['sw', 0, h], ['w', 0, h / 2]]
      .filter(([id]) => o.type === 'text' ? !['n', 's'].includes(id) : true).map(([id, x, y]) => ({ id, ...pt(x, y) }));
    const r = toWorld(o, o.w / 2, 0), rs = w2s(r.x, r.y), c = pt(o.w / 2, 0), ang = (o.rot || 0) * DEG;
    hs.push({ id: 'rot', x: c.x + Math.sin(ang) * 30, y: c.y - Math.cos(ang) * 30, rot: true }); void rs;
    return { kind: 'box', o, handles: hs, poly: corners(o).map(p => w2s(p.x, p.y)) };
  }
  const b = unionBounds(list, K.objects), tl = w2s(b.x0, b.y0), br = w2s(b.x1, b.y1);
  const hs = [['nw', tl.x, tl.y], ['ne', br.x, tl.y], ['se', br.x, br.y], ['sw', tl.x, br.y]].map(([id, x, y]) => ({ id, x, y }));
  hs.push({ id: 'rot', x: (tl.x + br.x) / 2, y: tl.y - 30, rot: true });
  return { kind: 'multi', b, handles: hs, poly: [tl, { x: br.x, y: tl.y }, br, { x: tl.x, y: br.y }] };
}
const near = (h, x, y, r = 14) => Math.hypot(h.x - x, h.y - y) <= r;
function handleAt(sx, sy) {
  const sg = selectionGeom(); if (!sg) return null;
  if (selObjs().every(o => o.locked)) return null;
  const r = ptr.touch ? 20 : 12;
  for (const h of [...sg.handles].reverse()) if (near(h, sx, sy, r)) return { sg, h };
  return null;
}

// ---------- Zeiger ----------
function evPos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function pick(wx, wy, tolPx = 6) {
  const tol = tolPx / K.view.z;
  for (let i = K.order.length - 1; i >= 0; i--) { const o = K.objects[i >= 0 ? K.order[i] : '']; if (o && hit(o, wx, wy, tol, K.objects)) return o; }
  return null;
}
function snapTo(wx, wy, exclude) {
  const tol = 22 / K.view.z; let best = null;
  for (let i = K.order.length - 1; i >= 0; i--) {
    const o = K.objects[K.order[i]]; if (!o || o.type === 'connector' || o.type === 'stroke' || o.id === exclude) continue;
    const l = toLocal(o, wx, wy), inside = l.x >= -tol && l.y >= -tol && l.x <= o.w + tol && l.y <= H(o) + tol;
    if (!inside) continue;
    for (const side of ['top', 'right', 'bottom', 'left']) { const p = sidePoint(o, side), d = Math.hypot(p.x - wx, p.y - wy); if (!best || d < best.d) best = { d, shapeId: o.id, side, x: p.x, y: p.y }; }
    if (best) return best;
  }
  return null;
}
function down(e) {
  if (editor && edit) { endEdit(true); }
  cv.setPointerCapture(e.pointerId);
  const p = evPos(e); ptr.touch = e.pointerType === 'touch';
  ptrs.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
  if (ptrs.size === 2) { startPinch(); return; }
  if (ptrs.size > 2) return;
  const w = s2w(p.x, p.y); ptr = { ...ptr, x: p.x, y: p.y, w, in: true };
  const now = performance.now(), dbl = now - lastTap.t < 380 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 22; lastTap = { t: now, x: p.x, y: p.y };
  if (e.button === 1 || e.button === 2 || spaceDown || K.tool === 'hand') { mode = 'pan'; g = { sx: p.x, sy: p.y, vx: K.view.x, vy: K.view.y }; setCursor(); return; }
  const tool = K.tool;
  if (tool === 'select') {
    if (dbl) { const o = pick(w.x, w.y); if (o) { if (canEditText(o)) { select([o.id]); startEdit(o.id); } return; } startNewText(w); return; }
    const hd = handleAt(p.x, p.y);
    if (hd) { beginHandle(hd, p, w, e); return; }
    const o = pick(w.x, w.y, ptr.touch ? 10 : 6);
    if (o) {
      if (e.shiftKey || e.metaKey || e.ctrlKey) { toggleSel(o.id); return; }
      if (!K.sel.has(o.id)) select([o.id]);
      mode = 'move'; g = { sx: p.x, sy: p.y, w0: w, started: false, alt: e.altKey }; return;
    }
    mode = 'marquee'; g = { sx: p.x, sy: p.y, w0: w, add: e.shiftKey, rect: null }; if (!e.shiftKey) clearSel(); return;
  }
  if (tool === 'pen' || tool === 'highlighter') { startStroke(w, e); return; }
  if (tool === 'eraser') { mode = 'erase'; g = { before: new Map() }; eraseAt(w); return; }
  if (tool === 'sticky' || tool === 'text' || tool === 'shape') { mode = 'place'; g = { sx: p.x, sy: p.y, w0: w, rect: null }; return; }
  if (tool === 'connector') { mode = 'connect'; const s = snapTo(w.x, w.y); g = { from: s ? { x: s.x, y: s.y, shapeId: s.shapeId, side: s.side } : { x: w.x, y: w.y }, to: null, sx: p.x, sy: p.y }; return; }
  if (tool === 'stamp') { placeStamp(w); return; }
}
function move(e) {
  const p = evPos(e); ptr.touch = e.pointerType === 'touch';
  const t = ptrs.get(e.pointerId); if (t) { t.x = p.x; t.y = p.y; }
  const w = s2w(p.x, p.y); ptr.x = p.x; ptr.y = p.y; ptr.w = w; ptr.in = true; sendAware();
  if (mode === 'pinch') { doPinch(); return; }
  if (!mode) { if (K.tool === 'select' && e.pointerType === 'mouse') { const o = pick(w.x, w.y); const id = o && !K.sel.has(o.id) ? o.id : null; if (id !== hoverId) { hoverId = id; redraw(); } const hd = handleAt(p.x, p.y); cv.style.cursor = hd ? (hd.h.rot ? 'grab' : 'nwse-resize') : (o ? 'move' : 'default'); } if (K.tool === 'stamp' || K.tool === 'shape' || K.tool === 'sticky' || K.tool === 'text') redraw(); return; }
  if (mode === 'pan') { K.view.x = g.vx - (p.x - g.sx) / K.view.z; K.view.y = g.vy - (p.y - g.sy) / K.view.z; viewChanged(); return; }
  if (mode === 'stroke') { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of (evs.length ? evs : [e])) addStrokePoint(s2w(...Object.values(evPos(ev)))); redraw(); return; }
  if (mode === 'erase') { eraseAt(w); return; }
  if (mode === 'marquee') { g.rect = { x0: Math.min(g.w0.x, w.x), y0: Math.min(g.w0.y, w.y), x1: Math.max(g.w0.x, w.x), y1: Math.max(g.w0.y, w.y) }; marqueeSelect(); redraw(); return; }
  if (mode === 'place') { if (Math.hypot(p.x - g.sx, p.y - g.sy) > 8) g.rect = { x0: Math.min(g.w0.x, w.x), y0: Math.min(g.w0.y, w.y), x1: Math.max(g.w0.x, w.x), y1: Math.max(g.w0.y, w.y) }; redraw(); return; }
  if (mode === 'connect') { const s = snapTo(w.x, w.y); g.to = s ? { x: s.x, y: s.y, shapeId: s.shapeId, side: s.side } : { x: w.x, y: w.y }; g.far = Math.hypot(p.x - g.sx, p.y - g.sy) > 8; redraw(); return; }
  if (mode === 'move') return doMove(p, w, e);
  if (mode === 'resize') return doResize(w, e);
  if (mode === 'rotate') return doRotate(w, e);
  if (mode === 'epend') return doEndpoint(w);
}
function up(e) {
  ptrs.delete(e.pointerId);
  if (mode === 'pinch') { if (ptrs.size < 2) { mode = null; g = null; } return; }
  const p = evPos(e), w = s2w(p.x, p.y);
  const m = mode; mode = null; setCursor();
  if (m === 'stroke') finishStroke();
  else if (m === 'erase') { if (g.before.size) commit(g.before); }
  else if (m === 'marquee') { /* Auswahl steht bereits */ }
  else if (m === 'place') finishPlace(w);
  else if (m === 'connect') finishConnect();
  else if (m === 'move' || m === 'resize' || m === 'rotate' || m === 'epend') { flushLive(); if (g && g.before) commit(g.before); }
  g = null; redraw();
}
function cancelGesture() { if (mode === 'stroke' && g) { emit({ t: 'del', ids: [g.id] }); } mode = null; g = null; }

// ---------- Pinch (zwei Finger) ----------
function startPinch() {
  if (mode === 'stroke' && g) { emit({ t: 'del', ids: [g.id] }); }
  else if (mode === 'move' || mode === 'resize' || mode === 'rotate') flushLive();
  const [a, b] = [...ptrs.values()]; mode = 'pinch';
  g = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
}
function doPinch() {
  const [a, b] = [...ptrs.values()]; if (!b) return;
  const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  K.view.x -= (cx - g.cx) / K.view.z; K.view.y -= (cy - g.cy) / K.view.z;
  zoomAt(cx, cy, d / g.d); g.d = d; g.cx = cx; g.cy = cy; viewChanged();
}

// ---------- Stift ----------
function startStroke(w, e) {
  const tool = K.tool, d = K.defaults[tool === 'pen' ? 'pen' : 'highlighter'];
  const id = uid(); g = { id, last: w, sent: 0, timer: null, before: new Map([[id, null]]), min: 1.4 / K.view.z };
  const o = { id, type: 'stroke', live: true, pts: [round(w.x), round(w.y)], color: d.color, width: d.width, style: d.style, opacity: d.opacity };
  emit({ t: 'put', o }); g.sent = 2; mode = 'stroke';
  const press = e.pressure && e.pointerType === 'pen' ? e.pressure : 1; void press;
}
const round = v => Math.round(v * 10) / 10;
function addStrokePoint(w) {
  const o = K.objects[g.id]; if (!o) return;
  if (Math.hypot(w.x - g.last.x, w.y - g.last.y) < g.min) return;
  g.last = w; o.pts.push(round(w.x), round(w.y));
  if (!g.timer) g.timer = setTimeout(flushStroke, 40);
}
function flushStroke() {
  if (!g || !g.id) return; g.timer = null; const o = K.objects[g.id]; if (!o) return;
  if (o.pts.length > g.sent) { K.net && K.net.send({ t: 'add', id: g.id, at: g.sent, pts: o.pts.slice(g.sent) }); g.sent = o.pts.length; }
}
function finishStroke() {
  const id = g.id; clearTimeout(g.timer); flushStroke();
  if (!K.objects[id]) return;
  K.net && K.net.send({ t: 'fin', id }); applyLocal({ t: 'fin', id }); commit(g.before);
}

// ---------- Radierer ----------
function eraseAt(w) {
  const tol = 9 / K.view.z, del = [];
  for (const id of K.order) { const o = K.objects[id]; if (o && o.type === 'stroke' && !o.locked && hit(o, w.x, w.y, tol, K.objects)) del.push(id); }
  if (!del.length) return;
  for (const id of del) if (!g.before.has(id)) g.before.set(id, snapshotOf([id]).get(id));
  emit({ t: 'del', ids: del });
}

// ---------- Rahmen aufziehen ----------
function marqueeSelect() {
  const r = g.rect; if (!r) return; const ids = [];
  for (const id of K.order) { const o = K.objects[id], b = worldBounds(o, K.objects); if (b.x1 >= r.x0 && b.x0 <= r.x1 && b.y1 >= r.y0 && b.y0 <= r.y1) ids.push(id); }
  select(ids, g.add);
}

// ---------- Neues platzieren ----------
export function placeDefaults(tool) {
  if (tool === 'sticky') return { type: 'sticky', w: 200, h: 200, bg: K.defaults.sticky.bg, fontSize: K.defaults.sticky.fontSize, text: '' };
  if (tool === 'text') { const d = K.defaults.text; return { type: 'text', w: 260, h: 40, text: '', ink: d.ink, fontSize: d.fontSize, bold: d.bold, italic: d.italic, underline: d.underline, strike: d.strike, align: d.align, ...(d.hl ? { hl: d.hl } : {}) }; }
  const d = K.defaults.shape, def = shapeDef(K.opt.shape), sz = (def && def.size) || [170, 110];
  const o = { type: 'shape', shape: K.opt.shape, w: sz[0], h: sz[1], fill: d.fill, line: d.line, border: d.border, borderWidth: d.borderWidth, fontSize: d.fontSize, text: '' };
  if (K.opt.shape === 'custom' && K.opt.custom) { o.shapeSvg = K.opt.custom.svg; o.shapeViewBox = K.opt.custom.viewBox; o.w = o.h = 150; }
  return o;
}
function finishPlace(w) {
  const tool = K.tool, o = placeDefaults(tool), r = g.rect, def = shapeDef(K.opt.shape);
  if (r && r.x1 - r.x0 > 12 && r.y1 - r.y0 > 12 || (r && tool === 'text' && r.x1 - r.x0 > 40)) {
    o.x = r.x0; o.y = r.y0; o.w = r.x1 - r.x0; o.h = Math.max(24, r.y1 - r.y0);
    if (tool === 'shape' && def && def.lockAspect) { const s = Math.max(o.w, o.h); o.w = o.h = s; }
    if (tool === 'text') o.h = 40;
  } else { o.x = g.w0.x - o.w / 2; o.y = g.w0.y - (tool === 'text' ? 20 : o.h / 2); }
  const id = create(o); if (!id) return;
  select([id]); K.tool = 'select'; emitEv('tool');
  startEdit(id, { isNew: true });
}
function startNewText(w) {
  const o = placeDefaults('text'); o.x = w.x - 20; o.y = w.y - 16; const id = create(o); if (id) { select([id]); startEdit(id, { isNew: true }); }
}
function placeStamp(w) {
  const s = K.opt.stamp; if (!s) return; const size = 84;
  const o = { type: 'stamp', x: w.x - size / 2, y: w.y - size / 2, w: size, h: size, rot: 0 }; if (s.emoji) o.emoji = s.emoji; else o.mark = s.mark;
  create(o);
}
export function placeCenter(o) { const c = viewCenterWorld(); o.x = c.x - o.w / 2; o.y = c.y - o.h / 2; return create(o); }

// ---------- Verbinder ----------
function finishConnect() {
  if (!g.far || !g.to) return;
  const d = K.defaults.connector, kind = K.opt.conn, caps = { line: ['none', 'none'], arrow: ['none', 'arrow'], elbow: ['none', 'arrow'], block: ['none', 'arrow'], blockOutline: ['none', 'triangle'] }[kind] || ['none', 'arrow'];
  const o = { type: 'connector', kind, from: g.from, to: g.to, color: d.color, width: kind.startsWith('block') ? Math.max(d.width, 4) : d.width, style: d.style, startCap: caps[0], endCap: caps[1] };
  const id = create(o); if (id) { select([id]); K.tool = 'select'; emitEv('tool'); }
}
function doEndpoint(w) {
  const o = obj(g.id); if (!o) return;
  const s = snapTo(w.x, w.y, null), e = s ? { x: s.x, y: s.y, shapeId: s.shapeId, side: s.side } : { x: w.x, y: w.y };
  liveOp('ep:' + g.id, { t: 'upd', id: g.id, p: { [g.end]: e } }); g.snap = s;
}

// ---------- Verschieben ----------
function doMove(p, w, e) {
  if (!g.started) {
    if (Math.hypot(p.x - g.sx, p.y - g.sy) < 4) return; g.started = true;
    let ids = unlocked([...K.sel]); if (!ids.length) { mode = null; return; }
    if (g.alt) { const before = new Map(); ids = duplicate(ids, 0, 0); select(ids); void before; }
    g.ids = ids; g.before = snapshotOf(ids); g.base = Object.fromEntries(ids.map(id => [id, snap(K.objects[id])]));
    g.moving = new Set(ids);
  }
  let dx = w.x - g.w0.x, dy = w.y - g.w0.y;
  if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  const only = g.ids.length === 1 && g.base[g.ids[0]].type === 'connector';
  for (const id of g.ids) {
    const b = g.base[id];
    if (b.type === 'connector') {
      const mv = en => { const keep = en.shapeId && g.moving.has(en.shapeId) && !only; const r = { x: en.x + dx, y: en.y + dy }; if (keep) { r.shapeId = en.shapeId; r.side = en.side; } return r; };
      const fa = b.from.shapeId && !g.moving.has(b.from.shapeId) || only ? endPoint(K.objects, b.from) : b.from, ta = b.to.shapeId && !g.moving.has(b.to.shapeId) || only ? endPoint(K.objects, b.to) : b.to;
      const f = only ? { x: fa.x + dx, y: fa.y + dy } : mv(b.from.shapeId && !g.moving.has(b.from.shapeId) ? { x: fa.x, y: fa.y } : b.from);
      const t = only ? { x: ta.x + dx, y: ta.y + dy } : mv(b.to.shapeId && !g.moving.has(b.to.shapeId) ? { x: ta.x, y: ta.y } : b.to);
      liveOp(id, { t: 'upd', id, p: { from: f, to: t } });
    } else liveOp(id, { t: 'upd', id, p: { x: b.x + dx, y: b.y + dy } });
  }
}

// ---------- Größe ändern / Drehen ----------
function beginHandle({ sg, h }, p, w, e) {
  const ids = unlocked([...K.sel]); if (!ids.length) return;
  const before = snapshotOf(ids), base = Object.fromEntries(ids.map(id => [id, snap(K.objects[id])]));
  if (sg.kind === 'conn') { mode = 'epend'; g = { id: sg.o.id, end: h.id, before }; return; }
  if (h.rot) {
    const c = sg.kind === 'box' ? center(sg.o) : { x: (sg.b.x0 + sg.b.x1) / 2, y: (sg.b.y0 + sg.b.y1) / 2 };
    mode = 'rotate'; g = { ids, base, before, c, a0: Math.atan2(w.y - c.y, w.x - c.x), sg }; return;
  }
  mode = 'resize';
  if (sg.kind === 'box') { const o = sg.o; g = { ids, base, before, kind: 'box', h: h.id, b0: { ...base[o.id], h: H(o) }, id: o.id }; }
  else {
    const b = sg.b, opp = { nw: [b.x1, b.y1], ne: [b.x0, b.y1], se: [b.x0, b.y0], sw: [b.x1, b.y0] }[h.id], hp = { nw: [b.x0, b.y0], ne: [b.x1, b.y0], se: [b.x1, b.y1], sw: [b.x0, b.y1] }[h.id];
    g = { ids, base, before, kind: 'multi', anchor: { x: opp[0], y: opp[1] }, hp: { x: hp[0], y: hp[1] } };
  }
}
function doResize(w, e) {
  if (g.kind === 'multi') {
    const a = g.anchor, v0x = g.hp.x - a.x, v0y = g.hp.y - a.y, v1x = w.x - a.x, v1y = w.y - a.y;
    const s = Math.max(0.05, (v1x * v0x + v1y * v0y) / (v0x * v0x + v0y * v0y));
    return applyGroup(g, p => ({ x: a.x + (p.x - a.x) * s, y: a.y + (p.y - a.y) * s }), s, 0);
  }
  const b = g.b0, o = obj(g.id); if (!o) return;
  const rb = { x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot || 0, type: b.type, text: b.text, fontSize: b.fontSize, bold: b.bold, italic: b.italic };
  const lp = toLocal(rb, w.x, w.y), h = g.h, def = b.type === 'shape' ? shapeDef(b.shape) : null;
  let x0 = 0, x1 = b.w, y0 = 0, y1 = b.h; const minW = 24, minH = 20;
  if (h.includes('w')) x0 = Math.min(lp.x, x1 - minW); if (h.includes('e')) x1 = Math.max(lp.x, x0 + minW);
  if (h.includes('n')) y0 = Math.min(lp.y, y1 - minH); if (h.includes('s')) y1 = Math.max(lp.y, y0 + minH);
  const corner = h.length === 2, lock = (def && def.lockAspect) || b.type === 'stamp' || b.type === 'image' && corner || (corner && b.type === 'text') || (e.shiftKey && corner);
  if (lock && corner) {
    const s = Math.max((x1 - x0) / b.w, (y1 - y0) / b.h);
    const nw = b.w * s, nh = b.h * s; if (h.includes('w')) x0 = x1 - nw; else x1 = x0 + nw; if (h.includes('n')) y0 = y1 - nh; else y1 = y0 + nh;
  }
  const p = { w: x1 - x0, h: y1 - y0 };
  if (b.type === 'text') { delete p.h; if (corner) p.fontSize = Math.max(8, (b.fontSize || 24) * (x1 - x0) / b.w); }
  if (b.type === 'sticky' && b.fontSize && corner && lock) p.fontSize = Math.max(8, b.fontSize * (x1 - x0) / b.w);
  const tmp = { ...b, ...p, _lay: null }; const nh = b.type === 'text' ? H(tmp) : p.h;
  const tl = toWorld(rb, x0, y0), rr = (b.rot || 0) * DEG;
  const cx = tl.x + (p.w / 2) * Math.cos(rr) - (nh / 2) * Math.sin(rr), cy = tl.y + (p.w / 2) * Math.sin(rr) + (nh / 2) * Math.cos(rr);
  p.x = cx - p.w / 2; p.y = cy - nh / 2;
  liveOp(g.id, { t: 'upd', id: g.id, p });
}
function doRotate(w, e) {
  let d = (Math.atan2(w.y - g.c.y, w.x - g.c.x) - g.a0) / DEG;
  if (g.ids.length === 1 && g.base[g.ids[0]].type !== 'connector') {
    let r = (g.base[g.ids[0]].rot || 0) + d; if (e.shiftKey || true) { const sn = Math.round(r / 15) * 15; if (e.shiftKey || Math.abs(sn - r) < 3) r = sn; }
    liveOp(g.ids[0], { t: 'upd', id: g.ids[0], p: { rot: ((r % 360) + 360) % 360 } }); return;
  }
  if (e.shiftKey) d = Math.round(d / 15) * 15;
  const c = g.c, cs = Math.cos(d * DEG), sn = Math.sin(d * DEG);
  applyGroup(g, p => ({ x: c.x + (p.x - c.x) * cs - (p.y - c.y) * sn, y: c.y + (p.x - c.x) * sn + (p.y - c.y) * cs }), 1, d);
}
function applyGroup(gs, T, s, dRot) {
  for (const id of gs.ids) {
    const b = gs.base[id];
    if (b.type === 'connector') {
      const f = T(b.from), t = T(b.to);
      liveOp(id, { t: 'upd', id, p: { from: { ...b.from, x: f.x, y: f.y }, to: { ...b.to, x: t.x, y: t.y } } }); continue;
    }
    const bh = H({ ...b, _lay: null }), c = T({ x: b.x + b.w / 2, y: b.y + bh / 2 });
    const p = { w: Math.max(4, b.w * s) };
    if (b.type === 'text') { if (s !== 1) p.fontSize = Math.max(8, (b.fontSize || 24) * s); } else p.h = Math.max(4, b.h * s);
    if (b.type === 'sticky' && b.fontSize && s !== 1) p.fontSize = Math.max(8, b.fontSize * s);
    p.rot = (((b.rot || 0) + dRot) % 360 + 360) % 360;
    const tmp = { ...b, ...p, _lay: null }, nh = b.type === 'text' ? H(tmp) : p.h;
    p.x = c.x - p.w / 2; p.y = c.y - nh / 2;
    liveOp(id, { t: 'upd', id, p });
  }
}

// ---------- Textbearbeitung ----------
export const canEditText = o => ['sticky', 'text', 'shape', 'connector'].includes(o.type);
function labelRect(o) {                                  // Textfläche des Objekts (lokale Koordinaten)
  if (o.type === 'sticky') return { x: 14, y: 12, w: o.w - 28, h: o.h - 24, fs: o.fontSize || 20 };
  if (o.type === 'shape') { const def = shapeDef(o.shape), ins = (def && def.inset) || [0, 0, 0, 0]; return { x: o.w * ins[3] + 10, y: o.h * ins[0] + 8, w: o.w * (1 - ins[1] - ins[3]) - 20, h: o.h * (1 - ins[0] - ins[2]) - 16, fs: o.fontSize || 20 }; }
  return null;
}
export function startEdit(id, opts = {}) {
  const o = obj(id); if (!o || !canEditText(o) || o.locked) return;
  flushLive();
  edit = { id, isNew: !!opts.isNew, single: o.type === 'connector', before: opts.isNew ? new Map([[id, null]]) : snapshotOf([id]) };
  K.editing = id; o._hide = o.type !== 'connector';
  editor.value = o.type === 'connector' ? (o.label || '') : (o.text || ''); editor.hidden = false;
  placeEditor(); redraw(); emitEv('edit'); sendAware(true);
  const f = () => { try { editor.focus({ preventScroll: true }); editor.setSelectionRange(editor.value.length, editor.value.length); } catch {} };
  f(); setTimeout(() => { if (edit && document.activeElement !== editor) f(); }, 30);   // sofort (iPad-Tastatur braucht die Geste), zur Sicherheit nochmal
}
export function endEdit(save) {
  if (!edit) return; const { id, isNew, before } = edit, o = obj(id); edit = null; K.editing = null; editor.hidden = true; editor.blur();
  if (o) { delete o._hide; flushLive(); if (o.type === 'text' && !(o.text || '').trim()) { emit({ t: 'del', ids: [id] }); clearSel(); } else if (save) commit(isNew ? before : before); }
  redraw(); emitEv('edit'); sendAware(true);
}
function onEditInput() {
  if (!edit) return; const o = obj(edit.id); if (!o) return;
  if (o.type === 'connector') liveOp('txt:' + o.id, { t: 'upd', id: o.id, p: { label: editor.value.slice(0, 200) } });
  else liveOp('txt:' + o.id, { t: 'upd', id: o.id, p: { text: editor.value.slice(0, 20000) } });
  placeEditor(); redraw();
}
function placeEditor() {
  if (!edit) return; const o = obj(edit.id); if (!o) return; const z = K.view.z, st = editor.style;
  if (o.type === 'connector') {
    const pts = connectorPath(K.objects, o), a = pts[0], b = pts[pts.length - 1], mid = w2s((a.x + b.x) / 2, (a.y + b.y) / 2);
    st.left = mid.x - 80 + 'px'; st.top = mid.y - 14 + 'px'; st.width = '160px'; st.height = '28px'; st.transform = 'none'; st.font = `600 15px ${FONT}`; st.textAlign = 'center'; st.padding = '4px'; st.background = '#fff'; st.border = '1px solid #635bff'; st.borderRadius = '8px'; st.color = '#1f2937'; return;
  }
  const h = H(o), tl = w2s(o.x, o.y); st.border = 'none'; st.borderRadius = '0'; st.background = 'transparent'; st.transformOrigin = 'center center';
  if (o.type === 'text') {
    const L = textLayout(o); st.left = tl.x + 'px'; st.top = tl.y + 'px'; st.width = o.w * z + 'px'; st.height = h * z + 'px'; st.padding = L.pad * z + 'px'; st.lineHeight = L.lh * z + 'px';
    st.font = `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${L.fs * z}px/${L.lh * z}px ${FONT}`; st.textAlign = o.align || 'left'; st.color = o.ink || '#0e1116';
    st.textDecoration = [o.underline ? 'underline' : '', o.strike ? 'line-through' : ''].join(' ').trim() || 'none';
  } else {
    const r = labelRect(o), f = fitLayout({ ...o, text: editor.value, _fit: null }, r.w, r.h, r.fs), th = f.lines.length * f.lh;
    const pad = Math.max(0, (r.h - th) / 2) * z;
    st.left = tl.x + r.x * z + 'px'; st.top = tl.y + r.y * z + 'px'; st.width = r.w * z + 'px'; st.height = r.h * z + 'px'; st.padding = pad + 'px 0 0 0';
    st.font = `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${f.fs * z}px/${f.lh * z}px ${FONT}`; st.textAlign = o.type === 'sticky' ? (o.align || 'left') : 'center'; st.color = o.ink || '#1f2937';
    st.textDecoration = [o.underline ? 'underline' : '', o.strike ? 'line-through' : ''].join(' ').trim() || 'none';
  }
  st.transform = `rotate(${o.rot || 0}deg)`;
  if (o.type !== 'text') st.transformOrigin = `${(o.w / 2 - labelRect(o).x) * z}px ${(h / 2 - labelRect(o).y) * z}px`;
}

// ---------- Anwesenheit ----------
export function sendAware(now) {
  const run = () => {
    awT = null; if (!K.net) return;
    const s = { sel: [...K.sel], tool: K.tool, ed: K.editing || undefined, vx: K.view.x, vy: K.view.y, vw: W / K.view.z, vh: Hh / K.view.z };
    if (ptr.in) { s.x = ptr.w.x; s.y = ptr.w.y; }
    if (K.chat) s.chat = K.chat;
    const k = JSON.stringify(s); if (k === awLast) return; awLast = k; K.net.aware(s);
  };
  if (now) { clearTimeout(awT); run(); } else if (!awT) awT = setTimeout(run, 50);
}

// ---------- Zeichnen ----------
function loop() { if (K.dirty) { K.dirty = false; try { draw(); } catch (e) { console.error(e); } } requestAnimationFrame(loop); }
const cssVar = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
function draw() {
  const z = K.view.z;
  if (K.follow) { const a = K.aw.get(K.follow); if (a && a.vw) { const nz = Math.min(5, Math.max(0.08, Math.min(W / a.vw, Hh / a.vh))); K.view.z = nz; K.view.x = a.vx + a.vw / 2 - W / nz / 2; K.view.y = a.vy + a.vh / 2 - Hh / nz / 2; } }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = cssVar('--board', '#f6f7f9'); ctx.fillRect(0, 0, W, Hh);
  ctx.setTransform(dpr * K.view.z, 0, 0, dpr * K.view.z, -K.view.x * K.view.z * dpr, -K.view.y * K.view.z * dpr);
  if (K.grid) drawGrid(ctx, K.view, W, Hh, cssVar('--dot', '#c9ced6'));
  const vis = { x0: K.view.x - 80, y0: K.view.y - 80, x1: K.view.x + W / K.view.z + 80, y1: K.view.y + Hh / K.view.z + 80 };
  for (const id of K.order) {
    const o = K.objects[id]; if (!o) continue;
    const b = worldBounds(o, K.objects); if (b.x1 < vis.x0 || b.x0 > vis.x1 || b.y1 < vis.y0 || b.y0 > vis.y1) continue;
    drawObject(ctx, o, K.objects, redraw);
  }
  drawWorldOverlays();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScreenOverlays();
  if (edit) placeEditor();
  emitEv('frame'); void z;
}
function drawWorldOverlays() {
  const z = K.view.z;
  if (mode === 'connect' && g && g.to) {
    ctx.save(); ctx.strokeStyle = '#635bff'; ctx.lineWidth = 2 / z; ctx.setLineDash([6 / z, 5 / z]);
    const pts = connectorPath(K.objects, { kind: K.opt.conn, from: g.from, to: g.to }); ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore();
  }
  if ((mode === 'connect' || mode === 'epend') && (K.tool === 'connector' || mode === 'epend')) drawAnchors(ptr.w);
  if (K.tool === 'connector' && !mode && ptr.in) drawAnchors(ptr.w);
  if (g && g.rect && (mode === 'marquee' || mode === 'place')) {
    const r = g.rect; ctx.save(); ctx.lineWidth = 1.5 / z;
    if (mode === 'marquee') { ctx.fillStyle = 'rgba(99,91,255,.10)'; ctx.strokeStyle = '#635bff'; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); } else { ctx.strokeStyle = '#635bff'; ctx.setLineDash([6 / z, 4 / z]); }
    ctx.strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); ctx.restore();
  }
  if (K.tool === 'stamp' && K.opt.stamp && ptr.in && !mode && !ptr.touch) {
    ctx.save(); ctx.globalAlpha = 0.65; const s = K.opt.stamp, S = 84;
    drawObject(ctx, s.emoji ? { type: 'stamp', emoji: s.emoji, x: ptr.w.x - S / 2, y: ptr.w.y - S / 2, w: S, h: S } : { type: 'stamp', mark: s.mark, x: ptr.w.x - S / 2, y: ptr.w.y - S / 2, w: S, h: S }, K.objects, redraw); ctx.restore();
  }
  // Auswahl-Hervorhebung unter den Griffen
  ctx.save(); ctx.lineWidth = 1.5 / z;
  for (const id of K.sel) {
    const o = K.objects[id]; if (!o) continue; ctx.strokeStyle = o.locked ? '#9aa0ab' : '#635bff';
    if (o.type === 'connector') { const pts = connectorPath(K.objects, o); ctx.globalAlpha = .5; ctx.lineWidth = ((o.width || 3) + 6) / z * z; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.strokeStyle = '#635bff'; ctx.lineWidth = (o.width || 3) + 6 / z; ctx.globalAlpha = .25; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1.5 / z; continue; }
    const c = corners(o); ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); if (o.locked) ctx.setLineDash([5 / z, 4 / z]); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  if (hoverId && K.objects[hoverId]) { const o = K.objects[hoverId]; ctx.save(); ctx.strokeStyle = 'rgba(99,91,255,.55)'; ctx.lineWidth = 1.5 / z; if (o.type !== 'connector') { const c = corners(o); ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.stroke(); } ctx.restore(); }
  // Auswahl der anderen
  for (const [cid, a] of K.aw) {
    const pe = K.peers.get(cid); if (!pe || !a.sel) continue; ctx.save(); ctx.strokeStyle = pe.color; ctx.lineWidth = 2 / z; ctx.setLineDash([7 / z, 4 / z]);
    for (const id of a.sel) { const o = K.objects[id]; if (!o || o.type === 'connector') continue; const c = corners(o); ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.stroke(); }
    ctx.restore();
  }
}
function drawAnchors(w) {
  const z = K.view.z, s = snapTo(w.x, w.y); if (!s) return; const o = K.objects[s.shapeId]; if (!o) return;
  ctx.save(); for (const side of ['top', 'right', 'bottom', 'left']) { const p = sidePoint(o, side); ctx.beginPath(); ctx.arc(p.x, p.y, 6 / z, 0, 7); ctx.fillStyle = side === s.side ? '#635bff' : '#fff'; ctx.fill(); ctx.lineWidth = 2 / z; ctx.strokeStyle = '#635bff'; ctx.stroke(); } ctx.restore();
}
function nameTag(text, x, y, color) {
  ctx.font = `600 12px ${FONT}`; const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = color; roundRect(x, y, w, 20, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 6, y + 10.5);
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawScreenOverlays() {
  const sg = !edit && mode !== 'pinch' ? selectionGeom() : null;
  if (sg && !(mode === 'stroke')) {
    const locked = selObjs().every(o => o.locked);
    if (sg.poly && sg.kind === 'multi') { ctx.save(); ctx.strokeStyle = '#635bff'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.beginPath(); sg.poly.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.stroke(); ctx.restore(); }
    if (!locked) {
      const rot = sg.handles.find(h => h.rot);
      if (rot && sg.poly) { const top = sg.kind === 'box' ? { x: (sg.poly[0].x + sg.poly[1].x) / 2, y: (sg.poly[0].y + sg.poly[1].y) / 2 } : { x: rot.x, y: rot.y + 30 }; ctx.save(); ctx.strokeStyle = '#635bff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(rot.x, rot.y); ctx.stroke(); ctx.restore(); }
      for (const h of sg.handles) {
        ctx.beginPath(); ctx.arc(h.x, h.y, h.rot ? 8 : (sg.kind === 'conn' ? 7 : 6), 0, 7); ctx.fillStyle = h.rot ? '#635bff' : '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#635bff'; ctx.stroke();
        if (h.rot) { ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(h.x, h.y, 3.2, -2.4, 2.6); ctx.stroke(); ctx.restore(); }
      }
    }
    if (sg.kind === 'box' && sg.o.locked) { const p = sg.poly[1]; ctx.fillStyle = '#6b7280'; ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText('gesperrt', p.x + 6, p.y - 6); }
  }
  // Cursor der anderen
  for (const [cid, a] of K.aw) {
    const pe = K.peers.get(cid); if (!pe) continue;
    if (a.x != null) {
      const s = w2s(a.x, a.y);
      if (s.x > -40 && s.y > -40 && s.x < W + 40 && s.y < Hh + 40) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.fillStyle = pe.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.4, 13); ctx.lineTo(8, 20.5); ctx.lineTo(10.6, 19.4); ctx.lineTo(7, 12); ctx.lineTo(12.4, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        nameTag(pe.name + (a.ed ? ' schreibt …' : ''), s.x + 12, s.y + 18, pe.color);
        if (a.chat) { ctx.font = `500 14px ${FONT}`; const w = ctx.measureText(a.chat).width + 18; ctx.fillStyle = pe.color; roundRect(s.x + 12, s.y + 42, w, 28, 14); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(a.chat, s.x + 21, s.y + 56.5); }
      }
    }
    for (const id of a.sel || []) { const o = K.objects[id]; if (!o || o.type === 'connector') continue; const c = corners(o).map(p => w2s(p.x, p.y)); const top = c.reduce((m, p) => p.y < m.y ? p : m, c[0]); nameTag(pe.name, top.x - 4, top.y - 24, pe.color); break; }
  }
  // eigene Cursor-Nachricht
  if (K.chat && ptr.in) { ctx.font = `500 14px ${FONT}`; const w = ctx.measureText(K.chat).width + 18; ctx.fillStyle = K.me.color; roundRect(ptr.x + 14, ptr.y + 18, w, 28, 14); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(K.chat, ptr.x + 23, ptr.y + 32.5); }
}

// ---------- Export ----------
export async function renderExport({ ids, bg = 'grid', scale = 2, pad = 40 }) {
  const list = (ids && ids.length ? ids : K.order).map(obj).filter(Boolean); if (!list.length) return null;
  const b = unionBounds(list, K.objects); b.x0 -= pad; b.y0 -= pad; b.x1 += pad; b.y1 += pad;
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0, s = Math.min(scale, 8000 / Math.max(bw, bh));
  const c = document.createElement('canvas'); c.width = Math.ceil(bw * s); c.height = Math.ceil(bh * s);
  const x = c.getContext('2d'); x.setTransform(s, 0, 0, s, -b.x0 * s, -b.y0 * s);
  if (bg !== 'transparent') { x.fillStyle = '#ffffff'; x.fillRect(b.x0, b.y0, bw, bh); }
  if (bg === 'grid') drawGrid(x, { x: b.x0, y: b.y0, z: 1 }, bw, bh, '#cfd3da');
  await new Promise(r => setTimeout(r, 30));
  const ordered = list.map(o => o.id).sort((a, c2) => K.order.indexOf(a) - K.order.indexOf(c2));
  for (const id of ordered) { const o = K.objects[id]; const hide = o._hide; delete o._hide; drawObject(x, o, K.objects, null); if (hide) o._hide = hide; }
  return c;
}
export { getImage, fontOf };
