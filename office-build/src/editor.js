import { ocIco } from './icons.js';
// Editor-Seite (läuft im iframe des Chats): /office/editor.html?id=<docId>
// Lädt Inhalt vom Chat-Server, speichert automatisch (Revisionsprüfung), bietet Menü für Export, Import, Verknüpfungen, Verlauf.
const q = new URLSearchParams(location.search);
const id = q.get('id') || '';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const say = (type, extra) => { try { parent.postMessage({ src: 'oc-office', id, type, ...extra }, location.origin); } catch {} };
let convertMod = null; const convert = () => (convertMod || (convertMod = import('./convert.js')));
const KIND_LABEL = { sheet: 'Tabelle', doc: 'Dokument', slide: 'Präsentation' }, KIND_ICON = { sheet: ocIco('sheet'), doc: ocIco('doc'), slide: ocIco('slide') };

async function api(url, opt) {
  try { const r = await fetch(url, { credentials: 'same-origin', ...opt }); const j = await r.json().catch(() => ({})); return { status: r.status, ...j }; } catch { return { status: 0, error: 'Keine Verbindung zum Server.' }; }
}
const post = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// ---------- kleine UI-Helfer ----------
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); }
function modal(title, html) {
  const ov = document.createElement('div'); ov.className = 'ov'; ov.innerHTML = `<div class="card"><div class="ch"><b>${esc(title)}</b><button class="x" aria-label="Schließen">${ocIco('x', 18)}</button></div><div class="cb">${html}</div></div>`;
  document.body.append(ov); const close = () => ov.remove(); ov.querySelector('.x').onclick = close; ov.onclick = e => { if (e.target === ov) close(); }; return { ov, body: ov.querySelector('.cb'), close };
}
function form(title, fields, okLabel = 'OK') {
  return new Promise(res => {
    const html = fields.map(f => f.type === 'select' ? `<label>${esc(f.label)}<select name="${f.name}">${f.options.map(o => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join('')}</select></label>` : f.type === 'checkbox' ? `<label class="chk"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}> ${esc(f.label)}</label>` : `<label>${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value || '')}"></label>`).join('') + `<div class="row"><button class="ok">${esc(okLabel)}</button></div>`;
    const m = modal(title, html); let done = false; const fin = v => { if (done) return; done = true; m.close(); res(v); };
    m.ov.querySelector('.x').addEventListener('click', () => fin(null)); m.ov.addEventListener('click', e => { if (e.target === m.ov) fin(null); });
    m.body.querySelector('.ok').onclick = () => { const v = {}; fields.forEach(f => { const el = m.body.querySelector(`[name="${f.name}"]`); v[f.name] = f.type === 'checkbox' ? el.checked : el.value; }); fin(v); };
  });
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
const safeName = s => String(s || 'Datei').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);

// ---------- Zustand ----------
let node = null, ed = null, lastJson = '', rev = 0, readOnly = false, dirty = false, saving = false, timer = 0, remoteRev = 0, lastEditors = [];
const status = (t, cls) => { const s = $('#status'); s.textContent = t; s.className = cls || ''; };
function banner() {
  const b = $('#banner'); const parts = [];
  if (readOnly) parts.push(node && node.trashed ? 'Im Papierkorb – nur Lesen.' : 'Nur Lesen.');
  if (lastEditors.length) parts.push(lastEditors.map(e => esc(e.name)).join(', ') + ' bearbeitet gerade ebenfalls.');
  if (remoteRev > rev) parts.push('Eine neuere Version liegt auf dem Server. <a href="#" id="reload">Neu laden</a>');
  b.innerHTML = parts.join(' '); b.style.display = parts.length ? 'block' : 'none'; const r = $('#reload'); if (r) r.onclick = e => { e.preventDefault(); location.reload(); };
}
async function flush(force) {
  if (!ed || readOnly || saving || (!dirty && !force)) return true;
  const data = ed.getData(), js = JSON.stringify(data);
  if (!force && js === lastJson) { dirty = false; status('Gespeichert', 'ok'); return true; }   // nichts Neues: keine neue Revision
  saving = true; dirty = false; status('Speichert …');
  const res = await post('/api/office/save', { id, rev, data }); saving = false;
  if (res.status === 200) { lastJson = js; rev = res.rev; remoteRev = rev; lastEditors = res.editors || lastEditors; status('Gespeichert', 'ok'); say('saved', { rev }); banner(); return true; }
  if (res.status === 409) { status('Konflikt', 'bad'); say('conflict'); conflictDialog(res); return false; }
  dirty = true; status(res.error || 'Speichern fehlgeschlagen – neuer Versuch …', 'bad'); say('save-error', { status: res.status }); return false;
}
function conflictDialog(res) {
  clearTimeout(timer); const m = modal('Zwischenzeitlich geändert', `<p>${res.by ? esc(res.by) + ' hat' : 'Jemand hat'} dieses Dokument in der Zwischenzeit gespeichert. Damit nichts verloren geht, wähle:</p><div class="row"><button id="c-copy">Meine Fassung als Kopie speichern</button><button id="c-reload" class="sec">Neueste Version laden (meine Änderungen verwerfen)</button></div>`);
  m.body.querySelector('#c-copy').onclick = async () => { const r = await post('/api/office/copy', { id, data: ed.getData(), title: (node.title + ' (meine Fassung)').slice(0, 80) }); if (r.error) return toast(r.error); say('created', { newId: r.node.id }); location.href = '/office/editor.html?id=' + r.node.id; };
  m.body.querySelector('#c-reload').onclick = () => { dirty = false; location.reload(); };
}
function markDirty() { if (readOnly) return; dirty = true; status('Ungespeichert …'); say('dirty'); clearTimeout(timer); timer = setTimeout(() => flush(), 1500); }

