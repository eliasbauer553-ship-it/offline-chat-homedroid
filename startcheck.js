'use strict';
// Startcheck (7.6): prüft vor dem Start, ob alles da ist, und erklärt Fehler verständlich.
// Statt „Server did not start“ erscheint unter der Server-Adresse eine Seite mit Ursache und Lösung.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const os = require('node:os');

function walkJs(dir, root, out) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (['node_modules', 'public', 'data', 'tests', 'docs', '.git', 'office-build'].includes(e.name)) continue; walkJs(p, root, out); }
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
function resolves(from, rel) {
  const base = path.resolve(path.dirname(from), rel);
  return [base, base + '.js', base + '.json', path.join(base, 'index.js')].some(f => { try { return fs.statSync(f).isFile(); } catch { return false; } });
}
function dataDir(root) {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  const c = [path.join(root, 'data'), path.join(process.env.HOME || os.homedir() || root, 'offline-chat-data'), path.join(os.tmpdir(), 'offline-chat-data')];
  for (const d of c) { try { fs.mkdirSync(d, { recursive: true }); const t = path.join(d, '.w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); return d; } catch {} }
  return c[0];
}
function checkPort(port) {
  return new Promise(resolve => {
    const s = net.createServer(); s.once('error', e => resolve(e.code === 'EADDRINUSE' ? 'busy' : 'ok')); s.once('listening', () => s.close(() => resolve('ok'))); s.listen(port, '0.0.0.0');
  });
}
async function run({ root, port, skipPort } = {}) {
  root = root || __dirname; const errors = [], warnings = [], info = {};
  const pkg = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return {}; } })();
  info.version = pkg.version || '?'; info.node = process.versions.node; info.root = root;
  // 1) Node-Version
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) errors.push({ code: 'node', title: 'Node.js ist zu alt', detail: 'Installiert ist Version ' + process.versions.node + ', gebraucht wird mindestens 18.', fix: 'Die Server-App auf dem Handy aktualisieren (Node-Version ≥ 18).' });
  // 2) Relative Verweise zwischen den Programmdateien (Anlass: „Cannot find module './src/core/event-bus'“)
  const files = walkJs(root, root, []), missing = new Map();
  for (const f of files) {
    let src = ''; try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    for (const m of src.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) if (!resolves(f, m[1])) {
      const want = path.relative(root, path.resolve(path.dirname(f), m[1])).replace(/\\/g, '/');
      if (!missing.has(want)) missing.set(want, new Set()); missing.get(want).add(path.relative(root, f).replace(/\\/g, '/'));
    }
  }
  for (const [want, by] of missing) errors.push({ code: 'missing-file', title: 'Programmdatei fehlt: ' + want, detail: 'Wird gebraucht von: ' + [...by].join(', ') + '.', fix: 'Die ZIP-Datei der Version vollständig neu entpacken (alle Ordner, auch src/) und den alten Programmordner ersetzen. Ordner data/ nicht löschen.' });
  // 3) Abhängigkeiten
  for (const dep of Object.keys(pkg.dependencies || { ws: 1, 'web-push': 1 })) {
    try { require.resolve(dep, { paths: [root] }); } catch { errors.push({ code: 'dependency', title: 'Baustein fehlt: ' + dep, detail: 'Der Ordner node_modules/' + dep + ' wurde nicht gefunden.', fix: 'Den Ordner node_modules aus der ZIP-Datei mit kopieren. Ohne Internet lassen sich Bausteine nicht nachladen.' }); }
  }
  if (!fs.existsSync(path.join(root, 'public', 'index.html'))) errors.push({ code: 'public', title: 'Oberfläche fehlt', detail: 'public/index.html wurde nicht gefunden.', fix: 'Den Ordner public/ aus der ZIP-Datei vollständig kopieren.' });
  // 4) Datenordner
  const data = dataDir(root); info.data = data;
  try { fs.mkdirSync(data, { recursive: true }); const t = path.join(data, '.w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); } catch (e) { errors.push({ code: 'data-write', title: 'Datenordner nicht beschreibbar', detail: data + ': ' + e.message, fix: 'Dem Server Schreibrechte für diesen Ordner geben oder Speicher freigeben.' }); }
  const db = path.join(data, 'database.json');
  try {
    const st = fs.statSync(db); info.dbBytes = st.size;
    if (st.size === 0) errors.push({ code: 'db-empty', title: 'Datenbank-Datei ist leer', detail: db, fix: 'Ein Backup einspielen (siehe unten). Den Server nicht mehrmals neu starten.' });
    else { const fd = fs.openSync(db, 'r'); const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, 0); const t = Buffer.alloc(64); const n = fs.readSync(fd, t, 0, 64, Math.max(0, st.size - 64)); fs.closeSync(fd); const last = t.slice(0, n).toString().trim().slice(-1); if (b.toString() !== '{' || last !== '}') errors.push({ code: 'db-corrupt', title: 'Datenbank-Datei wirkt beschädigt', detail: 'Anfang oder Ende der Datei sind nicht vollständig (Größe ' + Math.round(st.size / 1024) + ' KB).', fix: 'Ein Backup einspielen (siehe unten). Start wird gestoppt, damit nichts überschrieben wird.' }); }
  } catch {}
  // 5) Speicherplatz
  try {
    const sf = fs.statfsSync(data); const free = sf.bavail * sf.bsize; info.freeBytes = free;
    if (free < 20 * 1048576) errors.push({ code: 'disk', title: 'Fast kein Speicherplatz frei', detail: Math.round(free / 1048576) + ' MB frei.', fix: 'Speicher freigeben (alte Backups in data/backups löschen, Dateien entfernen).' });
    else if (free < 300 * 1048576) warnings.push({ code: 'disk', title: 'Wenig Speicherplatz', detail: Math.round(free / 1048576) + ' MB frei.', fix: 'Bald Speicher freigeben.' });
  } catch {}
  // 6) Uhrzeit
  if (Date.now() < Date.UTC(2024, 0, 1)) warnings.push({ code: 'clock', title: 'Die Uhr des Geräts geht falsch', detail: 'Datum: ' + new Date().toISOString().slice(0, 10), fix: 'Datum und Uhrzeit am Handy korrekt stellen, sonst melden sich Geräte ab und Zertifikate wirken ungültig.' });
  // 7) Port
  if (!skipPort && port && (await checkPort(port)) === 'busy') errors.push({ code: 'port', title: 'Port ' + port + ' ist schon belegt', detail: 'Ein anderes Programm oder ein zweiter Offline-Chat nutzt diesen Port.', fix: 'Den anderen Server beenden oder die Server-App neu starten. Danach erneut starten.' });
  // Backups für die Fehlerseite
  try { info.backups = fs.readdirSync(path.join(data, 'backups')).filter(f => f.endsWith('.tar.gz')).map(f => ({ name: f, at: fs.statSync(path.join(data, 'backups', f)).mtimeMs })).sort((a, b) => b.at - a.at).slice(0, 5); } catch { info.backups = []; }
  return { ok: !errors.length, errors, warnings, info };
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function renderPage(report, crash) {
  const i = report.info || {}, errs = report.errors.length ? report.errors : [];
  const items = errs.map(e => `<div class="e"><h3>${esc(e.title)}</h3><p>${esc(e.detail)}</p><p class="fix"><b>Lösung:</b> ${esc(e.fix)}</p></div>`).join('');
  const bk = (i.backups || []).length ? `<h2>Vorhandene Sicherungen</h2><ul>${i.backups.map(b => `<li>${esc(b.name)} <small>(${esc(new Date(b.at).toLocaleString('de-DE'))})</small></li>`).join('')}</ul><p>Eine Sicherung spielst du nach dem Neustart in den Einstellungen unter „Datensicherung“ ein, oder du entpackst sie im Ordner <code>data</code>. Bei „vor-update-…“ ist der Stand vor dem letzten Update gesichert.</p>` : '<h2>Sicherungen</h2><p>Keine automatischen Sicherungen gefunden.</p>';
  const crashBox = crash ? `<div class="e"><h3>Der Server ist beim Start abgestürzt</h3><p>${esc(String(crash && crash.message || crash))}</p><details><summary>Technische Einzelheiten</summary><pre>${esc(String(crash && crash.stack || crash))}</pre></details><p class="fix"><b>Lösung:</b> ZIP der Version vollständig neu entpacken (alle Ordner). Wenn es nach einem Update passiert: den alten Programmordner wieder starten, deine Daten im Ordner <code>data</code> bleiben unverändert.</p></div>` : '';
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline Chat startet nicht</title><style>body{font:16px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#1e1f22;color:#e3e5e8}main{max-width:720px;margin:0 auto;padding:28px 18px}h1{font-size:24px;margin:0 0 6px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.05em;color:#9aa0a8;margin:28px 0 8px}.e{background:#2b2d31;border-left:4px solid #f23f43;border-radius:8px;padding:6px 16px;margin:12px 0}.e h3{margin:10px 0 4px;font-size:17px}.fix{color:#b5e8c3}code,pre{background:#111;border-radius:6px;padding:2px 6px}pre{padding:10px;overflow:auto;font-size:12px}small,.m{color:#9aa0a8}button{font:inherit;padding:10px 16px;border-radius:8px;border:0;background:#5865f2;color:#fff}</style></head><body><main><h1>Offline Chat startet nicht</h1><p class="m">Version ${esc(i.version)} · Node ${esc(i.node)} · Datenordner ${esc(i.data || '?')}</p>${crashBox}${items || (crash ? '' : '<p>Kein bekanntes Problem gefunden.</p>')}${bk}<p><button onclick="location.reload()">Erneut prüfen</button></p><p class="m">Diese Seite zeigt der Notfall-Modus. Er ändert keine Daten.</p></main></body></html>`;
}
function startEmergency(report, port, crash) {
  const http = require('node:http');
  const page = renderPage(report, crash);
  const srv = http.createServer((req, res) => {
    if ((req.url || '').startsWith('/api/')) { res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: 'Server startet nicht – siehe Hauptseite.', emergency: true })); return; }
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page);
  });
  srv.on('error', e => console.error('Notfall-Modus konnte nicht starten:', e.message));
  srv.listen(Number(port), '0.0.0.0');
  return srv;
}
function printReport(report) {
  for (const e of report.errors) console.error('[Startcheck] FEHLER: ' + e.title + ' – ' + e.detail + ' → ' + e.fix);
  for (const w of report.warnings) console.warn('[Startcheck] Hinweis: ' + w.title + ' – ' + w.detail);
}
module.exports = { run, renderPage, startEmergency, printReport };
