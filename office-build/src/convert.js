// Konvertierung zwischen Univer-Snapshots / Folien-Daten und Office-Formaten.
// Wird nur bei Bedarf nachgeladen (dynamic import). Alle Funktionen sind reine Daten-Funktionen (kein DOM nötig, außer docxToDoc).
import ExcelJS from 'exceljs';
import * as docx from 'docx';
import mammoth from 'mammoth/mammoth.browser.js';
import PptxGenJS from 'pptxgenjs';

const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

// ---------------- gemeinsame Helfer ----------------
export function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
export function colIndex(s) { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; }
export function parseA1(a1) {
  const m = String(a1 || '').trim().replace(/\$/g, '').match(/^([A-Za-z]{1,3})(\d{1,7})(?::([A-Za-z]{1,3})(\d{1,7}))?$/);
  if (!m) return null;
  const c1 = colIndex(m[1]), r1 = +m[2] - 1, c2 = m[3] ? colIndex(m[3]) : c1, r2 = m[4] ? +m[4] - 1 : r1;
  return { r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: Math.min(c1, c2), c2: Math.max(c1, c2) };
}
const cellVal = c => (c == null ? '' : c.v != null ? c.v : (c.p && c.p.body && String(c.p.body.dataStream || '').replace(/[\r\n]+$/, '')) || '');
export function sheetList(data) { const s = data.sheets || {}; const order = Array.isArray(data.sheetOrder) && data.sheetOrder.length ? data.sheetOrder : Object.keys(s); return order.map(k => s[k]).filter(Boolean); }
export function usedRange(sh) {
  let r2 = -1, c2 = -1; const cd = sh.cellData || {};
  for (const r of Object.keys(cd)) for (const c of Object.keys(cd[r] || {})) if (cellVal(cd[r][c]) !== '') { r2 = Math.max(r2, +r); c2 = Math.max(c2, +c); }
  return r2 < 0 ? null : { r1: 0, r2, c1: 0, c2 };
}
export function readRange(data, a1, sheetIdx = 0) {
  const sh = sheetList(data)[sheetIdx]; if (!sh) return [];
  const rg = a1 ? parseA1(a1) : usedRange(sh); if (!rg) return [];
  const out = [];
  for (let r = rg.r1; r <= Math.min(rg.r2, rg.r1 + 999); r++) { const row = []; for (let c = rg.c1; c <= Math.min(rg.c2, rg.c1 + 99); c++) row.push(cellVal(((sh.cellData || {})[r] || {})[c])); out.push(row); }
  return out;
}
const num = x => (typeof x === 'number' ? x : (typeof x === 'string' && x.trim() !== '' && isFinite(x.replace(',', '.')) ? Number(x.replace(',', '.')) : NaN));
export function rangeToChart(rows, hasHeader = true) {
  if (!rows.length) return { labels: [], series: [] };
  const head = hasHeader ? rows[0] : rows[0].map((_, i) => 'Reihe ' + (i + 1)), body = hasHeader ? rows.slice(1) : rows;
  const labels = body.map(r => String(r[0] == null ? '' : r[0]));
  const series = []; for (let c = 1; c < head.length; c++) series.push({ name: String(head[c] || 'Reihe ' + c), data: body.map(r => { const n = num(r[c]); return isNaN(n) ? 0 : n; }) });
  return { labels, series };
}
const blobOf = (buf, type) => new Blob([buf], { type });
const argb = c => { if (!c) return undefined; const s = String(c).trim(); let m = s.match(/^#?([0-9a-f]{6})$/i); if (m) return 'FF' + m[1].toUpperCase(); m = s.match(/^#?([0-9a-f]{3})$/i); if (m) return 'FF' + m[1].split('').map(x => x + x).join('').toUpperCase(); m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i); if (m) return 'FF' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); return undefined; };
const hexOf = a => (a && a.length === 8 ? '#' + a.slice(2) : a && a.length === 6 ? '#' + a : undefined);

// ---------------- Tabelle: XLSX / CSV ----------------
export async function sheetToXlsx(data) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Offline Chat';
  const styles = data.styles || {};
  for (const sh of sheetList(data)) {
    const ws = wb.addWorksheet(String(sh.name || 'Tabelle').replace(/[\\/?*:[\]]/g, '_').slice(0, 31) || 'Tabelle');
    const cd = sh.cellData || {};
    for (const r of Object.keys(cd)) for (const c of Object.keys(cd[r] || {})) {
      const cell = cd[r][c]; if (!cell) continue; const x = ws.getCell(+r + 1, +c + 1);
      const v = cellVal(cell);
      if (cell.f) x.value = { formula: String(cell.f).replace(/^=/, ''), result: v === '' ? undefined : v }; else if (v !== '') x.value = v;
      let s = cell.s; if (typeof s === 'string') s = styles[s]; if (s && typeof s === 'object') {
        const font = {}; if (s.bl) font.bold = true; if (s.it) font.italic = true; if (s.ul && s.ul.s) font.underline = true; if (s.st && s.st.s) font.strike = true; if (s.fs) font.size = s.fs; if (s.ff) font.name = s.ff; const fc = argb(s.cl && s.cl.rgb); if (fc) font.color = { argb: fc };
        if (Object.keys(font).length) x.font = font;
        const bg = argb(s.bg && s.bg.rgb); if (bg) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        if (s.ht) x.alignment = { horizontal: ({ 1: 'left', 2: 'center', 3: 'right' })[s.ht] }; if (s.tb === 3) x.alignment = { ...(x.alignment || {}), wrapText: true };
        if (s.n && s.n.pattern) x.numFmt = s.n.pattern;
      }
    }
    const cols = sh.columnData || {}; for (const c of Object.keys(cols)) if (cols[c] && cols[c].w) ws.getColumn(+c + 1).width = Math.max(4, cols[c].w / 7);
    for (const mg of sh.mergeData || []) { try { ws.mergeCells(mg.startRow + 1, mg.startColumn + 1, mg.endRow + 1, mg.endColumn + 1); } catch {} }
  }
  if (!wb.worksheets.length) wb.addWorksheet('Tabelle1');
  return blobOf(await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
const EPOCH = Date.UTC(1899, 11, 30);
export async function xlsxToSheet(buf, title) {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
  const sheets = {}, order = []; let i = 0;
  wb.eachSheet(ws => {
    const sid = 'sheet-' + (++i); order.push(sid); const cellData = {}; const columnData = {};
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      const rd = {};
      row.eachCell({ includeEmpty: false }, (cell, cn) => {
        let v = cell.value, f, o = {};
        if (v && typeof v === 'object') {
          if (v instanceof Date) { v = (v.getTime() - EPOCH) / 86400000; o.s = { n: { pattern: 'yyyy-mm-dd' } }; }
          else if (v.formula != null || v.sharedFormula != null) { f = '=' + (v.formula || cell.formula || ''); v = v.result != null && typeof v.result !== 'object' ? v.result : ''; }
          else if (v.richText) v = v.richText.map(t => t.text).join('');
          else if (v.text != null) v = v.text; else if (v.error) v = v.error; else v = String(v);
        }
        if (v === null || v === undefined) v = '';
        if (typeof v === 'boolean') o.t = 4; // Univer: boolean
        o.v = v; if (f) o.f = f;
        const st = o.s || {}; const fo = cell.font || {};
        if (fo.bold) st.bl = 1; if (fo.italic) st.it = 1; if (fo.underline) st.ul = { s: 1 }; if (fo.strike) st.st = { s: 1 }; if (fo.size) st.fs = fo.size; if (fo.name) st.ff = fo.name;
        const fcol = hexOf(fo.color && fo.color.argb); if (fcol) st.cl = { rgb: fcol };
        const fg = cell.fill && cell.fill.fgColor && hexOf(cell.fill.fgColor.argb); if (fg && cell.fill.pattern === 'solid') st.bg = { rgb: fg };
        const al = cell.alignment && cell.alignment.horizontal; if (al) st.ht = ({ left: 1, center: 2, right: 3 })[al] || 0; if (cell.alignment && cell.alignment.wrapText) st.tb = 3;
        if (cell.numFmt && cell.numFmt !== 'General' && !st.n) st.n = { pattern: cell.numFmt };
        if (Object.keys(st).length) o.s = st;
        rd[cn - 1] = o;
      });
      cellData[rn - 1] = rd;
    });
    ws.columns && ws.columns.forEach((c, ci) => { if (c && c.width) columnData[ci] = { w: Math.round(c.width * 7) }; });
    const mergeData = []; try { for (const key of Object.keys(ws.model.merges ? Object.fromEntries(ws.model.merges.map(m => [m, 1])) : {})) { const p = parseA1(key); if (p) mergeData.push({ startRow: p.r1, endRow: p.r2, startColumn: p.c1, endColumn: p.c2 }); } } catch {}
    sheets[sid] = { id: sid, name: ws.name, rowCount: Math.max(100, (ws.rowCount || 0) + 50), columnCount: Math.max(20, (ws.columnCount || 0) + 5), cellData, columnData, mergeData };
  });
  if (!order.length) { order.push('sheet-1'); sheets['sheet-1'] = { id: 'sheet-1', name: 'Tabelle1', rowCount: 100, columnCount: 20, cellData: {} }; }
  return { id: uid(), name: title || 'Import', appVersion: '3.0.0-alpha', locale: 'deDE', styles: {}, sheetOrder: order, sheets };
}
export function sheetToCsv(data, idx = 0) {
  const rows = readRange(data, '', idx);
  const q = v => { const s = String(v == null ? '' : v); return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n');
}
export function csvToSheet(text, title) {
  text = String(text || '').replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/, 1)[0] || ''; const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length && first.includes(';') ? ';' : (first.includes('\t') ? '\t' : ',');
  const rows = []; let row = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += ch; }
    else if (ch === '"') inQ = true; else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const cellData = {}; let cols = 0;
  rows.forEach((r, i) => { cellData[i] = {}; r.forEach((v, j) => { cols = Math.max(cols, j + 1); if (v === '') return; const n = num(v); cellData[i][j] = { v: !isNaN(n) && /^-?[\d.,]+$/.test(v.trim()) ? n : v }; }); });
  return { id: uid(), name: title || 'CSV', appVersion: '3.0.0-alpha', locale: 'deDE', styles: {}, sheetOrder: ['sheet-1'], sheets: { 'sheet-1': { id: 'sheet-1', name: 'Tabelle1', rowCount: Math.max(100, rows.length + 50), columnCount: Math.max(20, cols + 5), cellData } } };
}