// ---------- Kontext für die Editor-Module ----------
const ctx = {
  get id() { return id; }, toast, form, convert, post, saveNow: () => flush(true),
  async pickNode(kind) {
    const r = await api('/api/office/list?roomId=' + encodeURIComponent(node.roomId)); const list = (r.list || []).filter(n => n.id !== id && (!kind || n.kind === kind));
    if (!list.length) { toast('Keine passenden Office-Dateien in diesem Raum.'); return null; }
    return new Promise(res => { const m = modal('Office-Datei wählen', list.map(n => `<button class="item" data-i="${n.id}">${KIND_ICON[n.kind]} ${esc(n.title)} <small>${KIND_LABEL[n.kind]}</small></button>`).join('')); let done = false; const fin = v => { if (!done) { done = true; m.close(); res(v); } }; m.ov.querySelector('.x').addEventListener('click', () => fin(null)); m.ov.addEventListener('click', e => { if (e.target === m.ov) fin(null); }); m.body.querySelectorAll('.item').forEach(b => b.onclick = () => fin(list.find(n => n.id === b.dataset.i))); });
  },
  async pickOffice(kind) { const n = await ctx.pickNode(kind); if (!n) return null; const d = await api('/api/office/doc/' + n.id); if (d.error) { toast(d.error); return null; } return { id: n.id, title: n.title, data: d.data }; },
  async pickSheetRange(tableOnly) {
    const d = await ctx.pickOffice('sheet'); if (!d) return null; const cv = await convert(); const used = cv.usedRange(cv.sheetList(d.data)[0] || {});
    const def = used ? cv.colName(used.c1) + (used.r1 + 1) + ':' + cv.colName(Math.min(used.c2, 9)) + (Math.min(used.r2, 29) + 1) : 'A1:D10';
    const v = await form('Bereich aus „' + d.title + '“', [{ name: 'range', label: 'Bereich (z. B. A1:D10)', value: def }, ...(tableOnly ? [] : [{ name: 'mode', label: 'Einfügen als', type: 'select', options: [{ v: 'table', l: 'Tabelle' }, { v: 'chart', l: 'Diagramm' }] }, { name: 'ctype', label: 'Diagrammtyp', type: 'select', options: [{ v: 'bar', l: 'Balken' }, { v: 'line', l: 'Linie' }, { v: 'pie', l: 'Kreis' }] }])], 'Einfügen');
    if (!v) return null; const rows = cv.readRange(d.data, v.range.trim(), 0); if (!rows.length) { toast('Der Bereich ist leer oder ungültig.'); return null; }
    return { mode: v.mode || 'table', ctype: v.ctype || 'bar', rows, chart: cv.rangeToChart(rows), src: 'office:' + d.id + '#' + v.range.trim().toUpperCase() };
  },
  async showChart(chart, label) {
    const m = modal('Diagramm ' + (label || ''), `<div class="row"><select id="ct"><option value="bar">Balken</option><option value="line">Linie</option><option value="pie">Kreis</option></select><button id="png">Als Bild speichern</button></div><canvas id="cv" width="760" height="420" style="max-width:100%;background:#fff;border:1px solid #d9dde6;border-radius:8px"></canvas>`);
    const { default: Chart } = await import('chart.js/auto'); let ch; const cols = ['#4f6df5', '#f5a623', '#26b57a', '#e5484d', '#8e4ec6', '#0ea5b7'];
    const draw = () => { if (ch) ch.destroy(); const t = m.body.querySelector('#ct').value, pie = t === 'pie'; ch = new Chart(m.body.querySelector('#cv'), { type: t, data: { labels: chart.labels, datasets: (pie ? [chart.series[0]] : chart.series).map((s, i) => ({ label: s.name, data: s.data, backgroundColor: pie ? chart.labels.map((_, k) => cols[k % cols.length]) : cols[i % cols.length], borderColor: cols[i % cols.length], fill: false })) }, options: { animation: false, responsive: false } }); };
    m.body.querySelector('#ct').onchange = draw; draw(); m.body.querySelector('#png').onclick = () => m.body.querySelector('#cv').toBlob(b => download(b, safeName(node.title) + '-diagramm.png'));
  },
};

