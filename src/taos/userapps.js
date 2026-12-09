'use strict';
// Vorinstallierte Offline-Apps („Nutzer-Apps“ des Desktops): Dateien liegen in taos/apps/<id>/, die Liste in taos/apps/apps.json.
// Die App läuft in einer abgesicherten Box (iframe sandbox="allow-scripts", ohne Cookies). Sie darf nur über die Vermittlungs-Schnittstelle
// (/broker) auf Speicher, Dateien und Benachrichtigungen zugreifen – immer nur auf Daten der angemeldeten Person.
const fs = require('node:fs');
const path = require('node:path');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const GATED = new Set(['app.net', 'app.agent', 'app.llm', 'app.memory']);

module.exports = function registerUserApps({ WEB, get, post, fail, kvGet, kvSet, col, saveCol, addNotif, wsRoot, within, rel, dirSize, QUOTA }) {
  const dir = path.join(WEB, 'apps');
  let list = [];
  try { list = JSON.parse(fs.readFileSync(path.join(dir, 'apps.json'), 'utf8')).filter(a => a && /^[a-z0-9-]+$/.test(a.id) && fs.existsSync(path.join(dir, a.id, 'index.html'))); } catch {}
  const byId = id => list.find(a => a.id === id);
  const row = a => ({ app_id: a.id, name: a.name, icon: 'layout-grid', app_type: 'web', version: a.version || '1.0.0', enabled: 1, permissions_requested: ['app.kv', 'app.notify', 'app.files'], permissions_granted: ['app.kv', 'app.notify', 'app.files'], trust: 'first-party', provenance: 'first-party', description: a.desc || '' });
  get('/api/userspace-apps', () => list.map(row));
  get('/api/userspace-apps/:id', ({ params }) => { const a = byId(params[0]); return a ? row(a) : fail(404, 'app not found'); });

  // Dateien der App (nur Lesen, ohne Anmeldung nötig: in der Box gibt es keine Cookies)
  function bundle(req, res, id, relPath) {
    const a = byId(id); const nf = () => { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nicht gefunden.'); };
    if (!a) return nf();
    const base = path.join(dir, a.id), f = path.resolve(base, decodeURIComponent(relPath || '') || 'index.html');
    if (!f.startsWith(base + path.sep)) return nf();
    let st; try { st = fs.statSync(f); } catch { return nf(); }
    const file = st.isDirectory() ? path.join(f, 'index.html') : f; if (!fs.existsSync(file)) return nf();
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-cache' });
    if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).pipe(res);
  }

  // Vermittler: genau die Fähigkeiten, die die Apps brauchen
  const kvKey = id => 'app:' + id;
  const tblKey = id => 'apptables:' + id;
  const safeRel = p => String(p || '').split('/').filter(x => x && x !== '.' && x !== '..').map(x => x.replace(/[\\:*?"<>|\x00-\x1f]/g, '_').slice(0, 80)).join('/');
  post('/api/userspace-apps/:id/broker', ({ user, params }, b) => {
    const a = byId(params[0]); if (!a) return fail(404, 'app not found');
    const cap = String(b.capability || ''), args = b.args && typeof b.args === 'object' ? b.args : {};
    const ns = cap.split('.').slice(0, 2).join('.');
    if (GATED.has(ns)) return { error: 'permission_denied', capability: cap };
    const need = { 'app.kv.get': ['key'], 'app.kv.set': ['key'], 'app.kv.delete': ['key'], 'app.table.insert': ['table'], 'app.table.query': ['table'], 'app.table.delete': ['table', 'id'] }[cap] || [];
    for (const k of need) if (!(k in args)) return { error: 'missing_arg', arg: k };
    const kv = () => kvGet(user, kvKey(a.id), {});
    if (cap === 'app.kv.get') return { result: kv()[String(args.key)] === undefined ? null : kv()[String(args.key)] };
    if (cap === 'app.kv.set') { const m = kv(); const v = args.value; if (JSON.stringify(v === undefined ? null : v).length > 2e6) return { error: 'too_large' }; if (Object.keys(m).length > 500 && !(String(args.key) in m)) return { error: 'too_many_keys' }; m[String(args.key)] = v === undefined ? null : v; kvSet(user, kvKey(a.id), m); return { result: true }; }
    if (cap === 'app.kv.delete') { const m = kv(); delete m[String(args.key)]; kvSet(user, kvKey(a.id), m); return { result: true }; }
    if (cap === 'app.kv.keys') return { result: Object.keys(kv()) };
    if (cap.startsWith('app.table.')) {
      const t = kvGet(user, tblKey(a.id), {}), name = String(args.table || '').slice(0, 60);
      if (cap === 'app.table.insert') { const rows = t[name] = t[name] || []; const r = { ...(args.row && typeof args.row === 'object' ? args.row : {}), id: (rows.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1) }; rows.push(r); kvSet(user, tblKey(a.id), t); return { result: r.id }; }
      if (cap === 'app.table.query') { const w = args.where && typeof args.where === 'object' ? args.where : null; return { result: (t[name] || []).filter(r => !w || Object.keys(w).every(k => r[k] === w[k])) }; }
      if (cap === 'app.table.delete') { t[name] = (t[name] || []).filter(r => r.id !== args.id); kvSet(user, tblKey(a.id), t); return { result: true }; }
    }
    if (cap === 'app.files.read' || cap === 'app.files.write') {
      const root = wsRoot(user), rp = safeRel(args.path); if (!rp) return { error: 'invalid_path' };
      const target = within(root, 'Apps/' + a.name + '/' + rp); if (!target) return { error: 'invalid_path' };
      if (cap === 'app.files.read') { try { return { result: fs.readFileSync(target, 'utf8') }; } catch { return { result: null }; } }
      const data = args.encoding === 'base64' ? Buffer.from(String(args.content || ''), 'base64') : Buffer.from(String(args.content == null ? '' : args.content), 'utf8');
      if (data.length > 20e6) return { error: 'too_large' };
      if (dirSize(root) + data.length > QUOTA) return { error: 'quota_exceeded' };
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data); return { result: { path: rel(root, target) } };
    }
    if (cap === 'app.notify') { addNotif(user, { source: a.id, title: args.title || a.name, message: args.body || '', level: 'info' }); return { result: true }; }
    if (cap === 'app.window') return { result: true };
    return { error: 'unknown_capability', capability: cap };
  });
  return { bundle, list: () => list };
};
