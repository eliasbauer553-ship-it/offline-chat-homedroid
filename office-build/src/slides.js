import { ocIco } from './icons.js';
// Eigener Folien-Editor (kein Univer-Pro nötig). Daten: {v:1,w:1280,h:720,slides:[{id,bg,notes,objs:[...]}],imgs:{id:dataUrl}}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
const W = 1280, H = 720;
const CSS = `
.sl{display:flex;flex-direction:column;height:100%;background:#eef0f4;color:#1f2430;font:14px system-ui,-apple-system,sans-serif;-webkit-user-select:none;user-select:none}
.sl button,.sl select,.sl input{font:inherit}
.sl-tb{display:flex;flex-wrap:wrap;gap:6px;padding:6px 8px;background:#fff;border-bottom:1px solid #d9dde6;align-items:center}
.sl-tb button,.sl-tb select{height:34px;min-width:34px;padding:0 10px;border:1px solid #cfd4de;background:#f7f8fb;border-radius:8px;cursor:pointer;color:#1f2430}
.sl-tb button:hover{background:#e9ecf3}.sl-tb button:disabled{opacity:.4}.sl-tb .sep{width:1px;height:22px;background:#d9dde6;margin:0 2px}
.sl-tb input[type=color]{width:34px;height:34px;padding:2px;border:1px solid #cfd4de;border-radius:8px;background:#fff}.sl-tb input[type=number]{width:58px;height:34px;border:1px solid #cfd4de;border-radius:8px;padding:0 6px}
.sl-main{flex:1;min-height:0;display:flex}
.sl-th{width:150px;flex:none;overflow:auto;background:#e3e6ee;padding:8px;display:flex;flex-direction:column;gap:8px}
.sl-thumb{position:relative;border:2px solid transparent;border-radius:6px;background:#fff;cursor:pointer;overflow:hidden;flex:none}
.sl-thumb.on{border-color:#4f6df5}.sl-thumb b{position:absolute;left:4px;top:2px;font-size:11px;color:#555;z-index:2;background:#fffc;padding:0 4px;border-radius:4px}
.sl-stage-wrap{flex:1;min-width:0;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;touch-action:none}
.sl-slide{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;background:#fff;box-shadow:0 2px 14px #0003;overflow:hidden}
.sl-o{position:absolute;box-sizing:border-box}
.sl-o.sel{outline:2px solid #4f6df5}.sl-o .rz{position:absolute;right:-9px;bottom:-9px;width:22px;height:22px;border-radius:50%;background:#4f6df5;border:2px solid #fff;touch-action:none;cursor:nwse-resize}
.sl-txt{white-space:pre-wrap;word-break:break-word;overflow:hidden;line-height:1.25;padding:4px;outline:none}
.sl-notes{background:#fff;border-top:1px solid #d9dde6;padding:6px 8px}.sl-notes textarea{width:100%;height:54px;border:1px solid #cfd4de;border-radius:8px;padding:6px;box-sizing:border-box;font:inherit;resize:vertical}
.sl-pres{position:fixed;inset:0;background:#000;z-index:99999;display:flex;align-items:center;justify-content:center}
.sl-pres .sl-slide{box-shadow:none}.sl-pres .x{position:fixed;right:14px;top:10px;color:#fff;background:#0008;border:0;border-radius:8px;font-size:20px;padding:6px 12px;z-index:3}
.sl-pres .cnt{position:fixed;left:14px;bottom:10px;color:#fff9;font:13px system-ui;z-index:3}
.sl-pres .speaker{position:fixed;right:16px;bottom:16px;width:min(340px,36vw);max-height:42vh;overflow:auto;background:#ffffffee;color:#1f2430;border-radius:12px;padding:12px;box-shadow:0 8px 30px #0008;font:14px system-ui;z-index:3}.sl-pres .speaker h3{font-size:13px;margin:0 0 7px}.sl-pres .speaker p{white-space:pre-wrap;line-height:1.4;margin:0}.sl-pres .speaker .next{margin-top:10px;padding-top:9px;border-top:1px solid #d9dde6;color:#667085}.sl-pres .speaker .next b{display:block;margin-bottom:3px;color:#344054}.sl-pres .speaker-toggle{position:fixed;right:14px;top:10px;color:#fff;background:#0008;border:0;border-radius:8px;font-size:13px;padding:7px 10px;z-index:3}
@media (max-width:700px){.sl-th{width:84px}}
@media print{body>*:not(#sl-print){display:none!important}#sl-print .pg{page-break-after:always;width:${W}px;height:${H}px;position:relative;overflow:hidden}@page{size:${W}px ${H}px;margin:0}}`;