// ---------------- Dokument ----------------
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
// Zerlegt einen Univer-Dokument-Snapshot in Absätze mit Textabschnitten: [{text, runs:[{text,style}], style, bullet}]
export function docParagraphs(data) {
  const body = data.body || {}, ds = String(body.dataStream || ''), paras = body.paragraphs || [], runs = body.textRuns || [];
  const out = []; let prev = 0;
  const sorted = paras.slice().sort((a, b) => a.startIndex - b.startIndex);
  for (const p of sorted) {
    const text = ds.slice(prev, p.startIndex); const segs = [];
    let pos = prev; const rs = runs.filter(r => r.ed > prev && r.st < p.startIndex).sort((a, b) => a.st - b.st);
    for (const r of rs) { const st = Math.max(r.st, prev), ed = Math.min(r.ed, p.startIndex); if (st > pos) segs.push({ text: ds.slice(pos, st), style: {} }); segs.push({ text: ds.slice(st, ed), style: r.ts || {} }); pos = ed; }
    if (pos < p.startIndex) segs.push({ text: ds.slice(pos, p.startIndex), style: {} });
    out.push({ text: text.replace(CTRL, ' '), runs: segs.map(s => ({ ...s, text: s.text.replace(CTRL, ' ') })), style: p.paragraphStyle || {}, bullet: p.bullet || null });
    prev = p.startIndex + 1;
  }
  return out;
}
const headLevel = p => { const t = p.style && p.style.namedStyleType; return t >= 4 && t <= 8 ? t - 3 : t === 2 ? 0 : -1; };
export async function docToDocx(data) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = docx;
  const HL = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5];
  const children = docParagraphs(data).map(p => {
    const lv = headLevel(p), al = p.style && p.style.horizontalAlign;
    const runs = p.runs.length ? p.runs : [{ text: '', style: {} }];
    return new Paragraph({
      heading: lv === 0 ? HeadingLevel.TITLE : lv > 0 ? HL[lv - 1] : undefined,
      alignment: al === 2 ? AlignmentType.CENTER : al === 3 ? AlignmentType.RIGHT : al === 4 || al === 5 ? AlignmentType.JUSTIFIED : undefined,
      bullet: p.bullet ? { level: Math.min(8, p.bullet.nestingLevel || 0) } : undefined,
      children: runs.map(r => { const s = r.style || {}; const c = s.cl && s.cl.rgb && String(s.cl.rgb).replace('#', ''); return new TextRun({ text: r.text, bold: !!s.bl, italics: !!s.it, underline: s.ul && s.ul.s ? {} : undefined, strike: !!(s.st && s.st.s), size: s.fs ? Math.round(s.fs * 2) : undefined, font: s.ff || undefined, color: c && /^[0-9a-f]{6}$/i.test(c) ? c : undefined }); }),
    });
  });
  const d = new Document({ creator: 'Offline Chat', title: data.title || 'Dokument', sections: [{ children }] });
  return blobOf(await Packer.toArrayBuffer(d), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
export function docToText(data) { return docParagraphs(data).map(p => p.text).join('\n'); }
export function docToMd(data) {
  return docParagraphs(data).map(p => {
    const lv = headLevel(p);
    const t = p.runs.map(r => { const s = r.text; if (!s.trim()) return s; const st = r.style || {}, lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0]; let core = s.trim(); if (st.bl) core = '**' + core + '**'; if (st.it) core = '*' + core + '*'; return lead + core + trail; }).join('').replace(/ +$/, '');
    return (lv >= 0 ? '#'.repeat(Math.max(1, lv || 1)) + ' ' : p.bullet ? '  '.repeat(p.bullet.nestingLevel || 0) + '- ' : '') + t;
  }).join('\n');
}
// Baut einen Univer-Dokument-Snapshot aus Absatz-Beschreibungen: [{text|runs:[{text,bl,it,ul}], h:0..5(0=Titel,1..5=Überschrift), bullet:bool, align}]
export function buildDoc(list, title) {
  let ds = '', paragraphs = [], textRuns = [];
  for (const p of list.length ? list : [{ text: '' }]) {
    const runs = p.runs || [{ text: p.text || '' }];
    for (const r of runs) { const t = String(r.text == null ? '' : r.text).replace(CTRL, ' ').replace(/[\r\n]/g, ' '); if (!t) continue; const ts = {}; if (r.bl) ts.bl = 1; if (r.it) ts.it = 1; if (r.ul) ts.ul = { s: 1 }; if (Object.keys(ts).length) textRuns.push({ st: ds.length, ed: ds.length + t.length, ts }); ds += t; }
    const ps = {}; if (p.h != null) ps.namedStyleType = p.h === 0 ? 2 : 3 + p.h; if (p.align) ps.horizontalAlign = p.align;
    const para = { startIndex: ds.length }; if (Object.keys(ps).length) para.paragraphStyle = ps;
    if (p.bullet) para.bullet = { listType: 'BULLET_LIST', listId: 'oc-list', nestingLevel: 0, textStyle: { fs: 20 } };
    paragraphs.push(para); ds += '\r';
  }
  ds += '\n';
  const out = { id: uid(), title: title || 'Dokument', documentStyle: {}, body: { dataStream: ds, textRuns, paragraphs, sectionBreaks: [{ startIndex: ds.length - 1 }] } };
  if (list.some(p => p.bullet)) out.lists = { 'oc-list': { listType: 'BULLET_LIST', nestingLevel: [{ bulletAlign: 0, indentFirstLine: { v: 0 }, indentStart: { v: 18 }, hanging: { v: 18 }, glyphFormat: '%0', textStyle: { fs: 20 }, listType: 'BULLET_LIST' }] } };
  return out;
}
function inlineMd(s) {
  const runs = []; const re = /(\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__)/g; let last = 0, m;
  while ((m = re.exec(s))) { if (m.index > last) runs.push({ text: s.slice(last, m.index) }); const t = m[0]; if (t.startsWith('**')) runs.push({ text: t.slice(2, -2), bl: 1 }); else if (t.startsWith('__')) runs.push({ text: t.slice(2, -2), ul: 1 }); else runs.push({ text: t.slice(1, -1), it: 1 }); last = m.index + t.length; }
  if (last < s.length) runs.push({ text: s.slice(last) }); return runs.length ? runs : [{ text: '' }];
}
export function mdToDoc(text, title) {
  const list = String(text || '').split(/\r?\n/).map(line => {
    let m = line.match(/^(#{1,5})\s+(.*)$/); if (m) return { runs: inlineMd(m[2]), h: m[1].length };
    m = line.match(/^\s*[-*+]\s+(.*)$/); if (m) return { runs: inlineMd(m[1]), bullet: true };
    return { runs: inlineMd(line) };
  });
  return buildDoc(list, title);
}
export async function docxToDoc(buf, title) {
  const res = await mammoth.convertToHtml({ arrayBuffer: buf }, { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) });
  const dom = new DOMParser().parseFromString('<body>' + res.value + '</body>', 'text/html');
  const list = [];
  const inl = (node, st, out) => {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) { if (ch.nodeValue) out.push({ text: ch.nodeValue, ...st }); continue; }
      if (ch.nodeType !== 1) continue; const tag = ch.tagName.toLowerCase();
      if (tag === 'img') continue; if (tag === 'br') { out.push({ text: ' ', ...st }); continue; }
      const s2 = { ...st }; if (tag === 'strong' || tag === 'b') s2.bl = 1; if (tag === 'em' || tag === 'i') s2.it = 1; if (tag === 'u') s2.ul = 1;
      inl(ch, s2, out);
    }
  };
  const block = (el, extra = {}) => { const runs = []; inl(el, {}, runs); list.push({ runs: runs.length ? runs : [{ text: '' }], ...extra }); };
  const walk = parent => {
    for (const el of parent.children) {
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) block(el, { h: Math.min(5, +tag[1]) });
      else if (tag === 'p') block(el);
      else if (tag === 'ul' || tag === 'ol') { for (const li of el.children) if (li.tagName.toLowerCase() === 'li') block(li, { bullet: true }); }
      else if (tag === 'table') { for (const tr of el.querySelectorAll('tr')) list.push({ text: [...tr.children].map(td => td.textContent.trim()).join('\t') }); }
      else walk(el);
    }
  };
  walk(dom.body);
  return buildDoc(list, title);
}

