'use strict';
// Startcheck: erkennt fehlende Dateien und zeigt im Notfall-Modus eine verständliche Seite.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const sc = require('../startcheck.js');

function miniProject() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-'));
  for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.js') || f === 'package.json') fs.copyFileSync(path.join(ROOT, f), path.join(d, f));
  fs.cpSync(path.join(ROOT, 'src'), path.join(d, 'src'), { recursive: true });
  fs.mkdirSync(path.join(d, 'public', 'apps', 'komuboard'), { recursive: true }); fs.writeFileSync(path.join(d, 'public', 'index.html'), '<html></html>');
  fs.copyFileSync(path.join(ROOT, 'public', 'apps', 'komuboard', 'ops.js'), path.join(d, 'public', 'apps', 'komuboard', 'ops.js'));
  fs.copyFileSync(path.join(ROOT, 'public', 'taskboard-ops.js'), path.join(d, 'public', 'taskboard-ops.js'));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(d, 'node_modules'), 'dir');
  return d;
}
const get = (port, p) => new Promise((res, rej) => http.get({ port, path: p, host: '127.0.0.1' }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => res({ code: r.statusCode, body: b })); }).on('error', rej));

test('vollständiges Projekt besteht den Check', async () => {
  const r = await sc.run({ root: ROOT, skipPort: true });
  assert.deepEqual(r.errors.map(e => e.title), []);
});
test('fehlende Datei wird mit Ort und Verursacher gemeldet', async () => {
  const d = miniProject(); process.env.DATA_DIR = path.join(d, 'data');
  fs.rmSync(path.join(d, 'src', 'core', 'event-bus.js'));
  const r = await sc.run({ root: d, skipPort: true });
  const e = r.errors.find(x => x.code === 'missing-file' && /event-bus/.test(x.title));
  assert.ok(e, 'event-bus müsste gemeldet werden'); assert.match(e.detail, /server\.js|src\//); assert.match(e.fix, /neu entpacken/);
  const html = sc.renderPage(r); assert.match(html, /Programmdatei fehlt/); assert.match(html, /Lösung/);
  delete process.env.DATA_DIR; fs.rmSync(d, { recursive: true, force: true });
});
test('beschädigte Datenbank stoppt den Start', async () => {
  const d = miniProject(); const data = path.join(d, 'data'); fs.mkdirSync(data); process.env.DATA_DIR = data;
  fs.writeFileSync(path.join(data, 'database.json'), '{"users":[{"id":1');
  const r = await sc.run({ root: d, skipPort: true });
  assert.ok(r.errors.some(e => e.code === 'db-corrupt'));
  delete process.env.DATA_DIR; fs.rmSync(d, { recursive: true, force: true });
});
test('Notfall-Modus: index.js liefert Fehlerseite statt „Server did not start“', async () => {
  const d = miniProject(); fs.rmSync(path.join(d, 'src', 'core', 'event-bus.js'));
  const port = 39000 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ['index.js'], { cwd: d, env: { ...process.env, PORT: String(port), DATA_DIR: path.join(d, 'data'), NO_TLS: '1' }, stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 30; i++) { try { page = await get(port, '/'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
    assert.ok(page, 'Notfall-Seite erreichbar'); assert.equal(page.code, 503); assert.match(page.body, /Offline Chat startet nicht/); assert.match(page.body, /event-bus/);
    const api = await get(port, '/api/me'); assert.equal(api.code, 503); assert.ok(JSON.parse(api.body).emergency);
  } finally { child.kill(); fs.rmSync(d, { recursive: true, force: true }); }
});
test('Absturz beim Start (Laufzeitfehler) zeigt die Ursache', async () => {
  const d = miniProject(); const sp = path.join(d, 'server.js'); fs.writeFileSync(sp, "throw new Error('Testabsturz im Start');\n" + fs.readFileSync(sp, 'utf8'));
  const port = 39600 + Math.floor(Math.random() * 300);
  const child = spawn(process.execPath, ['index.js'], { cwd: d, env: { ...process.env, PORT: String(port), DATA_DIR: path.join(d, 'data'), NO_TLS: '1' }, stdio: 'ignore' });
  try {
    let page; for (let i = 0; i < 40; i++) { try { page = await get(port, '/'); if (page.code === 503) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
    assert.ok(page && /Testabsturz im Start/.test(page.body) && /abgestürzt/.test(page.body));
  } finally { child.kill(); fs.rmSync(d, { recursive: true, force: true }); }
});