let chartMod = null;
async function chartLib() { if (!chartMod) { const m = await import('chart.js/auto'); chartMod = m.default || m.Chart; } return chartMod; }

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PALETTE = ['#4f6df5', '#f5a623', '#26b57a', '#e5484d', '#8e4ec6', '#0ea5b7'];

// Rendert ein Objekt in ein Element (für Editor, Vorschau, Präsentation, Druck)
function renderObj(o, deck, charts) {
  const d = el('div', 'sl-o'); d.dataset.id = o.id;
  Object.assign(d.style, { left: o.x + 'px', top: o.y + 'px', width: o.w + 'px', height: o.h + 'px' });
  if (o.t === 'text') {
    const t = el('div', 'sl-txt'); t.textContent = o.text || ''; Object.assign(t.style, { fontSize: (o.fs || 24) + 'px', color: o.color || '#1f2430', fontWeight: o.bold ? '700' : '400', fontStyle: o.italic ? 'italic' : 'normal', textAlign: o.align || 'left', width: '100%', height: '100%', boxSizing: 'border-box' });
    d.append(t);
  } else if (o.t === 'rect' || o.t === 'ellipse') {
    Object.assign(d.style, { background: o.fill && o.fill !== 'none' ? o.fill : 'transparent', border: (o.sw || 2) + 'px solid ' + (o.stroke || o.fill || '#999'), borderRadius: o.t === 'ellipse' ? '50%' : '6px' });
  } else if (o.t === 'line') {
    Object.assign(d.style, { height: (o.sw || 3) + 'px', background: o.stroke || '#333', borderRadius: '2px' });
  } else if (o.t === 'image') {
    const i = el('img'); i.src = (deck.imgs || {})[o.img] || ''; i.draggable = false; Object.assign(i.style, { width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }); d.append(i);
  } else if (o.t === 'table') {
    const rows = o.rows || []; const t = el('table'); Object.assign(t.style, { width: '100%', borderCollapse: 'collapse', fontSize: (o.fs || 18) + 'px', color: '#1f2430', background: '#fff' });
    rows.forEach((r, ri) => { const tr = el('tr'); r.forEach(c => { const td = el(ri === 0 ? 'th' : 'td'); td.textContent = c == null ? '' : c; Object.assign(td.style, { border: '1px solid #bbb', padding: '4px 8px', textAlign: 'left', background: ri === 0 ? '#e8ecf4' : '#fff' }); tr.append(td); }); t.append(tr); }); d.append(t);
  } else if (o.t === 'chart') {
    const c = el('canvas'); c.width = Math.round(o.w); c.height = Math.round(o.h); c.style.cssText = 'width:100%;height:100%;background:#fff'; d.append(c);
    const job = chartLib().then(Chart => {
      const pie = o.ctype === 'pie';
      const ds = (pie ? [o.series[0]] : o.series).map((s, i) => ({ label: s.name, data: s.data, backgroundColor: pie ? o.labels.map((_, k) => PALETTE[k % PALETTE.length]) : PALETTE[i % PALETTE.length], borderColor: PALETTE[i % PALETTE.length], fill: false }));
      new Chart(c, { type: o.ctype || 'bar', data: { labels: o.labels, datasets: ds }, options: { animation: false, responsive: false, plugins: { legend: { display: true, position: 'bottom' } } } });
    }).catch(() => {});
    if (charts) charts.push(job);
  }
  return d;
}
function renderSlide(sd, deck, charts) { const s = el('div', 'sl-slide'); s.style.background = sd.bg || '#fff'; for (const o of sd.objs || []) s.append(renderObj(o, deck, charts)); return s; }