// ---------- Menü ----------
function menu(anchor, items) {
  document.querySelectorAll('.menu').forEach(x => x.remove()); const m = document.createElement('div'); m.className = 'menu';
  items.forEach(it => { if (it === '-') { m.append(document.createElement('hr')); return; } const b = document.createElement('button'); b.textContent = it.label; b.onclick = async () => { m.remove(); try { await it.run(); } catch (e) { toast('Fehler: ' + (e && e.message || e)); } }; m.append(b); });
  document.body.append(m); const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 4 + 'px'; m.style.right = Math.max(6, innerWidth - r.right) + 'px';
  setTimeout(() => document.addEventListener('click', function f(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', f); } }), 0);
}
async function doExport(ex) {
  status('Export …'); const r = await ex.run(convert, safeName(node.title)); status(dirty ? 'Ungespeichert …' : 'Gespeichert', dirty ? '' : 'ok'); if (r && r.blob) download(r.blob, r.name);
}
async function doImport() {
  const acc = ed.imports && ed.imports.accept; if (!acc) return toast('Für diesen Typ gibt es keinen Import.');
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = acc; inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; if (f.size > 20 * 1024 * 1024) return toast('Datei ist zu groß (max. 20 MB).');
    try { status('Import …'); const r = await ed.imports.run(f, convert); const c = await post('/api/office/create', { roomId: node.roomId, kind: node.kind, title: r.title, data: r.data }); status('Gespeichert', 'ok'); if (c.error) return toast(c.error); say('created', { newId: c.node.id }); await flush(true); location.href = '/office/editor.html?id=' + c.node.id; }
    catch (e) { status('Import fehlgeschlagen', 'bad'); toast('Import fehlgeschlagen: ' + (e && e.message || e)); }
  }; inp.click();
}
async function showVersions() {
  const r = await api('/api/office/versions/' + id); const list = r.versions || [];
  const m = modal('Verlauf', list.length ? '<p class="mut">Frühere Stände. Beim Zurücksetzen wird der aktuelle Stand vorher gesichert.</p>' + list.map(v => `<div class="item2"><span>Version ${v.rev} · ${new Date(v.at).toLocaleString('de-DE')}</span><button data-r="${v.rev}">Zurücksetzen</button></div>`).join('') : '<p>Noch keine früheren Versionen (werden beim Bearbeiten automatisch angelegt).</p>');
  m.body.querySelectorAll('button[data-r]').forEach(b => b.onclick = async () => { if (!confirm('Auf Version ' + b.dataset.r + ' zurücksetzen?')) return; await flush(true); const x = await post('/api/office/restore-version', { id, rev: +b.dataset.r }); if (x.error) return toast(x.error); location.reload(); });
}
async function showLinks() {
  const r = await api('/api/office/links/' + id); const sec = (t, a) => a.length ? `<h4>${t}</h4>${a.join('')}` : '';
  const lk = (n, kind) => `<button class="item" data-open="${esc(n)}">${esc(kind)}</button>`;
  const html = sec('Verweist auf', (r.out || []).map(l => l.to.startsWith('office:') ? lk(l.to.slice(7, 43), l.title) : `<div class="item2"><span>${l.kind === 'board' ? ocIco('board', 16) + ' Board' : l.kind === 'calendar' ? ocIco('calendar', 16) + ' Kalender' : l.kind === 'note' ? ocIco('note', 16) + ' Notizen' : esc(l.kind)}</span></div>`))
    + sec('Wird verwendet in', (r.in || []).map(l => l.from.startsWith('office:') ? lk(l.from.slice(7, 43), l.title + ' (' + l.kind + ')') : ''))
    + sec('Im Chat erwähnt', (r.messages || []).map(x => `<div class="item2"><span>${ocIco('chat', 16)} ${esc(x.by)} · ${new Date(x.at).toLocaleString('de-DE')} ${esc(x.text)}</span></div>`))
    + sec('Board-Karten aus dieser Tabelle', (r.cards || []).map(x => `<div class="item2"><span>${ocIco('board', 16)} ${esc(x.text)} <small>${esc(x.col)}</small></span></div>`))
    + sec('Kalender-Termine aus dieser Tabelle', (r.events || []).map(x => `<div class="item2"><span>${ocIco('calendar', 16)} ${esc(x.title)} <small>${new Date(x.at).toLocaleString('de-DE')}</small></span></div>`));
  const m = modal('Verknüpfungen', html || '<p>Noch keine Verknüpfungen. Teile die Datei im Chat, verweise mit [[office:…]] oder übertrage Tabellenzeilen ins Board/den Kalender.</p>');
  m.body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { location.href = '/office/editor.html?id=' + b.dataset.open; });
}
function buildBar() {
  $('#kind').innerHTML = KIND_ICON[node.kind]; const t = $('#title'); t.value = node.title; t.disabled = readOnly;
  t.onchange = async () => { const v = t.value.trim(); if (!v) { t.value = node.title; return; } const r = await post('/api/office/rename', { id, title: v }); if (r.error) { toast(r.error); t.value = node.title; return; } node.title = v; say('title', { title: v }); };
  $('#share').onclick = () => say('share', { title: node.title, kind: node.kind, roomId: node.roomId });
  $('#menu').onclick = e => {
    const items = [{ label: 'Im Chat teilen', run: () => say('share', { title: node.title, kind: node.kind, roomId: node.roomId }) }, { label: 'Verweis kopieren ([[office:…]])', run: async () => { const t = `[[office:${id}]]`; try { await navigator.clipboard.writeText(t); toast('Verweis kopiert: ' + t); } catch { prompt('Verweis kopieren:', t); } } }, { label: 'Verknüpfungen & Rückverweise …', run: showLinks }, { label: 'Verlauf / Versionen …', run: showVersions }];
    if (ed.actions && ed.actions.length) { items.push('-'); ed.actions.forEach(a => items.push(a)); }
    items.push('-'); (ed.exports || []).forEach(x => items.push({ label: 'Export: ' + x.label, run: () => doExport(x) }));
    if (ed.imports) items.push({ label: 'Import als neue Datei …', run: doImport });
    items.push('-', { label: 'Als Kopie speichern', run: async () => { const r = await post('/api/office/copy', { id, data: ed.getData() }); if (r.error) return toast(r.error); say('created', { newId: r.node.id }); toast('Kopie angelegt.'); } }, { label: 'In den Papierkorb', run: async () => { if (!confirm('In den Papierkorb verschieben?')) return; const r = await post('/api/office/delete', { id }); if (r.error) return toast(r.error); say('closed'); } });
    menu(e.currentTarget, items);
  };
}
function loadCss(href) { return new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = res; document.head.append(l); }); }

