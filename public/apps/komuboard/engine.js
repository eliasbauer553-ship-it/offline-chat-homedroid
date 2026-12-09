// Komuboard-Engine: Geometrie, Textsatz, Treffertest und Zeichnen aller Objekttypen (Canvas 2D).
import { shapeDef, shapeOutlineSvg, parseViewBox, CUSTOM_SHAPE } from './shapes.js';

export const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const mctx = document.createElement('canvas').getContext('2d');
const DEG = Math.PI / 180;

// ---------- Text ----------
export const fontOf = (o, fs) => `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${fs}px ${FONT}`;
export function wrapText(text, font, maxW) {
  mctx.font = font; const lines = [];
  for (const para of String(text || '').split('\n')) {
    const words = para.split(' '); let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (mctx.measureText(t).width <= maxW || !cur) {
        if (!cur && mctx.measureText(w).width > maxW) {            // sehr langes Wort: zeichenweise umbrechen
          let part = '';
          for (const ch of w) { if (mctx.measureText(part + ch).width > maxW && part) { lines.push(part); part = ch; } else part += ch; }
          cur = part;
        } else cur = t;
      } else { lines.push(cur); cur = w; }
    }
    lines.push(cur);
  }
  return lines;
}
export function textLayout(o) {
  const key = [o.text, o.w, o.fontSize, o.bold, o.italic].join('\u0001');
  if (o._lay && o._lay.key === key) return o._lay;
  const fs = o.fontSize || 24, pad = 6, lh = fs * 1.3;
  const lines = wrapText(o.text || '', fontOf(o, fs), Math.max(10, o.w - pad * 2));
  return (o._lay = { key, fs, pad, lh, lines, h: Math.max(lines.length * lh + pad * 2, lh + pad * 2) });
}
export function fitLayout(o, iw, ih, defFs) {
  const key = [o.text, iw, ih, o.fontSize, o.bold, o.italic, defFs].join('\u0001');
  if (o._fit && o._fit.key === key) return o._fit;
  let fs = o.fontSize || defFs, lines, lh;
  for (;;) {
    lh = fs * 1.25; lines = wrapText(o.text || '', fontOf(o, fs), Math.max(10, iw));
    if (lines.length * lh <= ih || fs <= 8) break; fs -= 1;
  }
  return (o._fit = { key, fs, lh, lines });
}
export const H = o => o.type === 'text' ? textLayout(o).h : o.h;

