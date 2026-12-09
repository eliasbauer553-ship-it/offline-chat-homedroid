/* Komuboard-Kern: Datenmodell, Prüfung und Anwenden von Operationen.
   Läuft identisch im Server (require) und im Browser (window.KomuOps), damit beide Seiten
   immer denselben Stand berechnen. Konflikte: letzte Änderung je Feld gewinnt (Reihenfolge = Server). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KomuOps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TYPES = ['stroke', 'sticky', 'text', 'shape', 'connector', 'stamp', 'image'];
  const MAX_OBJECTS = 6000, MAX_PTS = 40000, MAX_TEXT = 20000, MAX_SVG = 16384;
  const COORD = 1e6;
  const isNum = (v, lo = -COORD, hi = COORD) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const isStr = (v, max) => typeof v === 'string' && v.length <= max;
  const COLOR = /^(#[0-9a-fA-F]{3,8}|transparent)$/;
  const isColor = v => typeof v === 'string' && COLOR.test(v);
  const oneOf = list => v => list.includes(v);
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const CAPS = ['none', 'line', 'arrow', 'triangle', 'circle', 'diamond'];

  const cleanEnd = e => {
    if (!e || typeof e !== 'object' || !isNum(e.x) || !isNum(e.y)) return undefined;
    const o = { x: e.x, y: e.y };
    if (isStr(e.shapeId, 40) && SIDES.includes(e.side)) { o.shapeId = e.shapeId; o.side = e.side; }
    return o;
  };
  const cleanSvg = s => {
    if (!isStr(s, MAX_SVG) || !s) return undefined;
    if (/<\s*(script|foreignObject|image|use|iframe|style|a)\b|\son\w+\s*=|javascript:|data:|href\s*=|url\s*\(|@import/i.test(s)) return undefined;
    return s;
  };
  // Feldprüfer: liefern bereinigten Wert oder undefined (= Feld verwerfen)
  const FIELDS = {
    x: v => isNum(v) ? v : undefined, y: v => isNum(v) ? v : undefined,
    w: v => isNum(v, 1, 100000) ? v : undefined, h: v => isNum(v, 0.001, 100000) ? v : undefined,
    rot: v => isNum(v, -3600, 3600) ? v : undefined,
    pts: v => Array.isArray(v) && v.length <= MAX_PTS && v.length % 2 === 0 && v.every(n => isNum(n, -COORD, COORD)) ? v : undefined,
    live: v => v === true ? true : undefined,
    color: v => isColor(v) ? v : undefined, fill: v => isColor(v) ? v : undefined, bg: v => isColor(v) ? v : undefined,
    ink: v => isColor(v) ? v : undefined, hl: v => isColor(v) ? v : undefined, line: v => isColor(v) ? v : undefined,
    width: v => isNum(v, 0.5, 200) ? v : undefined, borderWidth: v => isNum(v, 0, 40) ? v : undefined,
    size: v => isNum(v, 4, 4000) ? v : undefined, fontSize: v => isNum(v, 6, 400) ? v : undefined,
    opacity: v => isNum(v, 0, 1) ? v : undefined,
    style: v => oneOf(['solid', 'dashed', 'highlight', 'highlight-dashed'])(v) ? v : undefined,
    border: v => oneOf(['solid', 'dashed', 'none'])(v) ? v : undefined,
    kind: v => oneOf(['line', 'arrow', 'elbow', 'block', 'blockOutline'])(v) ? v : undefined,
    startCap: v => CAPS.includes(v) ? v : undefined, endCap: v => CAPS.includes(v) ? v : undefined,
    from: cleanEnd, to: cleanEnd,
    label: v => isStr(v, 200) ? v : undefined,
    text: v => isStr(v, MAX_TEXT) ? v : undefined,
    bold: v => typeof v === 'boolean' ? v : undefined, italic: v => typeof v === 'boolean' ? v : undefined,
    underline: v => typeof v === 'boolean' ? v : undefined, strike: v => typeof v === 'boolean' ? v : undefined,
    align: oneOf(['left', 'center', 'right']),
    shape: v => isStr(v, 30) && /^[A-Za-z0-9]+$/.test(v) ? v : undefined,
    shapeSvg: cleanSvg, shapeViewBox: v => isStr(v, 80) && /^[-0-9.eE\s,]+$/.test(v) ? v : undefined,
    emoji: v => isStr(v, 24) && v.length > 0 ? v : undefined,
    mark: v => isStr(v, 30) && /^[a-z-]+$/.test(v) ? v : undefined,
    key: v => isStr(v, 64) && /^[a-f0-9]{64}$/.test(v) ? v : undefined,
    groupId: v => isStr(v, 40) && /^[A-Za-z0-9_-]+$/.test(v) ? v : undefined,
    locked: v => typeof v === 'boolean' ? v : undefined,
    authorId: v => isStr(v, 60) ? v : undefined,
  };
  FIELDS.align = v => ['left', 'center', 'right'].includes(v) ? v : undefined;
  const ID = /^[A-Za-z0-9_-]{6,40}$/;
  const isId = v => typeof v === 'string' && ID.test(v);

  function cleanPatch(p) {
    const out = {};
    if (!p || typeof p !== 'object') return out;
    for (const k of Object.keys(p)) {
      if (!Object.prototype.hasOwnProperty.call(FIELDS, k)) continue;
      const v = p[k];
      if (v === null) { out[k] = null; continue; }          // null = Feld entfernen
      const c = FIELDS[k](v);
      if (c !== undefined) out[k] = c;
    }
    return out;
  }
  function cleanObject(o) {
    if (!o || typeof o !== 'object' || !isId(o.id) || !TYPES.includes(o.type)) return null;
    const c = cleanPatch(o);
    for (const k of Object.keys(c)) if (c[k] === null) delete c[k];
    c.id = o.id; c.type = o.type;
    if (o.type === 'connector') { if (!c.from || !c.to) return null; }
    else if (o.type === 'stroke') { if (!c.pts || c.pts.length < 2) return null; if (!c.live) { for (const k of ['x', 'y', 'w', 'h']) if (c[k] === undefined) return null; } }
    else for (const k of ['x', 'y']) if (c[k] === undefined) return null;
    if (o.type !== 'connector' && o.type !== 'stroke') { if (c.w === undefined) c.w = 100; if (c.h === undefined) c.h = 100; }
    return c;
  }
  // Linienzug (absolut) -> normierte Form mit Rahmen x,y,w,h (alle Objekte sind so Kästen)
  function finalizeStroke(o) {
    if (!o.live) return o;
    const p = o.pts; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), n = [];
    for (let i = 0; i < p.length; i += 2) n.push(+((p[i] - x0) / w).toFixed(4), +((p[i + 1] - y0) / h).toFixed(4));
    const r = Object.assign({}, o, { x: x0, y: y0, w, h, rot: 0, pts: n });
    delete r.live; return r;
  }

  function newDoc() { return { objects: {}, order: [] }; }
  const ownKeys = o => Object.keys(o);

  // Eine Operation anwenden. Rückgabe: bereinigte Operation (zum Weiterleiten) oder null (abgelehnt).
  // ctx.userId: Autor beim Anlegen; ctx.strict: Server (Sperren prüfen, Grenzen erzwingen)
  function apply(doc, op, ctx = {}) {
    if (!op || typeof op !== 'object') return null;
    const strict = !!ctx.strict;
    switch (op.t) {
      case 'put': {
        const o = cleanObject(op.o); if (!o) return null;
        const old = doc.objects[o.id];
        if (strict) {
          if (old && old.locked && !ctx.force) return null;
          if (!old && doc.order.length >= MAX_OBJECTS) return null;
          if (ctx.userId) o.authorId = old ? old.authorId || ctx.userId : ctx.userId;
        }
        doc.objects[o.id] = o;
        if (!old) {
          const idx = Number.isInteger(op.idx) ? Math.max(0, Math.min(doc.order.length, op.idx)) : doc.order.length;
          doc.order.splice(idx, 0, o.id);
        }
        return { t: 'put', o, idx: Number.isInteger(op.idx) ? op.idx : undefined };
      }
      case 'upd': {
        const old = doc.objects[op.id]; if (!old) return null;
        const p = cleanPatch(op.p); if (!ownKeys(p).length) return null;
        delete p.authorId;
        if (strict && old.locked && !ctx.force && ownKeys(p).some(k => k !== 'locked')) return null;
        if (old.type === 'stroke' && (p.pts !== undefined || p.live !== undefined) && !old.live) { delete p.pts; delete p.live; }
        for (const k of ownKeys(p)) { if (p[k] === null) delete old[k]; else old[k] = p[k]; }
        if (old.live === undefined && old.type === 'stroke' && old.w === undefined) return null;
        return { t: 'upd', id: op.id, p };
      }
      case 'add': {                                           // Linienzug beim Zeichnen erweitern (idempotent über "at")
        const old = doc.objects[op.id];
        if (!old || old.type !== 'stroke' || !old.live || !Number.isInteger(op.at) || op.at < 0 || op.at > old.pts.length) return null;
        const pts = FIELDS.pts(op.pts); if (!pts || old.pts.length + pts.length > MAX_PTS) return null;
        old.pts.length = op.at; for (const n of pts) old.pts.push(n);
        return { t: 'add', id: op.id, at: op.at, pts };
      }
      case 'fin': {                                           // Linienzug abschließen (normieren)
        const old = doc.objects[op.id]; if (!old || old.type !== 'stroke' || !old.live) return null;
        const f = finalizeStroke(old); doc.objects[op.id] = f;
        return { t: 'put', o: f };
      }
      case 'del': {
        if (!Array.isArray(op.ids)) return null;
        const ids = [];
        for (const id of op.ids.slice(0, 2000)) {
          const o = doc.objects[id]; if (!o) continue;
          if (strict && o.locked && !ctx.force) continue;
          delete doc.objects[id]; ids.push(id);
        }
        if (ids.length) { const s = new Set(ids); doc.order = doc.order.filter(i => !s.has(i)); }
        return ids.length ? { t: 'del', ids } : null;
      }
      case 'front': case 'back': {
        if (!Array.isArray(op.ids)) return null;
        const ids = op.ids.filter(id => doc.objects[id]).slice(0, 2000); if (!ids.length) return null;
        const s = new Set(ids), moved = doc.order.filter(i => s.has(i)), rest = doc.order.filter(i => !s.has(i));
        doc.order = op.t === 'front' ? rest.concat(moved) : moved.concat(rest);
        return { t: op.t, ids };
      }
      case 'batch': {
        if (!Array.isArray(op.ops) || op.ops.length > 3000) return null;
        const out = [];
        for (const sub of op.ops) { if (sub && sub.t === 'batch') continue; const r = apply(doc, sub, ctx); if (r) out.push(r); }
        return out.length ? { t: 'batch', ops: out } : null;
      }
    }
    return null;
  }
  function bbox(o) {                                           // grober Rahmen im Weltkoordinatensystem (ohne Drehung)
    if (o.type === 'connector') return { x: Math.min(o.from.x, o.to.x), y: Math.min(o.from.y, o.to.y), w: Math.abs(o.from.x - o.to.x), h: Math.abs(o.from.y - o.to.y) };
    return { x: o.x, y: o.y, w: o.w || 0, h: o.h || 0 };
  }
  function referencedKeys(doc) { const s = new Set(); for (const id of doc.order) { const o = doc.objects[id]; if (o && o.key) s.add(o.key); } return s; }
  function sanitizeDoc(raw) {                                  // gespeicherten Stand laden (defensiv)
    const d = newDoc(); if (!raw || typeof raw !== 'object') return d;
    for (const id of Array.isArray(raw.order) ? raw.order : []) {
      const o = cleanObject(raw.objects && raw.objects[id]); if (o && !d.objects[o.id]) { d.objects[o.id] = o; d.order.push(o.id); }
    }
    for (const id of d.order) { const o = d.objects[id]; if (o.type === 'stroke' && o.live) d.objects[id] = finalizeStroke(o); }
    return d;
  }
  return { TYPES, MAX_OBJECTS, apply, cleanObject, cleanPatch, finalizeStroke, newDoc, bbox, referencedKeys, sanitizeDoc, isId };
});
