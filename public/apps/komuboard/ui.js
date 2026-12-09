// Bedienoberfläche: Werkzeugleiste, Eigenschaften, Formen-/Sticker-Auswahl, Boards, Teilen, Export, Tastenkürzel.
import { icon, lineWeightIcon, bringFrontIcon, sendBackIcon } from './icons.js';
import { SHAPE_CATALOG, SHAPE_LABELS, shapeIconSvg, customShapeIconSvg, shapeMatches, normalizeQuery, MAX_CUSTOM_SHAPE_SVG_CHARS, MAX_SHAPE_UPLOAD_BYTES, MAX_SHAPE_LIBRARY, shapeDef } from './shapes.js';
import {
  K, SWATCHES, NOTE_COLORS, FILLS, on, emitEv, redraw, undo, redo, canUndo, canRedo, selObjs, select, clearSel, patchSel, snapshotOf, commit,
  deleteSel, duplicate, copySel, paste, groupSel, ungroupSel, lockSel, reorder, selectAll, nudge, saveDefaults, flushLive, liveOp, create, unlocked, uid, obj,
} from './core.js';
import { zoomBy, setZoom, fitView, startEdit, canEditText, placeCenter, viewCenterWorld, s2w, renderExport, canvasSize, sendAware } from './canvas.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = (() => { try { return window.parent !== window ? window.parent : null; } catch { return null; } })();
export const OC = () => { try { return P && P.OCAPP; } catch { return null; } };
export const hooks = { switchBoard: () => {}, reloadBoards: async () => [] };

// ---------- Hinweise ----------
export function toast(text, ms = 3200) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), ms - 300); setTimeout(() => t.remove(), ms);
}
on('status', () => {
  const b = $('#banner'), s = K.status;
  b.hidden = s === 'online'; b.className = 'banner ' + (s === 'offline' || s === 'reconnecting' ? 'warn' : '');
  b.textContent = s === 'connecting' ? 'Verbinde …' : 'Verbindung unterbrochen – Änderungen werden nach dem Neuverbinden nachgeholt …';
});

// ---------- Popover ----------
let popName = null;
export function closePop() { const p = $('#pop'); p.hidden = true; p.innerHTML = ''; popName = null; document.querySelectorAll('.dock button.open,#top button.open').forEach(b => b.classList.remove('open')); }
function openPop(name, anchor, html, cls = '') {
  if (popName === name) { closePop(); return null; }
  closePop(); const p = $('#pop'); p.className = 'pop ' + cls; p.innerHTML = html; p.hidden = false; popName = name; anchor && anchor.classList.add('open');
  const r = anchor ? anchor.getBoundingClientRect() : { left: 20, right: 20, top: 60, bottom: 60 }, narrow = innerWidth < 720;
  const pw = p.offsetWidth, ph = p.offsetHeight;
  let x, y;
  if (anchor && anchor.closest('.dock')) { if (narrow) { x = Math.min(innerWidth - pw - 8, Math.max(8, r.left + r.width / 2 - pw / 2)); y = r.top - ph - 10; } else { x = r.right + 10; y = Math.min(innerHeight - ph - 8, Math.max(60, r.top + r.height / 2 - ph / 2)); } }
  else { x = Math.min(innerWidth - pw - 8, Math.max(8, r.left)); y = r.bottom + 8; }
  p.style.left = Math.max(8, x) + 'px'; p.style.top = Math.max(8, y) + 'px'; p.style.maxHeight = innerHeight - 24 + 'px';
  return p;
}
document.addEventListener('pointerdown', e => { if (popName && !e.target.closest('#pop') && !e.target.closest('[data-pop]') && !e.target.closest('.modal')) closePop(); }, true);