// ---------------- Folien ----------------
export function slidesFromDoc(docData, title) {
  const paras = docParagraphs(docData); const slides = []; let cur = null;
  const mkTitle = t => ({ id: uid(), t: 'text', x: 70, y: 50, w: 1140, h: 100, text: t, fs: 48, bold: 1, color: '#1f2430', align: 'left' });
  const flush = () => { if (cur) { if (cur.body.length) cur.slide.objs.push({ id: uid(), t: 'text', x: 70, y: 180, w: 1140, h: 480, text: cur.body.join('\n'), fs: 28, color: '#344054', align: 'left' }); slides.push(cur.slide); } cur = null; };
  for (const p of paras) {
    const lv = headLevel(p), t = p.text.trim();
    if (lv >= 0 && lv <= 1 && t) { flush(); cur = { slide: { id: uid(), bg: '#ffffff', notes: '', objs: [mkTitle(t)] }, body: [] }; }
    else if (t) { if (!cur) cur = { slide: { id: uid(), bg: '#ffffff', notes: '', objs: [mkTitle(title || 'Präsentation')] }, body: [] }; cur.body.push((p.bullet || lv > 1 ? '• ' : '') + t); }
    if (slides.length >= 80) break;
  }
  flush();
  return { v: 1, w: 1280, h: 720, slides: slides.length ? slides : [{ id: uid(), bg: '#ffffff', notes: '', objs: [mkTitle(title || 'Präsentation')] }], imgs: {} };
}
export async function slidesToPptx(deck) {
  const pres = new PptxGenJS(); pres.layout = 'LAYOUT_WIDE'; pres.author = 'Offline Chat';
  const W = 13.333, H = 7.5, W0 = deck.w || 1280, H0 = deck.h || 720, X = v => v / W0 * W, Y = v => v / H0 * H, hex = c => (/^#?[0-9a-f]{6}$/i.test(c || '') ? String(c).replace('#', '').toUpperCase() : undefined);
  for (const sd of deck.slides) {
    const s = pres.addSlide(); const bg = hex(sd.bg); if (bg) s.background = { color: bg };
    for (const o of sd.objs || []) {
      const pos = { x: X(o.x), y: Y(o.y), w: X(o.w), h: Y(o.h) };
      if (o.t === 'text') s.addText(String(o.text || ''), { ...pos, fontSize: Math.max(8, Math.round((o.fs || 24) * 0.75)), bold: !!o.bold, italic: !!o.italic, color: hex(o.color) || '1F2430', align: o.align || 'left', valign: 'top', fontFace: 'Calibri', margin: 4 });
      else if (o.t === 'rect' || o.t === 'ellipse') s.addShape(o.t === 'rect' ? pres.ShapeType.rect : pres.ShapeType.ellipse, { ...pos, fill: o.fill && o.fill !== 'none' ? { color: hex(o.fill) || 'DDDDDD' } : { type: 'none' }, line: { color: hex(o.stroke) || hex(o.fill) || '999999', width: o.sw || 1 } });
      else if (o.t === 'line') s.addShape(pres.ShapeType.line, { ...pos, line: { color: hex(o.stroke) || '333333', width: o.sw || 2 } });
      else if (o.t === 'image') { const src = (deck.imgs || {})[o.img]; if (src) s.addImage({ data: src, ...pos }); }
      else if (o.t === 'table') s.addTable((o.rows || []).map((r, ri) => r.map(c => ({ text: String(c == null ? '' : c), options: { bold: ri === 0, fill: ri === 0 ? { color: 'E8ECF4' } : undefined } }))), { ...pos, fontSize: Math.max(8, Math.round((o.fs || 18) * 0.75)), border: { type: 'solid', color: 'BBBBBB', pt: 0.5 }, color: '1F2430' });
      else if (o.t === 'chart' && o.series && o.series.length) { const type = o.ctype === 'line' ? pres.ChartType.line : o.ctype === 'pie' ? pres.ChartType.pie : pres.ChartType.bar; s.addChart(type, (o.ctype === 'pie' ? [o.series[0]] : o.series).map(se => ({ name: se.name, labels: o.labels, values: se.data })), { ...pos, showLegend: true, legendPos: 'b' }); }
    }
    if (sd.notes) s.addNotes(sd.notes);
  }
  return blobOf(await pres.write({ outputType: 'arraybuffer' }), 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}