// ---------- Geometrie ----------
export const center = o => ({ x: o.x + o.w / 2, y: o.y + H(o) / 2 });
export function toLocal(o, wx, wy) {
  const c = center(o), a = -(o.rot || 0) * DEG, dx = wx - c.x, dy = wy - c.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a) + o.w / 2, y: dx * Math.sin(a) + dy * Math.cos(a) + H(o) / 2 };
}
export function toWorld(o, lx, ly) {
  const c = center(o), a = (o.rot || 0) * DEG, dx = lx - o.w / 2, dy = ly - H(o) / 2;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
}
export const corners = o => [toWorld(o, 0, 0), toWorld(o, o.w, 0), toWorld(o, o.w, H(o)), toWorld(o, 0, H(o))];
const SIDE_N = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
export function sidePoint(shape, side) {
  const w = shape.w, h = H(shape);
  const l = { top: [w / 2, 0], right: [w, h / 2], bottom: [w / 2, h], left: [0, h / 2] }[side];
  const p = toWorld(shape, l[0], l[1]);
  const a = (shape.rot || 0) * DEG, n = SIDE_N[side];
  return { x: p.x, y: p.y, nx: n[0] * Math.cos(a) - n[1] * Math.sin(a), ny: n[0] * Math.sin(a) + n[1] * Math.cos(a) };
}
export function endPoint(objs, e) {
  const s = e.shapeId && objs[e.shapeId];
  if (s && s.type !== 'connector' && s.type !== 'stroke') return sidePoint(s, e.side);
  return { x: e.x, y: e.y };
}
const snapDir = (nx, ny) => Math.abs(nx) > Math.abs(ny) ? [Math.sign(nx), 0] : [0, Math.sign(ny) || 1];
export function connectorPath(objs, o) {
  const a = endPoint(objs, o.from), b = endPoint(objs, o.to);
  if (o.kind !== 'elbow') return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  const D = 22; let pts;
  if (a.nx !== undefined || b.nx !== undefined) {
    const da = a.nx !== undefined ? snapDir(a.nx, a.ny) : null, db = b.nx !== undefined ? snapDir(b.nx, b.ny) : null;
    const a1 = da ? { x: a.x + da[0] * D, y: a.y + da[1] * D } : a, b1 = db ? { x: b.x + db[0] * D, y: b.y + db[1] * D } : b;
    const horiz = da ? da[0] !== 0 : (db ? db[0] === 0 : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y));
    const corner = horiz ? { x: b1.x, y: a1.y } : { x: a1.x, y: b1.y };
    pts = [a, a1, corner, b1, b];
  } else {
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) { const mx = (a.x + b.x) / 2; pts = [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b]; }
    else { const my = (a.y + b.y) / 2; pts = [a, { x: a.x, y: my }, { x: b.x, y: my }, b]; }
  }
  const out = [];
  for (const p of pts) { const q = { x: p.x, y: p.y }; const l = out[out.length - 1]; if (!l || Math.hypot(l.x - q.x, l.y - q.y) > 0.5) out.push(q); }
  return out;
}
export function worldBounds(o, objs) {
  if (o.type === 'connector') {
    const p = connectorPath(objs, o); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    return { x0, y0, x1, y1 };
  }
  const c = corners(o);
  return { x0: Math.min(...c.map(p => p.x)), y0: Math.min(...c.map(p => p.y)), x1: Math.max(...c.map(p => p.x)), y1: Math.max(...c.map(p => p.y)) };
}
export function unionBounds(list, objs) {
  let u = null;
  for (const o of list) { const b = worldBounds(o, objs); u = u ? { x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) } : b; }
  return u;
}
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
export const distPoly = (pts, px, py) => { let d = 1e12; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distSeg(px, py, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y)); return d; };
export function strokeWorldPts(o) {
  const p = o.pts, out = [];
  if (o.live) { for (let i = 0; i < p.length; i += 2) out.push({ x: p[i], y: p[i + 1] }); return out; }
  for (let i = 0; i < p.length; i += 2) out.push(toWorld(o, p[i] * o.w, p[i + 1] * o.h));
  return out;
}
// Treffertest: tol in Weltkoordinaten
export function hit(o, wx, wy, tol, objs) {
  if (o.type === 'connector') return distPoly(connectorPath(objs, o), wx, wy) <= Math.max((o.width || 3) / 2, 0) + tol;
  if (o.type === 'stroke') {
    const w = (o.style && o.style.startsWith('highlight') ? (o.width || 4) * 2.5 : (o.width || 4)) / 2 + tol;
    return distPoly(strokeWorldPts(o), wx, wy) <= w;
  }
  const l = toLocal(o, wx, wy);
  if (o.type === 'shape') {
    const filled = o.fill && o.fill !== 'transparent';
    const inside = l.x >= -tol && l.y >= -tol && l.x <= o.w + tol && l.y <= H(o) + tol;
    if (filled || o.text) return inside;
    // unausgefüllte Form: Rand oder (großzügig) Innenraum nur nahe am Rand
    const m = Math.max(10, tol * 2);
    return inside && (l.x < m || l.y < m || l.x > o.w - m || l.y > H(o) - m);
  }
  return l.x >= -tol && l.y >= -tol && l.x <= o.w + tol && l.y <= H(o) + tol;
}