// ---------- Werkzeugleiste ----------
const TOOLS = [
  ['select', 'select', 'Auswählen (V)'], ['hand', 'hand', 'Hand – Ansicht verschieben (H)'], ['pen', 'pen', 'Stift (P)'], ['highlighter', 'highlighter', 'Textmarker (M)'], ['eraser', 'eraser', 'Radierer – entfernt Striche (E)'], null,
  ['sticky', 'sticky', 'Haftnotiz (N)'], ['text', 'text', 'Text (T)'], ['shape', 'shapes', 'Formen und Linien (R)'], ['stamp', 'stamp', 'Sticker und Stempel (S)'], ['image', 'image', 'Bild einfügen (I)'],
];
function buildDock() {
  $('#dock').innerHTML = TOOLS.map(t => t ? `<button data-tool="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${icon(t[1])}</button>` : '<i></i>').join('');
  $('#dock').addEventListener('click', e => {
    const b = e.target.closest('button[data-tool]'); if (!b) return; const t = b.dataset.tool;
    if (t === 'image') { closePop(); $('#file-img').click(); return; }
    if (t === 'shape') { if (K.tool === 'shape' || K.tool === 'connector') { if (popName === 'shapes') { closePop(); return; } } setTool(K.tool === 'connector' ? 'connector' : 'shape'); showShapes(b); return; }
    if (t === 'stamp') { setTool('stamp'); showStampWheel(b); return; }
    closePop(); setTool(t);
  });
}
export function setTool(t) { if (K.tool !== t) { K.tool = t; if (t !== 'select') { clearSel(); } emitEv('tool'); sendAware(); } renderDock(); renderProps(); }
function renderDock() { document.querySelectorAll('#dock [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === K.tool || (b.dataset.tool === 'shape' && K.tool === 'connector'))); }
on('tool', () => { renderDock(); renderProps(); });

// ---------- Formen ----------
const loadLib = () => K.store.get('komu.shapes', []);
function shapeBtn(def) { return `<button class="shp" data-shape="${def.id}" title="${esc(SHAPE_LABELS[def.id] || def.id)}">${shapeIconSvg(def)}</button>`; }
const CONNS = [['line', 'kLine', 'Linie'], ['arrow', 'kArrow', 'Pfeil'], ['elbow', 'kElbow', 'Winkelpfeil'], ['block', 'kBlock', 'Blockpfeil'], ['blockOutline', 'kBlockO', 'Blockpfeil (Umriss)']];
function shapesHtml(q = '') {
  const nq = normalizeQuery(q), sec = s => SHAPE_CATALOG.filter(d => d.section === s && shapeMatches(d, nq, SHAPE_LABELS[d.id] || d.id));
  const basic = sec('basic'), flow = sec('flowchart'), lib = loadLib().filter(c => !nq || normalizeQuery(c.name).includes(nq));
  return `${!nq ? `<h4>Linien und Pfeile</h4><div class="grid">${CONNS.map(c => `<button class="shp ${K.tool === 'connector' && K.opt.conn === c[0] ? 'on' : ''}" data-conn="${c[0]}" title="${c[2]}">${icon(c[1])}</button>`).join('')}</div>` : ''}
  ${basic.length ? `<h4>Grundformen</h4><div class="grid">${basic.map(shapeBtn).join('')}</div>` : ''}
  ${flow.length ? `<h4>Flussdiagramm</h4><div class="grid">${flow.map(shapeBtn).join('')}</div>` : ''}
  <h4>Eigene Formen <span class="hint" title="SVG-Umrisse hochladen; Farben richten sich nach Füllung und Rand.">${icon('info')}</span></h4>
  <div class="grid">${lib.map(c => `<button class="shp" data-custom="${c.id}" title="${esc(c.name)}">${customShapeIconSvg(c)}</button>`).join('')}<button class="shp up" data-upload-svg title="SVG-Form hochladen">${icon('upload')}</button></div>
  ${!basic.length && !flow.length && !lib.length ? '<p class="muted">Keine Form gefunden.</p>' : ''}`;
}
function showShapes(anchor) {
  const p = openPop('shapes', anchor, `<input class="search" placeholder="Formen suchen …" autocomplete="off"><div class="scroll">${shapesHtml()}</div>`, 'shapes'); if (!p) return;
  const sc = $('.scroll', p);
  $('.search', p).oninput = e => { sc.innerHTML = shapesHtml(e.target.value); };
  p.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.shape) { K.opt.shape = b.dataset.shape; setTool('shape'); closePop(); }
    else if (b.dataset.conn) { K.opt.conn = b.dataset.conn; setTool('connector'); closePop(); }
    else if (b.dataset.custom) { const c = loadLib().find(x => x.id === b.dataset.custom); if (c) { K.opt.shape = 'custom'; K.opt.custom = c; setTool('shape'); closePop(); } }
    else if (b.hasAttribute('data-upload-svg')) $('#file-svg').click();
  };
}
function sanitizeSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  let vb = root.getAttribute('viewBox');
  if (!vb) { const w = parseFloat(root.getAttribute('width')), h = parseFloat(root.getAttribute('height')); if (!(w > 0 && h > 0)) return null; vb = `0 0 ${w} ${h}`; }
  const OK = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line', 'g']), KEEP = new Set(['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'points', 'x1', 'y1', 'x2', 'y2', 'transform']);
  const out = [];
  const walk = (n, parent) => {
    for (const c of n.children) {
      const tag = c.localName.toLowerCase(); if (!OK.has(tag)) continue;
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const a of c.attributes) if (KEEP.has(a.name) && !/url\(|javascript|script/i.test(a.value)) el.setAttribute(a.name, a.value);
      parent.append(el); if (tag === 'g') walk(c, el);
    }
  };
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'g'); walk(root, holder);
  const svg = holder.innerHTML.replace(/ xmlns="[^"]*"/g, ''); out.push(svg);
  return svg ? { svg, viewBox: vb.trim().replace(/,/g, ' ') } : null;
}
async function importSvgFile(file) {
  if (file.size > MAX_SHAPE_UPLOAD_BYTES) return toast('SVG-Datei ist zu groß (max. 256 KB).');
  const s = sanitizeSvg(await file.text());
  if (!s) return toast('Diese SVG-Datei enthält keine nutzbaren Umrisse.');
  if (s.svg.length > MAX_CUSTOM_SHAPE_SVG_CHARS) return toast('Die Form ist zu detailliert.');
  const lib = loadLib(); if (lib.length >= MAX_SHAPE_LIBRARY) lib.shift();
  const entry = { id: uid(), name: file.name.replace(/\.svg$/i, '').slice(0, 40), svg: s.svg, viewBox: s.viewBox };
  lib.push(entry); K.store.set('komu.shapes', lib); K.opt.shape = 'custom'; K.opt.custom = entry; setTool('shape'); closePop(); toast('Eigene Form hinzugefügt.');
}

