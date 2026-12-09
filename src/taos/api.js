'use strict';
// Lokale Ersatz-Schnittstelle für die taOS-Oberfläche (statt des Python-Servers). Alles liegt pro Person unter data/taos/.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.json': 'application/json' };
module.exports = function createApi({ DATA, WEB, log }) {
  fs.mkdirSync(DATA, { recursive: true });
  const routes = [];
  const add = (method, pattern, fn, opt = {}) => routes.push({ method, raw: !!opt.raw, re: new RegExp('^' + pattern.replace(/:[a-z_]+\*/gi, '(.+)').replace(/:[a-z_]+/gi, '([^/]+)') + '/?$'), fn });
  const get = (p, f, o) => add('GET', p, f, o), post = (p, f, o) => add('POST', p, f, o), put = (p, f, o) => add('PUT', p, f, o), del = (p, f, o) => add('DELETE', p, f, o), patch = (p, f, o) => add('PATCH', p, f, o);

  function handle(req, res, url, rest, user, { send, readJson }) {
    const m = req.method === 'HEAD' ? 'GET' : req.method;
    if (m === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    for (const r of routes) {
      if (r.method !== m) continue;
      const g = r.re.exec(rest); if (!g) continue;
      const ctx = { req, res, url, user, params: g.slice(1).map(decodeURIComponent), send, q: Object.fromEntries(url.searchParams) };
      if (m === 'GET') return run(r, ctx, {});
      if (r.raw) return rawBody(req, 40e6).then(buf => run(r, ctx, buf), () => send(res, 413, { error: 'Datei zu groß.' }));
      if (m === 'DELETE') return run(r, ctx, {});
      return readJson(req, res, b => run(r, ctx, b), 8e6);
    }
    log('unbekannt', m, rest);
    send(res, 404, { error: 'Diese Funktion gibt es in der Offline-Fassung nicht.', offline: true });
  }
  function rawBody(req, limit) {
    return new Promise((resolve, reject) => {
      const parts = []; let n = 0;
      req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('zu groß')); req.destroy(); } else parts.push(c); });
      req.on('end', () => resolve(Buffer.concat(parts)));
      req.on('error', reject);
    });
  }
  function run(r, ctx, body) {
    try { const out = r.fn(ctx, body); if (out !== undefined && !ctx.res.writableEnded) ctx.send(ctx.res, out && out.__status ? out.__status : 200, out && out.__status ? out.body : out); }
    catch (e) { console.error('taOS-API:', e); if (!ctx.res.writableEnded) ctx.send(ctx.res, 500, { error: 'Interner Fehler.' }); }
  }

  // ---- Boot / Anmeldung (die Chat-Sitzung gilt, es gibt kein zweites Login)
  const who = u => ({ id: u.id, username: u.username, display_name: u.displayName, name: u.displayName, role: u.role === 'admin' ? 'admin' : 'user', is_admin: u.role === 'admin' });
  get('/auth/status', ({ user }) => ({ configured: true, authenticated: true, needs_onboarding: false, multi_user: false, legacy: false, user: who(user) }));
  get('/auth/me', ({ user }) => who(user));
  get('/api/auth/me', ({ user }) => who(user));
  post('/auth/lock', () => ({ ok: true }));
  get('/api/health', () => ({ status: 'ok', ok: true, version: 'offline-chat' }));
  get('/health', () => ({ status: 'ok' }));

  const fail = (status, error) => ({ __status: status, body: { error } });
  const safeId = id => String(id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const userDir = u => { const d = path.join(DATA, 'users', safeId(u.id)); fs.mkdirSync(d, { recursive: true }); return d; };
  const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const writeJ = (f, o) => { const t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, f); };
  // Schlüssel-Wert-Speicher je Person (Einstellungen, Dock, Fenster, Widgets, Voreinstellungen, Apps)
  const kvFile = u => path.join(userDir(u), 'kv.json');
  const kvGet = (u, key, def) => { const v = readJ(kvFile(u), {})[key]; return v === undefined ? def : v; };
  const kvSet = (u, key, val) => { const o = readJ(kvFile(u), {}); o[key] = val; writeJ(kvFile(u), o); };
  // Sammlungen (Notizen, Aufgaben …): Liste von Objekten mit fortlaufender ID
  const colFile = (u, name) => path.join(userDir(u), safeId(name) + '.json');
  const col = (u, name) => readJ(colFile(u, name), []);
  const saveCol = (u, name, list) => writeJ(colFile(u, name), list);
  const sse = ({ req, res }, onOpen) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(': ok\n\n');
    const t = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
    const stop = () => clearInterval(t); req.on('close', stop); res.on('close', stop);
    if (onOpen) onOpen(stop);
  };
  
  // ---- Einstellungen des Desktops (gleiche Standardwerte wie im Original)
  const DEF_SETTINGS = { mode: 'dark', accentColor: '#667eea', wallpaper: 'graphite', dockMagnification: false, topBarOpacity: 0.95 };
  const DEF_DOCK = { pinned: ['files', 'notes', 'todo', 'calendar', 'calculator', 'settings'], iconSize: 'medium', position: 'bottom' };
  get('/api/desktop/settings', ({ user }) => ({ ...DEF_SETTINGS, ...kvGet(user, 'settings', {}), dock: { ...DEF_DOCK, ...kvGet(user, 'dock', {}) } }));
  put('/api/desktop/settings', ({ user }, b) => { kvSet(user, 'settings', { ...kvGet(user, 'settings', {}), ...(b && typeof b === 'object' ? b : {}) }); return { ok: true }; });
  get('/api/desktop/dock', ({ user }) => ({ ...DEF_DOCK, ...kvGet(user, 'dock', {}) }));
  put('/api/desktop/dock', ({ user }, b) => { kvSet(user, 'dock', { ...kvGet(user, 'dock', {}), ...(b && typeof b === 'object' ? b : {}) }); return { ok: true }; });
  get('/api/desktop/windows', ({ user }) => kvGet(user, 'windows', []));
  put('/api/desktop/windows', ({ user }, b) => { kvSet(user, 'windows', Array.isArray(b.positions) ? b.positions : []); return { ok: true }; });
  get('/api/desktop/widgets', ({ user }) => kvGet(user, 'widgets', []));
  put('/api/desktop/widgets', ({ user }, b) => { kvSet(user, 'widgets', Array.isArray(b.widgets) ? b.widgets : []); return { ok: true }; });
  get('/api/desktop/browser/windows', ({ user }) => kvGet(user, 'browser-windows', { windows: {} }));
  put('/api/desktop/browser/windows', ({ user }, b) => { kvSet(user, 'browser-windows', b); return { ok: true }; });
  get('/api/preferences/:ns', ({ user, params }) => kvGet(user, 'pref:' + params[0], {}));
  put('/api/preferences/:ns', ({ user, params }, b) => { if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(400, 'preference body must be a JSON object'); kvSet(user, 'pref:' + params[0], b); return { ok: true }; });
  get('/api/desktop/stream', ctx => sse(ctx));
  get('/api/events/stream', ctx => sse(ctx));
  get('/auth/lock-events', ctx => sse(ctx));

  // ---- Apps (nichts nachinstallierbar: keine Containerverwaltung, kein Internet)
  // Dinge, die nur mit Cloud-Konto, Agenten oder Containern etwas bedeuten: ehrlich leer
  for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) add(m, '/api/account/:p*', () => fail(401, 'Kein Cloud-Konto (Offline-Fassung).'));
  get('/api/agents', () => []);
  get('/api/jobs', () => []);
  get('/api/shared-folders', () => []);
  get('/api/apps/installed', () => []);
  get('/api/apps/optional/installed', () => ({ installed: [] }));
  get('/api/apps/optional/catalog', () => ({ apps: [], catalog: [] }));
  get('/api/taos-agent/config', () => ({ device_class: 'desktop', model: null, permitted_models: [], persona: '', configured: false }));

  // ---- System (echte Werte des Chat-Servers)
  let lastCpu = os.cpus().map(c => ({ ...c.times })), cpuPct = 0;
  setInterval(() => { const now = os.cpus().map(c => ({ ...c.times })); let idle = 0, tot = 0; now.forEach((c, i) => { const p = lastCpu[i] || c; for (const k of Object.keys(c)) { const d = c[k] - (p[k] || 0); tot += d; if (k === 'idle') idle += d; } }); cpuPct = tot ? Math.round((1 - idle / tot) * 1000) / 10 : 0; lastCpu = now; }, 5000).unref();
  get('/api/system', () => {
    const tm = os.totalmem(), fm = os.freemem(), cpus = os.cpus();
    return {
      hardware: { profile_id: 'offline-chat-host', cpu: { model: (cpus[0] || {}).model || 'CPU', cores: cpus.length, arch: os.arch() }, ram_mb: Math.round(tm / 1048576), gpu: { type: 'none', name: '', vram_mb: 0 }, npu: { type: 'none' }, disk: { total_gb: 0, free_gb: 0 }, os: { name: os.type(), release: os.release(), hostname: os.hostname() } },
      resources: { cpu_percent: cpuPct, ram_total_mb: Math.round(tm / 1048576), ram_used_mb: Math.round((tm - fm) / 1048576), ram_percent: Math.round((tm - fm) / tm * 1000) / 10, disk_total_gb: 0, disk_used_gb: 0, disk_percent: 0, vram_percent: 0, vram_used_mb: 0, vram_total_mb: 0, npu_percent: 0 },
      platform: { version: 'offline-chat', agents: 0, backends: 0, catalog_apps: 0, installed_apps: 0 },
      cluster: { workers: 0, online: 0, total_vram_mb: 0, total_ram_mb: 0, capabilities: [] }
    };
  });

  // ---- Benachrichtigungen
  const notifs = u => col(u, 'notifications');
  get('/api/notifications/archived', ({ user }) => notifs(user).filter(n => n.archived).sort((a, b) => b.timestamp - a.timestamp));
  get('/api/notifications/prefs', ({ user }) => { const m = kvGet(user, 'notif-prefs', {}); return ['agent_error', 'agent_message', 'task_done', 'system', 'download', 'update'].map(t => ({ event_type: t, muted: !!m[t] })); });
  put('/api/notifications/prefs/:t', ({ user, params }, b) => { const m = kvGet(user, 'notif-prefs', {}); m[params[0]] = !!(b && b.muted); kvSet(user, 'notif-prefs', m); return { ok: true }; });
  get('/api/notifications/count', ({ user }) => notifs(user).filter(n => !n.read && !n.archived).length);
  get('/api/notifications', ({ user, q }) => notifs(user).filter(n => !n.archived && (q.unread_only !== 'true' || !n.read)).sort((a, b) => b.timestamp - a.timestamp).slice(0, 100));
  const addNotif = (user, b) => {
    const l = notifs(user), id = l.reduce((m, n) => Math.max(m, n.id), 0) + 1;
    const n = { id, timestamp: Date.now() / 1000, level: ['info', 'warning', 'error'].includes(b.level) ? b.level : 'info', title: String(b.title || '').slice(0, 200), message: String(b.message || '').slice(0, 2000), read: false, archived: false, source: String(b.source || 'system').slice(0, 40), data: b.data || null };
    l.push(n); saveCol(user, 'notifications', l.slice(-300)); return id;
  };
  post('/api/notifications', ({ user }, b) => ({ id: addNotif(user, b), ok: true }));
  const markN = (user, fn) => { const l = notifs(user); let c = 0; l.forEach(n => { if (fn(n)) c++; }); saveCol(user, 'notifications', l); return c; };
  post('/api/notifications/read-all', ({ user }) => ({ ok: true, marked: markN(user, n => !n.read && (n.read = true)) }));
  post('/api/notifications/mark-all-read', ({ user }) => ({ marked: markN(user, n => !n.read && (n.read = true)) }));
  post('/api/notifications/:id/read', ({ user, params }) => markN(user, n => n.id === +params[0] && (n.read = true)) ? { ok: true } : fail(404, 'notification not found'));
  post('/api/notifications/:id/archive', ({ user, params }) => markN(user, n => n.id === +params[0] && (n.archived = true)) ? { ok: true } : fail(404, 'notification not found'));
  get('/api/notifications/push/vapid-public-key', () => fail(503, 'Push ist im Chat-Desktop nicht verfügbar.'));

  // ---- Dateien (Arbeitsbereich je Person, mit Papierkorb)
  const wsRoot = u => { const d = path.join(userDir(u), 'workspace'); fs.mkdirSync(d, { recursive: true }); return d; };
  const trashRoot = u => { const d = path.join(userDir(u), 'trash'); fs.mkdirSync(d, { recursive: true }); return d; };
  const within = (root, sub) => { const t = path.resolve(root, String(sub || '')); return t === root || t.startsWith(root + path.sep) ? t : null; };
  const isIn = (dst, src) => dst === src || dst.startsWith(src + path.sep);
  const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');
  const listDir = (root, sub) => {
    const t = sub ? within(root, sub) : root;
    if (!t) return fail(400, 'Invalid path');
    let st; try { st = fs.statSync(t); } catch { return fail(404, 'Directory not found'); }
    if (!st.isDirectory()) return fail(404, 'Directory not found');
    return fs.readdirSync(t).map(n => { try { const s = fs.statSync(path.join(t, n)); return { name: n, path: rel(root, path.join(t, n)), is_dir: s.isDirectory(), size: s.isFile() ? s.size : 0, modified: s.mtimeMs / 1000 }; } catch { return null; } })
      .filter(Boolean).sort((a, b) => (b.is_dir - a.is_dir) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  };
  const QUOTA = 300 * 1048576; // Platz pro Konto im Arbeitsbereich (schont den Handyspeicher)
  const dirSize = f => { let n = 0; try { const s = fs.statSync(f); if (s.isFile()) return s.size; for (const c of fs.readdirSync(f)) n += dirSize(path.join(f, c)); } catch {} return n; };
  get('/api/workspace/files/watch', ctx => {
    const root = wsRoot(ctx.user), sub = ctx.q.path || '', iv = Math.max(0.5, Math.min(+ctx.q.interval || 1, 10)) * 1000; let last = null;
    sse(ctx, stop => {
      const tick = () => { const r = listDir(root, sub); if (r.__status) { ctx.res.write('event: error\ndata: ' + JSON.stringify(r.body) + '\n\n'); stop(); clearInterval(t); return; } const sig = r.map(e => `${e.name}:${Math.floor(e.modified)}:${e.size}`).join('|'); if (sig !== last) { last = sig; ctx.res.write('data: ' + JSON.stringify(r) + '\n\n'); } };
      const t = setInterval(tick, iv); ctx.req.on('close', () => clearInterval(t)); tick();
    });
  });
  get('/api/workspace/files', ({ user, q }) => listDir(wsRoot(user), q.path || ''));
  post('/api/workspace/files/upload', ({ user, req, q }, buf) => {
    const root = wsRoot(user), dir = q.path ? within(root, q.path) : root; if (!dir) return fail(400, 'Invalid path');
    const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(req.headers['content-type'] || ''); if (!m) return fail(400, 'multipart erwartet');
    const bnd = Buffer.from('--' + (m[1] || m[2])), start = buf.indexOf(bnd); if (start < 0) return fail(400, 'Ungültiger Upload');
    const hdrEnd = buf.indexOf('\r\n\r\n', start); if (hdrEnd < 0) return fail(400, 'Ungültiger Upload');
    const head = buf.slice(start, hdrEnd).toString('utf8'), fn = /filename="([^"]*)"/.exec(head);
    const end = buf.indexOf(Buffer.from('\r\n' + bnd.toString()), hdrEnd + 4); const data = buf.slice(hdrEnd + 4, end < 0 ? buf.length : end);
    const name = path.basename((fn && fn[1]) || 'Datei').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') || 'Datei';
    if (dirSize(root) + data.length > QUOTA) return fail(507, 'Speicherplatz voll (300 MB pro Konto). Lösche zuerst etwas.');
    fs.mkdirSync(dir, { recursive: true }); const dest = path.join(dir, name); fs.writeFileSync(dest, data);
    return { name, path: rel(root, dest), size: data.length, status: 'uploaded' };
  }, { raw: true });
  const needPath = (b, ...k) => k.every(x => typeof b[x] === 'string' && b[x].trim());
  post('/api/workspace/mkdir', ({ user }, b) => { if (!needPath(b, 'path')) return fail(400, 'path is required'); const root = wsRoot(user), t = within(root, b.path.trim()); if (!t) return fail(400, 'Invalid path'); fs.mkdirSync(t, { recursive: true }); return { path: rel(root, t), status: 'created' }; });
  const moveCopy = (copy) => ({ user }, b) => {
    if (!needPath(b, 'src', 'dst')) return fail(400, 'src and dst are required');
    const root = wsRoot(user), s = within(root, b.src.trim()), d = within(root, b.dst.trim());
    if (!s || !d) return fail(400, 'Invalid path'); if (!fs.existsSync(s)) return fail(404, 'Source not found'); if (fs.existsSync(d)) return fail(409, 'Target already exists');
    if (isIn(d, s)) return fail(400, copy ? 'Cannot copy a directory into itself' : 'Cannot move a directory into itself');
    fs.mkdirSync(path.dirname(d), { recursive: true });
    if (copy) fs.cpSync(s, d, { recursive: true }); else fs.renameSync(s, d);
    return { path: rel(root, d), status: copy ? 'copied' : 'renamed' };
  };
  post('/api/workspace/rename', moveCopy(false));
  post('/api/workspace/copy', moveCopy(true));
  get('/api/workspace/files/:p*', ({ user, params, res, req }) => {
    const root = wsRoot(user), t = within(root, params[0]); if (!t) return fail(400, 'Invalid path');
    let st; try { st = fs.statSync(t); } catch { return fail(404, `'${params[0]}' not found`); } if (!st.isFile()) return fail(404, `'${params[0]}' not found`);
    const ext = path.extname(t).toLowerCase(), safeInline = /^\.(png|jpe?g|gif|webp|svg|mp3|ogg|wav|mp4|webm|pdf|txt|json|md)$/.test(ext);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': st.size, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': (safeInline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(path.basename(t)), 'Content-Security-Policy': "sandbox; default-src 'none'; img-src data:; media-src 'self'; style-src 'unsafe-inline'", 'Cache-Control': 'private, no-cache' });
    if (req.method === 'HEAD') return res.end(); fs.createReadStream(t).pipe(res);
  });
  del('/api/workspace/files/:p*', ({ user, params }) => {
    const root = wsRoot(user), t = within(root, params[0]); if (!t || t === root) return fail(400, 'Invalid path'); if (!fs.existsSync(t)) return fail(404, `'${params[0]}' not found`);
    const id = crypto.randomUUID(), holder = path.join(trashRoot(user), id); fs.mkdirSync(holder, { recursive: true });
    const isDir = fs.statSync(t).isDirectory(), size = dirSize(t);
    fs.cpSync(t, path.join(holder, path.basename(t)), { recursive: true }); fs.rmSync(t, { recursive: true, force: true });
    writeJ(path.join(trashRoot(user), id + '.json'), { id, name: path.basename(t), original_path: params[0], is_dir: isDir, size_bytes: size, deleted_at: new Date().toISOString() });
    return { path: params[0], status: 'deleted' };
  });
  const trashItems = u => fs.readdirSync(trashRoot(u)).filter(f => f.endsWith('.json')).map(f => readJ(path.join(trashRoot(u), f), null)).filter(Boolean).sort((a, b) => String(b.deleted_at).localeCompare(String(a.deleted_at)));
  const okId = id => /^[a-f0-9-]{36}$/.test(id);
  get('/api/workspace/trash', ({ user }) => ({ items: trashItems(user) }));
  post('/api/workspace/trash/:id/restore', ({ user, params }) => {
    if (!okId(params[0])) return fail(404, 'item not found'); const tr = trashRoot(user), meta = readJ(path.join(tr, params[0] + '.json'), null); if (!meta) return fail(404, 'item not found');
    const root = wsRoot(user), dest = within(root, meta.original_path); if (!dest) return fail(400, 'Invalid path'); if (fs.existsSync(dest)) return fail(409, 'a file already exists at the original path');
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.cpSync(path.join(tr, params[0], meta.name), dest, { recursive: true });
    fs.rmSync(path.join(tr, params[0]), { recursive: true, force: true }); fs.rmSync(path.join(tr, params[0] + '.json'), { force: true }); return { status: 'restored', path: meta.original_path };
  });
  del('/api/workspace/trash/:id', ({ user, params }) => { if (!okId(params[0])) return fail(404, 'item not found'); const tr = trashRoot(user); if (!fs.existsSync(path.join(tr, params[0] + '.json'))) return fail(404, 'item not found'); fs.rmSync(path.join(tr, params[0]), { recursive: true, force: true }); fs.rmSync(path.join(tr, params[0] + '.json'), { force: true }); return { status: 'purged', id: params[0] }; });
  del('/api/workspace/trash', ({ user }) => { const items = trashItems(user), tr = trashRoot(user); items.forEach(i => { fs.rmSync(path.join(tr, i.id), { recursive: true, force: true }); fs.rmSync(path.join(tr, i.id + '.json'), { force: true }); }); return { status: 'emptied', count: items.length }; });
  get('/api/workspace/stats', ({ user }) => { let files = 0, size = 0; const walk = d => { for (const n of fs.readdirSync(d)) { const f = path.join(d, n), s = fs.statSync(f); if (s.isDirectory()) walk(f); else { files++; size += s.size; } } }; walk(wsRoot(user)); return { total_files: files, total_size: size }; });

  require('./notes')({ get, post, put, patch, del, fail, col, saveCol });
  const userApps = require('./userapps')({ WEB, get, post, fail, kvGet, kvSet, col, saveCol, addNotif, wsRoot, within, rel, dirSize, QUOTA });

  return { handle, add, get, post, put, del, patch, bundle: userApps.bundle };
};