export async function mount({ container, data, readOnly, onChange, ctx }) {
  if (!document.getElementById('sl-css')) { const st = el('style'); st.id = 'sl-css'; st.textContent = CSS; document.head.append(st); }
  const deck = data && Array.isArray(data.slides) ? data : { v: 1, w: W, h: H, slides: [] };
  deck.imgs = deck.imgs || {}; if (!deck.slides.length) deck.slides.push({ id: uid(), bg: '#ffffff', notes: '', objs: [] });
  let cur = 0, selId = null, scale = 1, hist = [], hi = -1, thumbTimer = 0;
  const snap = () => JSON.stringify(deck.slides);
  const commit = (silent) => { hist = hist.slice(0, hi + 1); hist.push(snap()); if (hist.length > 60) hist.shift(); hi = hist.length - 1; if (!silent) onChange && onChange(); schedThumbs(); };
  hist.push(snap()); hi = 0;
  const slide = () => deck.slides[cur], sel = () => (slide().objs || []).find(o => o.id === selId);

  container.innerHTML = ''; const root = el('div', 'sl'); container.append(root);
  const tb = el('div', 'sl-tb'), main = el('div', 'sl-main'), th = el('div', 'sl-th'), wrap = el('div', 'sl-stage-wrap'), notesBox = el('div', 'sl-notes', '<textarea placeholder="Sprechernotizen …"></textarea>');
  main.append(th, wrap); root.append(tb, main, notesBox);
  const notesTa = notesBox.querySelector('textarea'); notesTa.oninput = () => { slide().notes = notesTa.value; commit(); }; if (readOnly) notesTa.disabled = true;

  const btn = (label, title, fn) => { const b = el('button', ''); if (label[0] === '@') { const q = label.indexOf(' '); b.innerHTML = ocIco(q < 0 ? label.slice(1) : label.slice(1, q), 18) + (q < 0 ? '' : '<span style="margin-left:6px">' + label.slice(q + 1) + '</span>'); } else b.textContent = label; b.title = title; b.onclick = fn; tb.append(b); return b; };
  const sep = () => tb.append(el('span', 'sep'));
  const layoutSel = el('select'); layoutSel.innerHTML = '<option value="title">Titelfolie</option><option value="content">Titel + Inhalt</option><option value="two">Zwei Spalten</option><option value="blank">Leer</option>';
  const T = (x, y, w, h, text, fs, bold, color) => ({ id: uid(), t: 'text', x, y, w, h, text, fs, bold: bold ? 1 : 0, color: color || '#1f2430', align: 'left' });
  function layoutObjs(k) {
    if (k === 'title') return [T(90, 230, 1100, 120, 'Titel', 64, 1), T(90, 370, 1100, 60, 'Untertitel', 30, 0, '#667085')];
    if (k === 'content') return [T(70, 50, 1140, 100, 'Titel', 48, 1), T(70, 180, 1140, 480, '• Punkt 1\n• Punkt 2', 28, 0, '#344054')];
    if (k === 'two') return [T(70, 50, 1140, 100, 'Titel', 48, 1), T(70, 180, 550, 480, '• Links', 28, 0, '#344054'), T(660, 180, 550, 480, '• Rechts', 28, 0, '#344054')];
    return [];
  }
  btn('@plus Folie', 'Neue Folie mit Layout', () => { deck.slides.splice(cur + 1, 0, { id: uid(), bg: '#ffffff', notes: '', objs: layoutObjs(layoutSel.value) }); cur++; selId = null; commit(); paint(); }); tb.append(layoutSel);
  btn('⧉', 'Folie duplizieren', () => { const c = JSON.parse(JSON.stringify(slide())); c.id = uid(); c.objs.forEach(o => o.id = uid()); deck.slides.splice(cur + 1, 0, c); cur++; commit(); paint(); });
  btn('@trash', 'Folie löschen', () => { if (deck.slides.length < 2) return; deck.slides.splice(cur, 1); cur = Math.min(cur, deck.slides.length - 1); selId = null; commit(); paint(); });
  btn('@up', 'Folie nach oben', () => { if (cur > 0) { [deck.slides[cur - 1], deck.slides[cur]] = [deck.slides[cur], deck.slides[cur - 1]]; cur--; commit(); paint(); } });
  btn('@down', 'Folie nach unten', () => { if (cur < deck.slides.length - 1) { [deck.slides[cur + 1], deck.slides[cur]] = [deck.slides[cur], deck.slides[cur + 1]]; cur++; commit(); paint(); } });
  sep();
  const add = o => { slide().objs.push({ id: uid(), ...o }); selId = slide().objs[slide().objs.length - 1].id; commit(); paint(); };
  btn('T', 'Textfeld', () => add({ t: 'text', x: 200, y: 250, w: 500, h: 100, text: 'Text', fs: 32, color: '#1f2430', align: 'left' }));
  btn('@rect', 'Rechteck', () => add({ t: 'rect', x: 300, y: 250, w: 300, h: 180, fill: '#4f6df5', stroke: '#4f6df5' }));
  btn('@circle', 'Ellipse', () => add({ t: 'ellipse', x: 300, y: 250, w: 240, h: 240, fill: '#f5a623', stroke: '#f5a623' }));
  btn('@line', 'Linie', () => add({ t: 'line', x: 200, y: 360, w: 500, h: 4, stroke: '#333333', sw: 4 }));
  const fileIn = el('input'); fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.style.display = 'none'; root.append(fileIn);
  btn('@image', 'Bild einfügen', () => fileIn.click());
  fileIn.onchange = async () => { const f = fileIn.files[0]; fileIn.value = ''; if (!f) return; try { const { url, w, h } = await shrink(f); const id = uid(); deck.imgs[id] = url; const k = Math.min(1, 700 / w, 450 / h); add({ t: 'image', img: id, x: 100, y: 120, w: Math.round(w * k), h: Math.round(h * k) }); } catch { ctx.toast('Bild konnte nicht geladen werden.'); } };
  btn('@table', 'Tabelle einfügen', () => { const r = Math.max(1, Math.min(20, +prompt('Zeilen', '4') || 0)), c = Math.max(1, Math.min(10, +prompt('Spalten', '3') || 0)); if (!r || !c) return; add({ t: 'table', x: 100, y: 180, w: 120 * c + 200, h: 44 * r, fs: 20, rows: Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => (i === 0 ? 'Spalte ' + (j + 1) : ''))) }); });
  btn('@chart', 'Aus Tabelle: Bereich als Tabelle/Diagramm', async () => { const r = await ctx.pickSheetRange(); if (!r) return; if (r.mode === 'chart') add({ t: 'chart', x: 140, y: 140, w: 1000, h: 500, ctype: r.ctype, labels: r.chart.labels, series: r.chart.series, src: r.src }); else add({ t: 'table', x: 100, y: 160, w: Math.min(1080, 150 * (r.rows[0] || []).length + 100), h: 44 * r.rows.length, fs: 20, rows: r.rows, src: r.src }); });
  sep();
  const undoB = btn('@undo', 'Rückgängig', () => { if (hi > 0) { hi--; deck.slides = JSON.parse(hist[hi]); cur = Math.min(cur, deck.slides.length - 1); selId = null; onChange && onChange(); paint(); } });
  const redoB = btn('@redo', 'Wiederholen', () => { if (hi < hist.length - 1) { hi++; deck.slides = JSON.parse(hist[hi]); cur = Math.min(cur, deck.slides.length - 1); selId = null; onChange && onChange(); paint(); } });
  sep();
  const mkNum = (title, key, min, max) => { const i = el('input'); i.type = 'number'; i.title = title; i.min = min; i.max = max; i.oninput = () => { const o = sel(); if (o) { o[key] = +i.value; commit(); paintStage(true); } }; tb.append(i); return i; };
  const fsIn = mkNum('Schriftgröße', 'fs', 8, 200);
  const colIn = el('input'); colIn.type = 'color'; colIn.title = 'Textfarbe / Linienfarbe'; colIn.oninput = () => { const o = sel(); if (o) { if (o.t === 'text') o.color = colIn.value; else o.stroke = colIn.value; commit(); paintStage(true); } }; tb.append(colIn);
  const fillIn = el('input'); fillIn.type = 'color'; fillIn.title = 'Füllfarbe'; fillIn.oninput = () => { const o = sel(); if (o && (o.t === 'rect' || o.t === 'ellipse')) { o.fill = fillIn.value; commit(); paintStage(true); } }; tb.append(fillIn);
  const bgIn = el('input'); bgIn.type = 'color'; bgIn.title = 'Folienhintergrund'; bgIn.oninput = () => { slide().bg = bgIn.value; commit(); paintStage(true); }; tb.append(bgIn);
  const bB = btn('B', 'Fett', () => { const o = sel(); if (o && o.t === 'text') { o.bold = o.bold ? 0 : 1; commit(); paintStage(true); } });
  const iB = btn('I', 'Kursiv', () => { const o = sel(); if (o && o.t === 'text') { o.italic = o.italic ? 0 : 1; commit(); paintStage(true); } });
  const aB = btn('@align', 'Ausrichtung (links/mitte/rechts)', () => { const o = sel(); if (o && o.t === 'text') { o.align = o.align === 'left' ? 'center' : o.align === 'center' ? 'right' : 'left'; commit(); paintStage(true); } });
  btn('⤒', 'Nach vorne', () => { const o = sel(); if (!o) return; const a = slide().objs; a.splice(a.indexOf(o), 1); a.push(o); commit(); paintStage(true); });
  btn('⤓', 'Nach hinten', () => { const o = sel(); if (!o) return; const a = slide().objs; a.splice(a.indexOf(o), 1); a.unshift(o); commit(); paintStage(true); });
  btn('@x', 'Objekt löschen', delSel);
  sep();
  btn('@play Präsentieren', 'Präsentationsmodus', () => present(cur));
  btn('@users Referent', 'Referentenansicht mit Notizen und nächster Folie', () => present(cur, true));

  function delSel() { const o = sel(); if (!o) return; const a = slide().objs; a.splice(a.indexOf(o), 1); selId = null; commit(); paintStage(true); syncTools(); }
  function syncTools() {
    const o = sel(); fsIn.disabled = !o || !(o.t === 'text' || o.t === 'table'); fsIn.value = o && o.fs ? o.fs : ''; colIn.value = o && o.t === 'text' ? (o.color || '#1f2430') : o && o.stroke ? o.stroke : '#333333'; fillIn.value = o && o.fill && o.fill[0] === '#' ? o.fill : '#4f6df5'; bgIn.value = slide().bg || '#ffffff';
    notesTa.value = slide().notes || ''; undoB.disabled = hi <= 0; redoB.disabled = hi >= hist.length - 1;
    if (readOnly) tb.querySelectorAll('button,input,select').forEach(x => { if (!/Präsentieren/.test(x.textContent)) x.disabled = true; });
  }
  function fit() { const w = wrap.clientWidth - 24, h = wrap.clientHeight - 24; scale = Math.max(0.1, Math.min(w / W, h / H)); }
  let stageEl = null;
  function paintStage(keep) {
    fit(); const charts = []; const s = renderSlide(slide(), deck, charts); stageEl = s;
    s.style.transform = `scale(${scale})`; s.style.left = ((wrap.clientWidth - W * scale) / 2) + 'px'; s.style.top = ((wrap.clientHeight - H * scale) / 2) + 'px';
    wrap.innerHTML = ''; wrap.append(s);
    s.querySelectorAll('.sl-o').forEach(d => { const o = slide().objs.find(x => x.id === d.dataset.id); if (!o) return; if (o.id === selId) { d.classList.add('sel'); if (!readOnly) { const rz = el('div', 'rz'); d.append(rz); bindResize(rz, o, d); } } bindDrag(d, o); if (o.t === 'text' && !readOnly) d.ondblclick = () => editText(d, o); });
    s.onpointerdown = e => { if (e.target === s) { selId = null; paintStage(true); syncTools(); } };
    syncTools();
  }
  function editText(d, o) {
    const t = d.querySelector('.sl-txt'); t.contentEditable = 'true'; t.style.userSelect = 'text'; t.style.webkitUserSelect = 'text'; t.focus(); const r = document.createRange(); r.selectNodeContents(t); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
    t.onblur = () => { o.text = t.innerText.replace(/\n$/, ''); t.contentEditable = 'false'; commit(); paintStage(true); };
  }
  function bindDrag(d, o) {
    d.onpointerdown = e => {
      if (e.target.classList.contains('rz') || readOnly || (e.target.isContentEditable)) return; e.stopPropagation();
      if (selId !== o.id) { selId = o.id; wrap.querySelectorAll('.sl-o').forEach(x => x.classList.remove('sel')); d.classList.add('sel'); if (!d.querySelector('.rz')) { const rz = el('div', 'rz'); d.append(rz); bindResize(rz, o, d); } syncTools(); }
      const sx = e.clientX, sy = e.clientY, ox = o.x, oy = o.y; let moved = false; d.setPointerCapture(e.pointerId);
      d.onpointermove = ev => { const dx = (ev.clientX - sx) / scale, dy = (ev.clientY - sy) / scale; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true; if (!moved) return; o.x = Math.round(ox + dx); o.y = Math.round(oy + dy); d.style.left = o.x + 'px'; d.style.top = o.y + 'px'; };
      d.onpointerup = () => { d.onpointermove = d.onpointerup = null; if (moved) commit(); };
    };
  }
  function bindResize(rz, o, d) {
    rz.onpointerdown = e => {
      e.stopPropagation(); e.preventDefault(); const sx = e.clientX, sy = e.clientY, ow = o.w, oh = o.h; rz.setPointerCapture(e.pointerId);
      rz.onpointermove = ev => { o.w = Math.max(20, Math.round(ow + (ev.clientX - sx) / scale)); o.h = o.t === 'line' ? o.h : Math.max(14, Math.round(oh + (ev.clientY - sy) / scale)); d.style.width = o.w + 'px'; d.style.height = o.h + 'px'; };
      rz.onpointerup = () => { rz.onpointermove = rz.onpointerup = null; commit(); if (o.t === 'chart') paintStage(true); };
    };
  }
  function paintThumbs() {
    th.innerHTML = '';
    deck.slides.forEach((sd, i) => {
      const k = 130 / W; const box = el('div', 'sl-thumb' + (i === cur ? ' on' : '')); box.style.height = Math.round(H * k) + 'px'; box.append(el('b', '', String(i + 1)));
      const s = renderSlide(sd, deck, null); s.style.transform = `scale(${k})`; s.style.pointerEvents = 'none'; box.append(s);
      box.onclick = () => { cur = i; selId = null; paint(); }; th.append(box);
    });
  }
  function schedThumbs() { clearTimeout(thumbTimer); thumbTimer = setTimeout(paintThumbs, 400); }
  function paint() { paintThumbs(); paintStage(); }
  new ResizeObserver(() => paintStage(true)).observe(wrap);
  addEventListener('keydown', e => {
    if (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || readOnly || document.querySelector('.sl-pres')) return;
    const o = sel(); const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); undoB.click(); }
    else if ((e.ctrlKey || e.metaKey) && (k.toLowerCase() === 'y' || (e.shiftKey && k.toLowerCase() === 'z'))) { e.preventDefault(); redoB.click(); }
    else if (o && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); delSel(); }
    else if (o && k.startsWith('Arrow')) { e.preventDefault(); const st = e.shiftKey ? 20 : 4; if (k === 'ArrowLeft') o.x -= st; if (k === 'ArrowRight') o.x += st; if (k === 'ArrowUp') o.y -= st; if (k === 'ArrowDown') o.y += st; commit(); paintStage(true); }
  });

  async function shrink(file) {
    const url = URL.createObjectURL(file); const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const k = Math.min(1, 1600 / img.width, 1600 / img.height), w = Math.round(img.width * k), h = Math.round(img.height * k); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
    return { url: c.toDataURL(file.type === 'image/png' && file.size < 400000 ? 'image/png' : 'image/jpeg', 0.85), w, h };
  }
  function present(start, speaker = false) {
    let i = start; const ov = el('div', 'sl-pres'), cnt = el('div', 'cnt'), x = el('button', 'x'), info = el('aside', 'speaker'), toggle = el('button', 'speaker-toggle'); x.innerHTML = ocIco('x', 22); toggle.textContent = 'Notizen'; ov.append(x, cnt); if (speaker) ov.append(info, toggle); document.body.append(ov);
    try { (ov.requestFullscreen || ov.webkitRequestFullscreen || (() => {})).call(ov); } catch {}
    let s = null;
    const show = () => { if (s) s.remove(); s = renderSlide(deck.slides[i], deck, []); const aside = speaker && !info.hidden ? Math.min(370, innerWidth * .38) : 0, k = Math.min((innerWidth - aside) / W, innerHeight / H); s.style.transform = `scale(${k})`; s.style.left = (innerWidth - aside - W * k) / 2 + 'px'; s.style.top = (innerHeight - H * k) / 2 + 'px'; ov.prepend(s); cnt.textContent = (i + 1) + ' / ' + deck.slides.length; if (speaker) { const now = deck.slides[i], nextSlide = deck.slides[i + 1], title = sd => ((sd?.objs || []).find(o => o.t === 'text')?.text || '—').split('\n')[0]; info.innerHTML = `<h3>Notizen · Folie ${i + 1}</h3><p>${esc(now.notes || 'Keine Sprechernotizen.')}</p><div class="next"><b>Nächste Folie</b>${esc(nextSlide ? title(nextSlide) : 'Ende der Präsentation')}</div>`; } };
    const next = () => { if (i < deck.slides.length - 1) { i++; show(); } else close(); }, prev = () => { if (i > 0) { i--; show(); } };
    const key = e => { if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); next(); } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); } else if (e.key === 'Escape') close(); };
    function close() { removeEventListener('keydown', key, true); removeEventListener('resize', show); try { if (document.fullscreenElement) document.exitFullscreen(); } catch {} ov.remove(); }
    toggle.onclick = e => { e.stopPropagation(); info.hidden = !info.hidden; show(); };
    ov.onclick = e => { if (e.target === x) return close(); if (speaker && (e.target === info || info.contains(e.target) || e.target === toggle)) return; (e.clientX < innerWidth * 0.25 ? prev : next)(); };
    addEventListener('keydown', key, true); addEventListener('resize', show); show();
  }
  async function printDeck() {
    const root = el('div'); root.id = 'sl-print'; const charts = []; deck.slides.forEach(sd => { const pg = el('div', 'pg'); pg.append(renderSlide(sd, deck, charts)); root.append(pg); }); document.body.append(root);
    root.querySelectorAll('.sl-slide').forEach(s => { s.style.position = 'relative'; s.style.boxShadow = 'none'; }); await Promise.all(charts);
    const done = () => { root.remove(); removeEventListener('afterprint', done); }; addEventListener('afterprint', done); setTimeout(() => print(), 150); setTimeout(done, 60000);
  }
  const outline = () => deck.slides.map((sd, i) => { const t = (sd.objs || []).filter(o => o.t === 'text'); return `## ${i + 1}. ${(t[0] && t[0].text || 'Folie').split('\n')[0]}\n\n${t.slice(1).map(o => o.text).join('\n\n')}${sd.notes ? '\n\n> ' + sd.notes : ''}`; }).join('\n\n');

  paint();
  return {
    getData: () => ({ v: 1, w: W, h: H, slides: deck.slides, imgs: Object.fromEntries(Object.entries(deck.imgs).filter(([k]) => deck.slides.some(s => s.objs.some(o => o.img === k)))) }),
    exports: [
      { label: 'PowerPoint (.pptx)', run: async (cv, name) => ({ blob: await cv().then(m => m.slidesToPptx(deck)), name: name + '.pptx' }) },
      { label: 'PDF (Drucken/Sichern)', run: async () => { await printDeck(); return null; } },
      { label: 'Gliederung (.md)', run: async (cv, name) => ({ blob: new Blob([outline()], { type: 'text/markdown' }), name: name + '.md' }) },
    ],
    imports: null,
    actions: [
      { label: 'Folien aus Dokument erzeugen …', run: async () => { const d = await ctx.pickOffice('doc'); if (!d) return; const m = await ctx.convert(); const nd = m.slidesFromDoc(d.data, d.title); const at = deck.slides.length; nd.slides.forEach(s => deck.slides.push(s)); cur = at; commit(); paint(); ctx.toast(nd.slides.length + ' Folien erzeugt.'); } },
    ],
    destroy() { root.remove(); },
  };
}