// ---------- Sticker ----------
const MARKS = [['thumbs-up', 'Daumen hoch'], ['one-plus', '+1'], ['star', 'Stern'], ['question-mark', 'Fragezeichen'], ['thumbs-down', 'Daumen runter'], ['sparkle', 'Funkeln'], ['check', 'Haken'], ['heart', 'Herz']];
const recents = () => K.store.get('komu.recents', ['😂', '🔥', '🎉', '🙏', '😎']);
const pushRecent = e => K.store.set('komu.recents', [e, ...recents().filter(x => x !== e)].slice(0, 5));
function wedge(i, ro, ri) {
  const gap = 0.05, a0 = -Math.PI / 2 + (i - 0.5) * Math.PI / 4 + gap, a1 = a0 + Math.PI / 4 - gap * 2, c = 140, pt = (r, a) => [c + r * Math.cos(a), c + r * Math.sin(a)];
  const [x0, y0] = pt(ro, a0), [x1, y1] = pt(ro, a1), [x2, y2] = pt(ri, a1), [x3, y3] = pt(ri, a0);
  return `M${x0} ${y0}A${ro} ${ro} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${ri} ${ri} 0 0 0 ${x3} ${y3}Z`;
}
function showStampWheel(anchor) {
  const rc = recents();
  const slots = MARKS.map((m, i) => { const a = -Math.PI / 2 + i * Math.PI / 4, x = 140 + 102 * Math.cos(a), y = 140 + 102 * Math.sin(a); return `<g class="wd" data-mark="${m[0]}"><title>${m[1]}</title><path d="${wedge(i, 134, 74)}"/><image href="/apps/komuboard/stamps/${m[0]}.svg" x="${x - 24}" y="${y - 24}" width="48" height="48"/></g>`; }).join('');
  const rec = rc.map((e, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5, x = 140 + 44 * Math.cos(a), y = 140 + 44 * Math.sin(a); return `<g class="rc" data-emoji="${esc(e)}"><circle cx="${x}" cy="${y}" r="17"/><text x="${x}" y="${y + 1}" text-anchor="middle" dominant-baseline="central" font-size="22">${e}</text></g>`; }).join('');
  const p = openPop('stamp', anchor, `<svg class="wheel" viewBox="0 0 280 280" width="280" height="280">${slots}<circle class="disc" cx="140" cy="140" r="68"/>${rec}<g class="more" data-more><circle cx="140" cy="140" r="16"/><path d="M140 132v16M132 140h16"/></g></svg>`, 'wheelpop'); if (!p) return;
  p.onclick = e => {
    const g = e.target.closest('g[data-mark],g[data-emoji],g[data-more]'); if (!g) return;
    if (g.dataset.mark) { K.opt.stamp = { mark: g.dataset.mark }; closePop(); toast('Stempel gewählt – auf die Fläche tippen zum Platzieren.', 2200); }
    else if (g.dataset.emoji) { K.opt.stamp = { emoji: g.dataset.emoji }; pushRecent(g.dataset.emoji); closePop(); toast('Sticker gewählt – auf die Fläche tippen zum Platzieren.', 2200); }
    else showEmojiPicker(anchor, true);
  };
}
let emojiData = null;
async function showEmojiPicker(anchor, replace) {
  if (replace) { popName = null; }
  if (!emojiData) { try { emojiData = await (await fetch('/apps/komuboard/emoji-data.json')).json(); } catch { emojiData = []; } }
  const cats = emojiData; let cur = 0, q = '';
  const p = openPop('emoji', anchor, `<input class="search" placeholder="Emoji suchen (englisch) …" autocomplete="off"><div class="cats">${cats.map((c, i) => `<button data-cat="${i}" title="${esc(c.name)}">${c.emojis[0].c}</button>`).join('')}</div><div class="scroll emo"></div>`, 'emoji'); if (!p) return;
  const sc = $('.emo', p);
  const paint = () => {
    p.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', +b.dataset.cat === cur && !q));
    const list = q ? cats.flatMap(c => c.emojis).filter(e => e.n.includes(q) || e.c === q).slice(0, 240) : cats[cur].emojis;
    sc.innerHTML = list.map(e => `<button data-e="${e.c}" title="${esc(e.n)}">${e.c}</button>`).join('') || '<p class="muted">Nichts gefunden.</p>';
  };
  paint();
  $('.search', p).oninput = e => { q = e.target.value.trim().toLowerCase(); paint(); };
  p.onclick = e => {
    const c = e.target.closest('[data-cat]'); if (c) { cur = +c.dataset.cat; q = ''; $('.search', p).value = ''; paint(); sc.scrollTop = 0; return; }
    const b = e.target.closest('[data-e]'); if (!b) return; K.opt.stamp = { emoji: b.dataset.e }; pushRecent(b.dataset.e); closePop(); toast('Sticker gewählt – auf die Fläche tippen zum Platzieren.', 2200);
  };
}