(async () => {
  if (!id) { $('#stage').innerHTML = '<p class="msg">Keine Datei gewählt.</p>'; return; }
  const d = await api('/api/office/doc/' + encodeURIComponent(id));
  if (d.status !== 200) { $('#stage').innerHTML = `<p class="msg">${esc(d.error || 'Laden fehlgeschlagen.')}</p>`; say('error', { status: d.status }); return; }
  node = { id, kind: d.kind, title: d.title, roomId: d.roomId, trashed: d.trashed }; rev = remoteRev = d.rev; readOnly = !!d.readOnly; lastEditors = d.editors || [];
  $('#stage').innerHTML = '<p class="msg">Editor wird geladen …</p>';
  try {
    let mod;
    if (node.kind === 'slide') mod = await import('./slides.js');
    else if (node.kind === 'doc') { await loadCss('/office/doc.css'); mod = await import('./doc.js'); }
    else { await loadCss('/office/sheet.css'); mod = await import('./sheet.js'); }
    ed = await mod.mount({ container: $('#stage'), kind: node.kind, data: d.data, readOnly, onChange: markDirty, ctx });
  } catch (e) { console.error(e); $('#stage').innerHTML = `<p class="msg">Der Editor konnte nicht gestartet werden.<br><small>${esc(e && e.message || e)}</small></p>`; say('error', { message: String(e && e.message || e) }); return; }
  try { lastJson = JSON.stringify(ed.getData()); } catch {}
  buildBar(); banner(); status(readOnly ? 'Nur Lesen' : 'Gespeichert', readOnly ? '' : 'ok'); say('ready', { rev, readOnly, kind: node.kind });
  if (!readOnly) {
    setInterval(() => flush(), 15000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    addEventListener('pagehide', () => { if (dirty && navigator.sendBeacon) navigator.sendBeacon('/api/office/save', new Blob([JSON.stringify({ id, rev, data: ed.getData() })], { type: 'application/json' })); post('/api/office/presence', { id, open: false }); });
  }
  const beat = async () => { const r = await post('/api/office/presence', { id }); if (r.status === 200) { lastEditors = r.editors || []; remoteRev = r.rev; banner(); } };
  setInterval(beat, 20000); beat();
})();