// ---------- Bild-Caches ----------
const imgs = new Map();
export function getImage(src, onload) {
  let e = imgs.get(src);
  if (!e) { const img = new Image(); e = { img, ok: false, err: false }; img.onload = () => { e.ok = true; onload && onload(); }; img.onerror = () => { e.err = true; }; img.src = src; imgs.set(src, e); }
  return e.ok ? e.img : null;
}
const stickers = new Map();
export function emojiSticker(emoji, S) {
  const k = emoji + '|' + S; let c = stickers.get(k); if (c) return c;
  const pad = Math.round(S * 0.1), T = S + pad * 2, t = Math.max(2, S * 0.07);
  const glyph = document.createElement('canvas'); glyph.width = glyph.height = S;
  const g = glyph.getContext('2d'); g.font = `${S * 0.78}px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, S / 2, S / 2 + S * 0.04);
  const sil = document.createElement('canvas'); sil.width = sil.height = S;
  const s = sil.getContext('2d'); s.drawImage(glyph, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#fff'; s.fillRect(0, 0, S, S);
  c = document.createElement('canvas'); c.width = c.height = T; const x = c.getContext('2d');
  x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = S * 0.05; x.shadowOffsetY = S * 0.02;
  for (let a = 0; a < Math.PI * 2 - 0.01; a += Math.PI / 8) x.drawImage(sil, pad + Math.cos(a) * t, pad + Math.sin(a) * t);
  x.shadowColor = 'transparent'; x.drawImage(glyph, pad, pad);
  c._pad = pad; stickers.set(k, c); if (stickers.size > 300) stickers.delete(stickers.keys().next().value); return c;
}

// ---------- Zeichnen ----------
const FOLD = '#00000014';
function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function shapePath(o) {
  const def = shapeDef(o.shape), w = o.w, h = o.h, p = new Path2D();
  const b = def && def.box;
  if (b === 'rect' || !def) { p.rect(0, 0, w, h); return p; }
  if (b === 'round') { const r = Math.min(w, h) * 0.13; p.moveTo(r, 0); p.arcTo(w, 0, w, h, r); p.arcTo(w, h, 0, h, r); p.arcTo(0, h, 0, 0, r); p.arcTo(0, 0, w, 0, r); p.closePath(); return p; }
  if (b === 'ellipse') { p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); return p; }
  if (b === 'pill') { const r = Math.min(w, h) / 2; p.moveTo(r, 0); p.arcTo(w, 0, w, h, r); p.arcTo(w, h, 0, h, r); p.arcTo(0, h, 0, 0, r); p.arcTo(0, 0, w, 0, r); p.closePath(); return p; }
  p.addPath(new Path2D(def.path), new DOMMatrix([w / 100, 0, 0, h / 100, 0, 0]));
  return p;
}
function drawLabel(ctx, o, x, y, w, h, defFs, defInk, align = 'center') {
  if (!o.text || o._hide) return;
  const f = fitLayout(o, w, h, defFs);
  ctx.font = fontOf(o, f.fs); ctx.fillStyle = o.ink || defInk; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const th = f.lines.length * f.lh, ax = align === 'left' ? x : align === 'right' ? x + w : x + w / 2;
  let ty = y + (h - th) / 2 + f.lh / 2;
  for (const ln of f.lines) {
    ctx.fillText(ln, ax, ty);
    if (o.underline || o.strike) {
      const tw = ctx.measureText(ln).width, lx = align === 'center' ? ax - tw / 2 : align === 'right' ? ax - tw : ax;
      ctx.fillRect(lx, o.strike ? ty : ty + f.fs * 0.5, tw, Math.max(1, f.fs / 14));
    }
    ty += f.lh;
  }
}
function drawStroke(ctx, o) {
  const p = o.pts; if (p.length < 2) return;
  const hl = o.style && o.style.startsWith('highlight'), dashed = o.style && o.style.endsWith('dashed');
  const w = hl ? (o.width || 4) * 2.5 : (o.width || 4);
  ctx.save();
  ctx.globalAlpha *= (hl ? 0.38 : 1) * (o.opacity == null ? 1 : o.opacity);
  ctx.strokeStyle = o.color || '#0e1116'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = hl ? 'butt' : 'round';
  if (dashed) { ctx.setLineDash([w * 0.05, w * 2.1]); ctx.lineCap = 'round'; }
  let X, Y;
  if (o.live) { X = i => p[i]; Y = i => p[i + 1]; }
  else { ctx.translate(o.x + o.w / 2, o.y + o.h / 2); ctx.rotate((o.rot || 0) * DEG); ctx.translate(-o.w / 2, -o.h / 2); X = i => p[i] * o.w; Y = i => p[i + 1] * o.h; }
  if (p.length === 2) { ctx.beginPath(); ctx.arc(X(0), Y(0), w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return; }
  ctx.beginPath(); ctx.moveTo(X(0), Y(0));
  for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 2)) / 2, (Y(i) + Y(i + 2)) / 2);
  ctx.lineTo(X(p.length - 2), Y(p.length - 2)); ctx.stroke(); ctx.restore();
}
function drawCap(ctx, cap, px, py, dx, dy, w, color) {
  if (cap === 'none') return;
  const L = Math.max(11, w * 3.6), a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.lineWidth = Math.max(1.5, w);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.beginPath();
  if (cap === 'line') { ctx.moveTo(-L, -L * 0.55); ctx.lineTo(0, 0); ctx.lineTo(-L, L * 0.55); ctx.stroke(); }
  else if (cap === 'arrow') { ctx.moveTo(0, 0); ctx.lineTo(-L, -L * 0.55); ctx.lineTo(-L, L * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (cap === 'triangle') { ctx.moveTo(0, 0); ctx.lineTo(-L, -L * 0.55); ctx.lineTo(-L, L * 0.55); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
  else if (cap === 'circle') { ctx.arc(-L * 0.4, 0, L * 0.4, 0, Math.PI * 2); ctx.fill(); }
  else if (cap === 'diamond') { ctx.moveTo(0, 0); ctx.lineTo(-L * 0.55, -L * 0.45); ctx.lineTo(-L * 1.1, 0); ctx.lineTo(-L * 0.55, L * 0.45); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
export function drawConnector(ctx, o, objs) {
  const p = connectorPath(objs, o); if (p.length < 2) return;
  const w = o.width || 3, col = o.color || '#0e1116';
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (o.style === 'dashed') ctx.setLineDash([w * 2.4, w * 2.4]);
  // Linie vor den Kappen etwas kürzen, damit die Spitze sauber aussieht
  const q = p.map(v => ({ ...v })), n = q.length, sc = c => (c === 'arrow' || c === 'triangle' || c === 'line') ? Math.max(11, w * 3.6) * 0.8 : 0;
  const cut = (i, j, d) => { const dx = q[j].x - q[i].x, dy = q[j].y - q[i].y, l = Math.hypot(dx, dy); if (l > d + 1) { q[i].x += dx / l * d; q[i].y += dy / l * d; } };
  cut(0, 1, sc(o.startCap)); cut(n - 1, n - 2, sc(o.endCap));
  ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); for (let i = 1; i < n; i++) ctx.lineTo(q[i].x, q[i].y); ctx.stroke();
  const dirEnd = { dx: p[n - 1].x - p[n - 2].x, dy: p[n - 1].y - p[n - 2].y }, dirStart = { dx: p[0].x - p[1].x, dy: p[0].y - p[1].y };
  drawCap(ctx, o.endCap || 'none', p[n - 1].x, p[n - 1].y, dirEnd.dx, dirEnd.dy, w, col);
  drawCap(ctx, o.startCap || 'none', p[0].x, p[0].y, dirStart.dx, dirStart.dy, w, col);
  if (o.label) {
    let tot = 0; for (let i = 0; i < n - 1; i++) tot += Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y);
    let acc = 0, mx = p[0].x, my = p[0].y;
    for (let i = 0; i < n - 1; i++) { const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y); if (acc + l >= tot / 2) { const t = (tot / 2 - acc) / (l || 1); mx = p[i].x + (p[i + 1].x - p[i].x) * t; my = p[i].y + (p[i + 1].y - p[i].y) * t; break; } acc += l; }
    ctx.setLineDash([]); ctx.font = `600 15px ${FONT}`; const tw = ctx.measureText(o.label).width + 14;
    ctx.fillStyle = '#fff'; roundRectPath(ctx, mx - tw / 2, my - 12, tw, 24, 8); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#d6dae1'; ctx.stroke();
    ctx.fillStyle = '#1f2937'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.label, mx, my + 1);
  }
  ctx.restore();
}
export function drawObject(ctx, o, objs, redraw) {
  if (o.type === 'connector') return drawConnector(ctx, o, objs);
  if (o.type === 'stroke') return drawStroke(ctx, o);
  const h = H(o); ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + h / 2); ctx.rotate((o.rot || 0) * DEG); ctx.translate(-o.w / 2, -h / 2);
  if (o.type === 'sticky') {
    ctx.shadowColor = 'rgba(15,23,42,.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = o.bg || '#fde68a'; roundRectPath(ctx, 0, 0, o.w, h, 5); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = FOLD; ctx.beginPath(); ctx.moveTo(o.w, h); ctx.lineTo(o.w - Math.min(26, o.w / 4), h); ctx.lineTo(o.w, h - Math.min(26, h / 4)); ctx.closePath(); ctx.fill();
    drawLabel(ctx, o, 14, 12, o.w - 28, h - 24, 20, '#1f2937', o.align || 'left');
  } else if (o.type === 'text') {
    const L = textLayout(o);
    if (o.hl) { ctx.fillStyle = o.hl; ctx.fillRect(0, 0, o.w, h); }
    ctx.font = fontOf(o, L.fs); ctx.fillStyle = o.ink || '#0e1116'; ctx.textBaseline = 'middle'; ctx.textAlign = o.align || 'left';
    const ax = o.align === 'center' ? o.w / 2 : o.align === 'right' ? o.w - L.pad : L.pad; let y = L.pad + L.lh / 2;
    for (const ln of (o._hide ? [] : L.lines)) {
      ctx.fillText(ln, ax, y);
      if (o.underline || o.strike) { const tw = ctx.measureText(ln).width, lx = o.align === 'center' ? ax - tw / 2 : o.align === 'right' ? ax - tw : ax; ctx.fillRect(lx, o.strike ? y : y + L.fs * 0.52, tw, Math.max(1, L.fs / 14)); }
      y += L.lh;
    }
  } else if (o.type === 'shape') {
    const dashed = o.border === 'dashed', none = o.border === 'none', bw = o.borderWidth == null ? 2 : o.borderWidth;
    if (o.shape === CUSTOM_SHAPE && o.shapeSvg) {
      const vb = parseViewBox(o.shapeViewBox) || [0, 0, 100, 100];
      const svg = shapeOutlineSvg({ svg: o.shapeSvg, viewBox: vb.join(' ') }, o.fill || 'transparent', none ? 'transparent' : (o.line || '#1f2937'), dashed)
        .replace('<svg ', `<svg width="${Math.round(o.w * 2)}" height="${Math.round(h * 2)}" `);
      const im = getImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), redraw);
      if (im) ctx.drawImage(im, 0, 0, o.w, h); else { ctx.strokeStyle = '#bbb'; ctx.strokeRect(0, 0, o.w, h); }
      drawLabel(ctx, o, 10, 8, o.w - 20, h - 16, 20, '#1f2937');
    } else {
      const def = shapeDef(o.shape), path = shapePath({ ...o, h });
      if (!(def && def.noFill)) { ctx.fillStyle = o.fill || '#ffffff'; ctx.fill(path); }
      if (!none) { ctx.strokeStyle = o.line || '#1f2937'; ctx.lineWidth = bw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (dashed) ctx.setLineDash([bw * 3.2, bw * 2.6]); ctx.stroke(path); ctx.setLineDash([]); }
      const ins = (def && def.inset) || [0, 0, 0, 0], padx = 10, pady = 8;
      const ix = o.w * ins[3] + padx, iy = h * ins[0] + pady, iw = o.w * (1 - ins[1] - ins[3]) - padx * 2, ih = h * (1 - ins[0] - ins[2]) - pady * 2;
      drawLabel(ctx, o, ix, iy, iw, ih, 20, '#1f2937');
    }
  } else if (o.type === 'stamp') {
    if (o.emoji) { const S = Math.max(24, Math.min(256, Math.round(o.w * (window.devicePixelRatio || 1) * 1.5))); const c = emojiSticker(o.emoji, S); const k = o.w / S; ctx.drawImage(c, -c._pad * k, -c._pad * k, c.width * k, c.width * k); }
    else if (o.mark) { const im = getImage('/apps/komuboard/stamps/' + o.mark + '.svg', redraw); if (im) ctx.drawImage(im, 0, 0, o.w, h); }
  } else if (o.type === 'image') {
    const im = getImage('/api/komu/img/' + o.key, redraw);
    if (im) { ctx.shadowColor = 'rgba(15,23,42,.18)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.drawImage(im, 0, 0, o.w, h); }
    else { ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, o.w, h); ctx.fillStyle = '#9ca3af'; ctx.font = `14px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('Bild wird geladen …', o.w / 2, h / 2); }
  }
  ctx.restore();
}
export function drawGrid(ctx, view, W, Hh, color) {
  const step0 = 24, z = view.z; let step = step0;
  while (step * z < 14) step *= 2;
  const x0 = Math.floor(view.x / step) * step, y0 = Math.floor(view.y / step) * step, r = Math.max(0.8, 1.1 / Math.sqrt(z));
  ctx.fillStyle = color;
  for (let x = x0; x < view.x + W / z; x += step) for (let y = y0; y < view.y + Hh / z; y += step) ctx.fillRect(x - r / 2, y - r / 2, r, r);
}