// ---------- Eigenschaften ----------
const TYPE_OF_TOOL = { pen: 'stroke', highlighter: 'stroke', sticky: 'sticky', text: 'text', shape: 'shape', connector: 'connector' };
const PRIMARY = { stroke: 'color', connector: 'color', sticky: 'bg', text: 'ink', shape: 'fill' };
const WIDTHF = { stroke: 'width', connector: 'width', shape: 'borderWidth' };
const CAPS = [['none', 'Keine'], ['line', 'Linie'], ['arrow', 'Pfeil'], ['triangle', 'Dreieck'], ['circle', 'Kreis'], ['diamond', 'Raute']];
function ctxInfo() {
  const objs = selObjs();
  if (objs.length) return { sel: true, objs, types: new Set(objs.map(o => o.type)) };
  const t = TYPE_OF_TOOL[K.tool]; if (!t) return null;
  return { sel: false, tool: K.tool, types: new Set([t]) };
}
const defKey = tool => tool === 'pen' ? 'pen' : tool === 'highlighter' ? 'highlighter' : tool;
function curVal(c, field, typeMap) {
  if (c.sel) { for (const o of c.objs) { const f = typeMap ? typeMap[o.type] : field; if (f && o[f] !== undefined) return o[f]; } return undefined; }
  const d = K.defaults[defKey(c.tool)]; const f = typeMap ? typeMap[TYPE_OF_TOOL[c.tool]] : field; return d ? d[f] : undefined;
}
const sw = (colors, cur, attr, none) => `<div class="sws">${colors.map(c => `<button class="swatch ${c === cur ? 'on' : ''} ${c === 'transparent' ? 'none' : ''}" style="background:${c === 'transparent' ? 'transparent' : c}" data-${attr}="${c}" title="${c === 'transparent' ? 'Keine Füllung' : c}"></button>`).join('')}${none ? `<button class="swatch none ${!cur ? 'on' : ''}" data-${attr}="" title="Keine"></button>` : ''}<label class="swatch custom" title="Eigene Farbe"><input type="color" data-${attr}-custom value="${/^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#635bff'}"></label></div>`;
const tgl = (on, attr, val, ic, title) => `<button class="ib ${on ? 'on' : ''}" data-${attr}="${val}" title="${title}">${ic}</button>`;
export function renderProps() {
  const el = $('#props'), c = ctxInfo(); if (!c || (K.editing && !c.sel)) { el.hidden = true; return; }
  const T = c.types, has = t => T.has(t), parts = [];
  const prim = [...T].some(t => PRIMARY[t]) ? [...T].find(t => PRIMARY[t]) : null;
  if (prim) {
    const cur = curVal(c, null, PRIMARY), pal = T.size === 1 && has('sticky') ? NOTE_COLORS : T.size === 1 && has('shape') ? FILLS : SWATCHES;
    parts.push(`<div class="grp"><span class="lbl">${has('shape') && T.size === 1 ? 'Füllung' : has('text') && T.size === 1 ? 'Textfarbe' : 'Farbe'}</span>${sw(pal, cur, 'prim')}</div>`);
  }
  if (has('shape')) parts.push(`<div class="grp"><span class="lbl">Rand</span>${sw(SWATCHES, curVal(c, 'line'), 'line')}</div>`);
  if (has('sticky') || has('shape')) parts.push(`<div class="grp"><span class="lbl">Schrift</span>${sw(SWATCHES.slice(0, 8), curVal(c, 'ink'), 'ink')}</div>`);
  if (has('text')) parts.push(`<div class="grp"><span class="lbl">Marker</span>${sw(['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8'], curVal(c, 'hl'), 'hl', true)}</div>`);
  const wf = [...T].find(t => WIDTHF[t]);
  if (wf) { const w = curVal(c, null, WIDTHF) ?? 4, max = has('shape') && T.size === 1 ? 10 : has('connector') && T.size === 1 ? 14 : 30; parts.push(`<div class="grp"><span class="lbl">${lineWeightIcon('ico sm')}</span><input type="range" min="${has('shape') ? 0 : 1}" max="${max}" step="1" value="${w}" data-width><span class="num">${w}</span></div>`); }
  if (has('stroke') && (c.sel || K.tool === 'pen')) parts.push(`<div class="grp"><span class="lbl">Deckkraft</span><input type="range" min="10" max="100" step="5" value="${Math.round((curVal(c, 'opacity') ?? 1) * 100)}" data-opacity></div>`);
  if (has('stroke') || has('connector')) { const st = curVal(c, null, { stroke: 'style', connector: 'style' }) || 'solid', dashed = /dashed/.test(st); parts.push(`<div class="grp">${tgl(!dashed, 'dash', '0', icon('lineSolid'), 'Durchgezogen')}${tgl(dashed, 'dash', '1', icon('lineDotted'), 'Gepunktet')}</div>`); }
  if (has('shape')) { const b = curVal(c, 'border') || 'solid'; parts.push(`<div class="grp">${tgl(b === 'solid', 'border', 'solid', icon('lineSolid'), 'Rand durchgezogen')}${tgl(b === 'dashed', 'border', 'dashed', icon('lineDotted'), 'Rand gestrichelt')}${tgl(b === 'none', 'border', 'none', icon('x'), 'Kein Rand')}</div>`); }
  if (has('connector')) {
    const kind = curVal(c, 'kind') || 'arrow', sc = curVal(c, 'startCap') || 'none', ec = curVal(c, 'endCap') || 'arrow';
    parts.push(`<div class="grp"><span class="lbl">Art</span>${CONNS.map(k => tgl(kind === k[0], 'kind', k[0], icon(k[1]), k[2])).join('')}</div>`);
    const opts = cur => CAPS.map(x => `<option value="${x[0]}" ${x[0] === cur ? 'selected' : ''}>${x[1]}</option>`).join('');
    parts.push(`<div class="grp"><span class="lbl">Anfang</span><select data-cap="startCap">${opts(sc)}</select><span class="lbl">Ende</span><select data-cap="endCap">${opts(ec)}</select></div>`);
  }
  if (has('text') || has('sticky') || has('shape')) {
    const fs = Math.round(curVal(c, 'fontSize') ?? (has('text') ? 24 : 20)), b = curVal(c, 'bold'), i = curVal(c, 'italic'), u = curVal(c, 'underline'), s = curVal(c, 'strike'), al = curVal(c, 'align') || 'left';
    parts.push(`<div class="grp"><button class="ib" data-fs="-1" title="Kleiner">${icon('minus')}</button><span class="num fs">${fs}</span><button class="ib" data-fs="1" title="Größer">${icon('plus')}</button></div>`);
    parts.push(`<div class="grp">${tgl(b, 'fmt', 'bold', icon('bold'), 'Fett (Strg+B)')}${tgl(i, 'fmt', 'italic', icon('italic'), 'Kursiv (Strg+I)')}${tgl(u, 'fmt', 'underline', icon('underline'), 'Unterstrichen (Strg+U)')}${tgl(s, 'fmt', 'strike', icon('strike'), 'Durchgestrichen')}</div>`);
    if (has('text') || has('sticky')) parts.push(`<div class="grp">${['left', 'center', 'right'].map(a => tgl(al === a, 'align', a, icon('align' + a[0].toUpperCase() + a.slice(1)), { left: 'Linksbündig', center: 'Zentriert', right: 'Rechtsbündig' }[a])).join('')}</div>`);
  }
  if (c.sel) {
    const all = c.objs, locked = all.every(o => o.locked), grouped = all.some(o => o.groupId);
    parts.push(`<div class="grp acts">${all.length === 1 && canEditText(all[0]) && !locked ? `<button class="ib" data-act="edit" title="Text bearbeiten (Enter)">${icon('edit')}</button>` : ''}<button class="ib" data-act="dup" title="Duplizieren (Strg+D)">${icon('copy')}</button><button class="ib ${locked ? 'on' : ''}" data-act="lock" title="${locked ? 'Entsperren' : 'Sperren'} (Strg+L)">${icon(locked ? 'lock' : 'unlock')}</button>${all.length > 1 && !grouped ? `<button class="ib" data-act="group" title="Gruppieren (Strg+G)">${icon('group')}</button>` : ''}${grouped ? `<button class="ib" data-act="ungroup" title="Gruppe auflösen (Strg+Umschalt+G)">${icon('ungroup')}</button>` : ''}<button class="ib" data-act="front" title="Nach vorn">${bringFrontIcon('ico')}</button><button class="ib" data-act="back" title="Nach hinten">${sendBackIcon('ico')}</button><button class="ib danger" data-act="del" title="Löschen (Entf)">${icon('trash')}</button></div>`);
  }
  el.innerHTML = parts.join(''); el.hidden = !parts.length; el._c = c;
}
function bindProps() {
  const el = $('#props');
  const FMAP = { prim: PRIMARY, width: WIDTHF };
  const setField = (kind, value) => {            // kind: Schlüssel in FMAP oder direktes Feld
    const c = ctxInfo(); if (!c) return;
    if (c.sel) patchSel(o => { const f = FMAP[kind] ? FMAP[kind][o.type] : kind; if (!f) return null; if (['line', 'ink', 'hl', 'fontSize', 'bold', 'italic', 'underline', 'strike', 'align', 'border', 'kind', 'startCap', 'endCap'].includes(f) && !fieldOk(o, f)) return null; return { [f]: value === '' ? null : value }; });
    else { const d = K.defaults[defKey(c.tool)], t = TYPE_OF_TOOL[c.tool], f = FMAP[kind] ? FMAP[kind][t] : kind; if (f) { d[f] = value === '' ? null : value; saveDefaults(); } if (kind === 'kind') K.opt.conn = value; }
    renderProps();
  };
  const fieldOk = (o, f) => ({ line: ['shape'], ink: ['sticky', 'shape'], hl: ['text'], fontSize: ['text', 'sticky', 'shape'], bold: ['text', 'sticky', 'shape'], italic: ['text', 'sticky', 'shape'], underline: ['text', 'sticky', 'shape'], strike: ['text', 'sticky', 'shape'], align: ['text', 'sticky'], border: ['shape'], kind: ['connector'], startCap: ['connector'], endCap: ['connector'] }[f] || []).includes(o.type);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, c = ctxInfo();
    if (d.prim !== undefined) setField('prim', d.prim); else if (d.line !== undefined) setField('line', d.line); else if (d.ink !== undefined) setField('ink', d.ink); else if (d.hl !== undefined) setField('hl', d.hl || null);
    else if (d.dash !== undefined) { const dashed = d.dash === '1'; if (c.sel) patchSel(o => o.type === 'stroke' ? { style: (o.style || 'solid').startsWith('highlight') ? (dashed ? 'highlight-dashed' : 'highlight') : (dashed ? 'dashed' : 'solid') } : o.type === 'connector' ? { style: dashed ? 'dashed' : 'solid' } : null); else { const dd = K.defaults[defKey(c.tool)]; dd.style = c.tool === 'highlighter' ? (dashed ? 'highlight-dashed' : 'highlight') : (dashed ? 'dashed' : 'solid'); saveDefaults(); } renderProps(); }
    else if (d.border) setField('border', d.border); else if (d.kind) setField('kind', d.kind); else if (d.align) setField('align', d.align);
    else if (d.fmt) { const cur = c.sel ? c.objs.every(o => o[d.fmt]) : K.defaults[defKey(c.tool)][d.fmt]; setField(d.fmt, !cur); }
    else if (d.fs) { const delta = +d.fs, base = c.sel ? (c.objs[0].fontSize || (c.objs[0].type === 'text' ? 24 : 20)) : (K.defaults[defKey(c.tool)].fontSize || 20); const step = base >= 40 ? 4 : base >= 20 ? 2 : 1; setField('fontSize', Math.max(8, Math.min(200, base + delta * step))); }
    else if (d.act) act(d.act);
  });
  el.addEventListener('input', e => { const t = e.target; if (t.matches('[data-prim-custom]')) liveColor('prim', t.value); else if (t.matches('[data-line-custom]')) liveColor('line', t.value); else if (t.matches('[data-ink-custom]')) liveColor('ink', t.value); else if (t.matches('[data-hl-custom]')) liveColor('hl', t.value); else if (t.matches('[data-width]')) liveRange('width', +t.value, t); else if (t.matches('[data-opacity]')) liveRange('opacity', +t.value / 100, t); });
  el.addEventListener('change', e => { const t = e.target; if (t.matches('[data-cap]')) setField(t.dataset.cap, t.value); else if (t.matches('input[type=range],input[type=color]')) { endGesture(); } });
  let gest = null;
  const beginGesture = () => { if (!gest) { const c = ctxInfo(); gest = { before: c && c.sel ? snapshotOf(unlocked(c.objs.map(o => o.id))) : null }; } };
  const endGesture = () => { flushLive(); if (gest && gest.before) commit(gest.before); gest = null; saveDefaults(); renderProps(); };
  const liveColor = (kind, v) => liveField(kind, v);
  const liveRange = (kind, v, input) => { liveField(kind, v); const n = input.parentElement.querySelector('.num'); if (n && kind === 'width') n.textContent = v; };
  function liveField(kind, v) {
    const c = ctxInfo(); if (!c) return; beginGesture();
    if (c.sel) { for (const o of unlocked(c.objs.map(o => o.id)).map(obj)) { const f = kind === 'opacity' ? (o.type === 'stroke' ? 'opacity' : null) : FMAP[kind] ? FMAP[kind][o.type] : kind; if (f && (!['line', 'ink', 'hl'].includes(f) || fieldOk(o, f))) liveOp(o.id + ':' + f, { t: 'upd', id: o.id, p: { [f]: v } }); } }
    else { const d = K.defaults[defKey(c.tool)], t = TYPE_OF_TOOL[c.tool], f = kind === 'opacity' ? 'opacity' : FMAP[kind] ? FMAP[kind][t] : kind; if (f) d[f] = v; }
  }
  el.addEventListener('pointerup', e => { if (e.target.matches('input[type=range]')) endGesture(); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
}
export function act(a) {
  if (a === 'edit') { const o = selObjs()[0]; o && startEdit(o.id); }
  else if (a === 'dup') duplicate(); else if (a === 'del') deleteSel(); else if (a === 'group') groupSel(); else if (a === 'ungroup') ungroupSel();
  else if (a === 'lock') lockSel(!selObjs().every(o => o.locked)); else if (a === 'front') reorder('front'); else if (a === 'back') reorder('back');
}
on('sel', renderProps); on('edit', renderProps);
on('doc', (() => { let t = null; return () => { if (t) return; t = setTimeout(() => { t = null; if (K.sel.size) renderProps(); renderHist(); }, 120); }; })());

// ---------- Kopfzeile ----------
function renderHist() { $('#btn-undo').disabled = !canUndo(); $('#btn-redo').disabled = !canRedo(); }
on('hist', renderHist);
const initials = n => (n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
function avatarOf(uid) { const u = (K.users || []).find(x => x.id === uid); return u && u.avatar; }
export function renderPeers() {
  const el = $('#peers'), list = [{ cid: K.cid || 'me', uid: K.me.id, name: K.me.name, color: K.me.color, me: true }, ...[...K.peers.values()].filter(p => p.cid !== K.cid)];
  const shown = list.slice(0, 6), more = list.length - shown.length;
  el.innerHTML = shown.map(p => { const av = avatarOf(p.uid); return `<button class="av ${K.follow === p.cid ? 'follow' : ''} ${p.me ? 'me' : ''}" data-cid="${esc(p.cid)}" style="--c:${esc(p.color)}" title="${esc(p.name)}${p.me ? ' (du)' : K.follow === p.cid ? ' – Folgen beenden' : ' – Ansicht folgen'}">${av ? `<img src="${esc(av)}" alt="">` : esc(initials(p.name))}</button>`; }).join('') + (more > 0 ? `<span class="more">+${more}</span>` : '');
}
function bindHeader() {
  $('#peers').addEventListener('click', e => { const b = e.target.closest('.av'); if (!b || b.classList.contains('me')) return; K.follow = K.follow === b.dataset.cid ? null : b.dataset.cid; if (K.follow) toast('Du folgst jetzt der Ansicht.'); renderPeers(); redraw(); });
  $('#btn-undo').onclick = undo; $('#btn-redo').onclick = redo;
  $('#btn-boards').onclick = e => showBoards(e.currentTarget);
  $('#btn-share').onclick = e => showShare(e.currentTarget);
  $('#btn-export').onclick = () => showExport();
  $('#btn-help').onclick = () => showHelp();
  $('#z-in').onclick = () => zoomBy(1.25); $('#z-out').onclick = () => zoomBy(0.8); $('#z-fit').onclick = () => fitView(); $('#z-pct').onclick = () => setZoom(1);
  $('#z-grid').onclick = () => { K.grid = !K.grid; K.store.set('komu.grid', K.grid); $('#z-grid').classList.toggle('on', K.grid); redraw(); };
  $('#z-grid').classList.toggle('on', K.grid);
  on('view', () => { $('#z-pct').textContent = Math.round(K.view.z * 100) + ' %'; });
}
export function setBoardName(n) { $('#board-name').textContent = n; document.title = n + ' – Komuboard'; }

// ---------- Modal ----------
function modal(html, cls = '') {
  closePop(); const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card ${cls}"><button class="x ib" title="Schließen">${icon('x')}</button>${html}</div>`;
  const close = () => m.remove(); m.addEventListener('pointerdown', e => { if (e.target === m) close(); }); $('.x', m).onclick = close;
  document.body.append(m); m.close = close; return m;
}
const roomName = id => { const o = OC(); const r = o && o.rooms().find(x => x.id === id); return r ? (r.dm ? 'Direktnachricht' : '# ' + r.name) : null; };
const roomList = () => { const o = OC(); return o ? o.rooms().filter(r => !r.dm) : []; };
async function api(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Fehler ' + r.status); return d; }

// ---------- Boards ----------
async function showBoards(anchor) {
  const list = await hooks.reloadBoards();
  const row = b => `<div class="brow ${K.board && b.id === K.board.id ? 'cur' : ''}" data-id="${b.id}"><button class="bsel"><b>${esc(b.name)}</b><small>${b.roomId ? esc(roomName(b.roomId) || 'Kanal') : 'Für alle'}${b.online ? ` · <span class="dot"></span>${b.online} online` : ''}</small></button><button class="ib" data-ren title="Umbenennen">${icon('edit')}</button>${b.canManage ? `<button class="ib danger" data-del title="Löschen">${icon('trash')}</button>` : ''}</div>`;
  const rooms = roomList();
  const p = openPop('boards', anchor, `<div class="scroll boards">${list.map(row).join('')}</div><div class="newb"><input class="search" id="nb-name" placeholder="Neues Board …" maxlength="60"><select id="nb-room"><option value="">Für alle</option>${rooms.map(r => `<option value="${r.id}" ${OC() && OC().activeRoom === r.id ? 'selected' : ''}>Nur # ${esc(r.name)}</option>`).join('')}</select><button class="btn" id="nb-add">${icon('plus')}Anlegen</button></div>`, 'boardspop'); if (!p) return;
  p.onclick = async e => {
    const r = e.target.closest('.brow'); const id = r && r.dataset.id;
    try {
      if (e.target.closest('.bsel')) { closePop(); hooks.switchBoard(id); }
      else if (e.target.closest('[data-ren]')) { const cur = list.find(b => b.id === id), n = prompt('Neuer Name des Boards:', cur.name); if (n && n.trim()) { await api('/api/komu/boards/rename', { id, name: n.trim() }); closePop(); if (K.board && id === K.board.id) { K.board.name = n.trim(); setBoardName(n.trim()); } showBoards(anchor); } }
      else if (e.target.closest('[data-del]')) { const cur = list.find(b => b.id === id); if (confirm('Board „' + cur.name + '“ mit allem Inhalt endgültig löschen?')) { await api('/api/komu/boards/delete', { id }); closePop(); if (K.board && id === K.board.id) hooks.switchBoard(null); else showBoards(anchor); } }
      else if (e.target.closest('#nb-add')) { const name = $('#nb-name', p).value.trim() || 'Neues Board', roomId = $('#nb-room', p).value || null; const link = location.origin + '/#app=komuboard&board=BOARDID'; const d = await api('/api/komu/boards', { name, roomId, link }); closePop(); hooks.switchBoard(d.board.id); }
    } catch (err) { toast(err.message); }
  };
  $('#nb-name', p).onkeydown = e => { if (e.key === 'Enter') $('#nb-add', p).click(); };
}

// ---------- Teilen ----------
function boardLink() { const o = OC(); return o ? o.link('komuboard', 'board=' + K.board.id) : location.origin + '/#app=komuboard&board=' + K.board.id; }
function showShare(anchor) {
  if (!K.board) return; const rooms = roomList();
  const p = openPop('share', anchor, `<h4>Board teilen</h4><div class="copyrow"><input readonly value="${esc(boardLink())}" id="sh-link"><button class="btn" id="sh-copy">${icon('copy')}Kopieren</button></div>
  ${K.board.roomId ? '<p class="muted">Dieses Board ist an einen Kanal gebunden: nur Mitglieder des Kanals können es öffnen.</p>' : '<p class="muted">Alle Mitglieder dieses Servers können das Board öffnen.</p>'}
  ${rooms.length ? `<h4>In einen Kanal senden</h4><div class="scroll rooms">${rooms.map(r => `<button class="room" data-room="${r.id}"># ${esc(r.name)}${icon('send')}</button>`).join('')}</div>` : ''}`, 'sharepop'); if (!p) return;
  $('#sh-copy', p).onclick = async () => { const i = $('#sh-link', p); try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand && document.execCommand('copy'); } toast('Link kopiert.'); };
  p.onclick = async e => { const b = e.target.closest('[data-room]'); if (!b) return; try { await api('/api/komu/share', { board: K.board.id, roomId: b.dataset.room, link: boardLink() }); toast('Link im Kanal gepostet.'); closePop(); } catch (err) { toast(err.message); } };
}

// ---------- Export ----------
function pdfFromJpeg(jpeg, wpx, hpx) {
  const w = wpx * 0.75, h = hpx * 0.75, enc = new TextEncoder(), chunks = [], offs = []; let len = 0;
  const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>')); obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${wpx} /Height ${hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push('\nendstream'); });
  const cs = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm /Im0 Do Q`; obj(5, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
  const xr = len; push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  const out = new Uint8Array(len); let p = 0; for (const c of chunks) { out.set(c, p); p += c.length; } return new Blob([out], { type: 'application/pdf' });
}
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 4000); };
function showExport() {
  if (!K.order.length) return toast('Das Board ist noch leer.');
  const hasSel = K.sel.size > 0, rooms = roomList();
  const m = modal(`<h3>Exportieren</h3><div class="form">
    <label>Format<select id="ex-fmt"><option value="png">PNG-Bild</option><option value="pdf">PDF-Dokument</option></select></label>
    <label>Hintergrund<select id="ex-bg"><option value="grid">Raster</option><option value="solid">Weiß</option><option value="transparent">Transparent (nur PNG)</option></select></label>
    <label>Umfang<select id="ex-scope"><option value="all">Gesamtes Board</option>${hasSel ? '<option value="sel" selected>Nur Auswahl</option>' : ''}</select></label>
    <label>Qualität<select id="ex-q"><option value="1">Normal</option><option value="2" selected>Hoch</option><option value="3">Sehr hoch</option></select></label>
    ${rooms.length ? `<label>Kanal<select id="ex-room">${rooms.map(r => `<option value="${r.id}" ${(K.board.roomId || (OC() && OC().activeRoom)) === r.id ? 'selected' : ''}># ${esc(r.name)}</option>`).join('')}</select></label>` : ''}
  </div><div class="btns"><button class="btn primary" id="ex-dl">${icon('download')}Herunterladen</button>${rooms.length ? `<button class="btn" id="ex-send">${icon('send')}In Kanal senden</button>` : ''}</div><p class="muted" id="ex-msg"></p>`, 'export');
  const make = async () => {
    const fmt = $('#ex-fmt', m).value; let bg = $('#ex-bg', m).value; if (fmt === 'pdf' && bg === 'transparent') bg = 'solid';
    const c = await renderExport({ ids: $('#ex-scope', m).value === 'sel' ? [...K.sel] : null, bg, scale: +$('#ex-q', m).value });
    if (!c) throw new Error('Nichts zu exportieren.');
    const base = (K.board.name || 'Board').replace(/[^\w\u00C0-\u024F -]+/g, '_').slice(0, 50);
    if (fmt === 'png') return { blob: await new Promise(r => c.toBlob(r, 'image/png')), name: base + '.png' };
    const jb = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); return { blob: pdfFromJpeg(new Uint8Array(await jb.arrayBuffer()), c.width, c.height), name: base + '.pdf' };
  };
  $('#ex-dl', m).onclick = async () => { try { $('#ex-msg', m).textContent = 'Wird erstellt …'; const r = await make(); download(r.blob, r.name); m.close(); } catch (e) { $('#ex-msg', m).textContent = e.message; } };
  const sendBtn = $('#ex-send', m);
  if (sendBtn) sendBtn.onclick = async () => { try { $('#ex-msg', m).textContent = 'Wird gesendet …'; const r = await make(), o = OC(); await o.uploadFile(r.blob, r.name, $('#ex-room', m).value); toast('Export im Kanal abgelegt.'); m.close(); } catch (e) { $('#ex-msg', m).textContent = e.message || 'Senden fehlgeschlagen.'; } };
}

// ---------- Hilfe ----------
function showHelp() {
  const rows = [['V', 'Auswählen'], ['H oder Leertaste', 'Ansicht verschieben'], ['P', 'Stift'], ['M', 'Textmarker'], ['E', 'Radierer'], ['N', 'Haftnotiz'], ['T', 'Text'], ['R', 'Formen'], ['L', 'Linie / Pfeil'], ['S', 'Sticker'], ['I', 'Bild einfügen'], ['/', 'Cursor-Nachricht'], ['Strg+Z / Strg+Umschalt+Z', 'Rückgängig / Wiederholen'], ['Strg+C / V / X / D', 'Kopieren / Einfügen / Ausschneiden / Duplizieren'], ['Strg+G (+Umschalt)', 'Gruppieren / Auflösen'], ['Strg+L', 'Sperren / Entsperren'], ['Strg+A', 'Alles auswählen'], ['Entf', 'Löschen'], ['Pfeiltasten (+Umschalt)', 'Verschieben (größere Schritte)'], ['+ / − / 0 / 1', 'Zoom / Zurücksetzen / Alles zeigen'], ['Doppelklick', 'Text bearbeiten oder neuen Text anlegen'], ['Alt + Ziehen', 'Duplizieren beim Verschieben'], ['Mausrad / Zwei Finger', 'Zoomen und verschieben']];
  modal(`<h3>Bedienung und Kürzel</h3><div class="keys">${rows.map(r => `<div><kbd>${esc(r[0])}</kbd><span>${esc(r[1])}</span></div>`).join('')}</div><p class="muted">Auf dem iPad: Ein Finger zeichnet oder wählt, zwei Finger verschieben und zoomen. Alle Änderungen erscheinen sofort bei allen, die dasselbe Board geöffnet haben.</p>`, 'help');
}

// ---------- Bilder ----------
async function toBlob(file) {
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) throw new Error('Bild konnte nicht gelesen werden.');
  const max = 2048, s = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const png = /png|gif|webp/.test(file.type) || file.type === '';
  if (s === 1 && file.size < 1.5e6 && /^image\/(png|jpeg|gif|webp)$/.test(file.type)) return { blob: file, w, h };
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); } x.drawImage(bmp, 0, 0, w, h);
  return { blob: await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.9)), w, h };
}
export async function addImage(file, at) {
  try {
    if (/svg/.test(file.type) || /\.svg$/i.test(file.name)) return importSvgFile(file);
    if (!/^image\//.test(file.type)) return toast('Das ist keine Bilddatei.');
    toast('Bild wird hochgeladen …', 1500);
    const { blob, w, h } = await toBlob(file);
    const r = await fetch('/api/komu/upload?board=' + encodeURIComponent(K.board.id), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload fehlgeschlagen.');
    const maxW = 480, sc = Math.min(1, maxW / w, 480 / h * (w / h)), ow = Math.max(40, w * sc), oh = Math.max(40, h * sc);
    const c = at || viewCenterWorld(); const id = create({ type: 'image', key: d.key, x: c.x - ow / 2, y: c.y - oh / 2, w: ow, h: oh, rot: 0 });
    if (id) { setTool('select'); select([id]); }
  } catch (e) { toast(e.message || 'Bild konnte nicht eingefügt werden.'); }
}

// ---------- Tastatur & Einfügen ----------
let chatT = null;
function openChat() {
  const i = $('#chat'); i.hidden = false; i.value = ''; i.focus();
  i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { i.hidden = true; i.blur(); } else if (e.key === 'Enter') { const t = i.value.trim().slice(0, 80); i.hidden = true; i.blur(); if (t) { K.chat = t; sendAware(true); clearTimeout(chatT); chatT = setTimeout(() => { K.chat = ''; sendAware(true); redraw(); }, 6000); redraw(); } } };
}
function bindKeys() {
  document.addEventListener('keydown', e => {
    const t = e.target; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod) {
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'c') { if (copySel()) try { navigator.clipboard.writeText('komuboard:' + Date.now()); } catch {} } else if (k === 'x') { if (copySel()) { deleteSel(); } }
      else if (k === 'v') { /* paste-Ereignis übernimmt */ } else if (k === 'd') { e.preventDefault(); duplicate(); } else if (k === 'a') { e.preventDefault(); selectAll(); }
      else if (k === 'g') { e.preventDefault(); e.shiftKey ? ungroupSel() : groupSel(); } else if (k === 'l') { e.preventDefault(); lockSel(!selObjs().every(o => o.locked)); }
      else if (k === ']') { e.preventDefault(); reorder('front'); } else if (k === '[') { e.preventDefault(); reorder('back'); }
      else if (k === 'b' && selObjs().some(o => canEditText(o))) { e.preventDefault(); toggleFmt('bold'); } else if (k === 'i' && selObjs().some(o => canEditText(o))) { e.preventDefault(); toggleFmt('italic'); } else if (k === 'u' && selObjs().some(o => canEditText(o))) { e.preventDefault(); toggleFmt('underline'); }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (K.sel.size) { e.preventDefault(); deleteSel(); } return; }
    if (e.key === 'Escape') { closePop(); if (K.tool !== 'select') setTool('select'); else clearSel(); return; }
    if (e.key === 'Enter') { const o = selObjs(); if (o.length === 1 && canEditText(o[0])) { e.preventDefault(); startEdit(o[0].id); } return; }
    if (e.key.startsWith('Arrow') && K.sel.size) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0); return; }
    const map = { v: 'select', h: 'hand', p: 'pen', m: 'highlighter', e: 'eraser', n: 'sticky', t: 'text', r: 'shape', l: 'connector', s: 'stamp' };
    if (map[k] && !e.altKey) { e.preventDefault(); if (k === 's') { setTool('stamp'); showStampWheel($('[data-tool=stamp]')); } else if (k === 'r') { setTool('shape'); showShapes($('[data-tool=shape]')); } else { closePop(); setTool(map[k]); } return; }
    if (k === 'i') { $('#file-img').click(); return; }
    if (k === '+' || k === '=') zoomBy(1.2); else if (k === '-') zoomBy(0.83); else if (k === '0') setZoom(1); else if (k === '1') fitView(); else if (k === '/') { e.preventDefault(); openChat(); }
  });
  function toggleFmt(f) { const all = selObjs().filter(canEditText); const cur = all.every(o => o[f]); patchSel(o => canEditText(o) && o.type !== 'connector' ? { [f]: !cur } : null); renderProps(); }
  document.addEventListener('paste', async e => {
    if (/^(INPUT|TEXTAREA)$/.test((e.target || {}).tagName)) return;
    const cd = e.clipboardData; if (!cd) return;
    const files = [...cd.files].filter(f => /^image\//.test(f.type));
    if (files.length) { e.preventDefault(); for (const f of files) await addImage(f); return; }
    const text = cd.getData('text/plain');
    if (text && !text.startsWith('komuboard:')) {
      e.preventDefault(); const c = viewCenterWorld(); const id = create({ type: 'text', x: c.x - 130, y: c.y - 20, w: 300, h: 40, text: text.slice(0, 2000), ink: K.defaults.text.ink, fontSize: K.defaults.text.fontSize });
      if (id) select([id]); return;
    }
    e.preventDefault(); paste();
  });
  const cvEl = $('#cv');
  cvEl.addEventListener('dragover', e => { e.preventDefault(); });
  cvEl.addEventListener('drop', e => { e.preventDefault(); const at = s2w(e.offsetX, e.offsetY); for (const f of e.dataTransfer.files) addImage(f, at); });
  $('#file-img').onchange = e => { for (const f of e.target.files) addImage(f); e.target.value = ''; };
  $('#file-svg').onchange = e => { const f = e.target.files[0]; if (f) importSvgFile(f); e.target.value = ''; };
}

export function initUI() { buildDock(); bindProps(); bindHeader(); bindKeys(); renderDock(); renderHist(); renderProps(); $('#z-pct').textContent = '100 %'; }
export { showBoards, shapeDef, canvasSize };
