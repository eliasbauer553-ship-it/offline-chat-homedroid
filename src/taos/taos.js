'use strict';
// taOS-Desktop im Offline Chat (Phase "Desktop als App").
//  - liefert die fertig gebaute taOS-Oberfläche unter /taos/ aus (Ordner taos/desktop, taos/static)
//  - meldet jede Person automatisch mit ihrer Chat-Sitzung an (kein zweites Login)
//  - ersetzt den Python-Server von taOS durch eine kleine Node-Schnittstelle (src/taos/api.js) mit lokaler Speicherung
//  - verlangt keine Internetverbindung: nichts wird nachgeladen, Funktionen mit Internetbedarf melden das ehrlich
const fs = require('node:fs');
const path = require('node:path');
const createApi = require('./api');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json'
};

// Pfade, die der Desktop absolut anspricht und die im Chat unter /taos/ liegen müssen.
const PREFIXES = ['/api/', '/auth/', '/ws/', '/static/', '/desktop/', '/setup/', '/shortcut/', '/chat-pwa/', '/health', '/sw.js'];

module.exports = function createTaos({ ROOT, DATA, currentUser, originOk, send, readJson, log = () => {} }) {
  const WEB = path.join(ROOT, 'taos');
  const api = createApi({ DATA: path.join(DATA, 'taos'), WEB, log });
  // Die Oberfläche vergleicht ihre eingebaute Version mit dem Server; stimmt beides nicht, erscheint die Meldung „Neue Version“.
  let BUILD = 'dev';
  try {
    const dir = path.join(WEB, 'desktop', 'assets'), counts = {};
    for (const f of fs.readdirSync(dir)) if (f.startsWith('main-') && f.endsWith('.js')) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\d+\.\d+\.\d+-beta\.\d+\+[0-9a-f]+\.[a-z0-9]+/g)) counts[m[0]] = (counts[m[0]] || 0) + 1;
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    BUILD = best ? best[0] : JSON.parse(fs.readFileSync(path.join(WEB, 'desktop', 'version.json'), 'utf8')).version || 'dev';
  } catch {}

  // Läuft vor jedem Skript der Seite: leitet alle absoluten taOS-Pfade nach /taos/ um und schaltet Dinge ab,
  // die im Chat nichts zu suchen haben (eigener Service Worker, Websockets zu einem fremden Server).
  const PRELUDE = `(function(){
var P=${JSON.stringify(PREFIXES)};
function rw(u){
  if(typeof u!=='string'||u.charAt(0)!=='/'||u.charAt(1)==='/'||u.indexOf('/taos/')===0)return u;
  for(var i=0;i<P.length;i++){var p=P[i];if(u===p.replace(/\\/$/,'')||u.indexOf(p)===0)return '/taos'+u;}
  return u;
}
function rwAbs(u){
  try{var x=new URL(u,location.href);if(x.origin===location.origin){var r=rw(x.pathname);if(r!==x.pathname)return r+x.search+x.hash;}}catch(e){}
  return u;
}
var of=window.fetch;
window.fetch=function(i,n){
  if(typeof i==='string')i=rwAbs(i);
  else if(i&&i.url&&typeof Request!=='undefined'&&i instanceof Request){var nu=rwAbs(i.url);if(nu!==i.url)i=new Request(nu,i);}
  else if(i instanceof URL)i=rwAbs(i.href);
  return of.call(this,i,n);
};
var xo=XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open=function(m,u){arguments[1]=typeof u==='string'?rwAbs(u):(u&&u.href?rwAbs(u.href):u);return xo.apply(this,arguments);};
var OWS=window.WebSocket;
function DeadWS(url){var s=this;s.url=String(url);s.readyState=3;s.CONNECTING=0;s.OPEN=1;s.CLOSING=2;s.CLOSED=3;s.bufferedAmount=0;s.protocol='';s.extensions='';s.binaryType='blob';
  var l={};s.addEventListener=function(t,f){(l[t]=l[t]||[]).push(f)};s.removeEventListener=function(t,f){l[t]=(l[t]||[]).filter(function(x){return x!==f})};s.dispatchEvent=function(){return true};
  s.send=function(){};s.close=function(){};
  setTimeout(function(){var ev={type:'error'};if(s.onerror)s.onerror(ev);(l.error||[]).forEach(function(f){f(ev)});var c={type:'close',code:1006,reason:'offline',wasClean:false};if(s.onclose)s.onclose(c);(l.close||[]).forEach(function(f){f(c)});},30);}
window.WebSocket=function(u,pr){
  try{var x=new URL(u,location.href);if(x.host===location.host||u.charAt(0)==='/'){return new DeadWS(u);}}catch(e){}
  return pr?new OWS(u,pr):new OWS(u);
};
window.WebSocket.CONNECTING=0;window.WebSocket.OPEN=1;window.WebSocket.CLOSING=2;window.WebSocket.CLOSED=3;
var OES=window.EventSource;
if(OES){window.EventSource=function(u,c){return new OES(typeof u==='string'?rwAbs(u):u,c)};window.EventSource.prototype=OES.prototype;}
// src/href-Attribute (img, video, audio, source, iframe, a, link)
var tags=['HTMLImageElement','HTMLVideoElement','HTMLAudioElement','HTMLSourceElement','HTMLIFrameElement','HTMLEmbedElement'];
tags.forEach(function(t){var pr=window[t]&&window[t].prototype,d=pr&&Object.getOwnPropertyDescriptor(pr,'src');if(d&&d.set)Object.defineProperty(pr,'src',{get:d.get,set:function(v){d.set.call(this,typeof v==='string'?rwAbs(v):v)},configurable:true,enumerable:d.enumerable});});
['HTMLAnchorElement','HTMLLinkElement'].forEach(function(t){var pr=window[t]&&window[t].prototype,d=pr&&Object.getOwnPropertyDescriptor(pr,'href');if(d&&d.set)Object.defineProperty(pr,'href',{get:d.get,set:function(v){d.set.call(this,typeof v==='string'?rwAbs(v):v)},configurable:true,enumerable:d.enumerable});});
var sa=Element.prototype.setAttribute;
Element.prototype.setAttribute=function(n,v){if((n==='src'||n==='href'||n==='poster')&&typeof v==='string'&&/^(IMG|VIDEO|AUDIO|SOURCE|IFRAME|A|LINK|EMBED)$/.test(this.tagName))v=rwAbs(v);return sa.call(this,n,v);};
// kein eigener Service Worker innerhalb des Chats
if(navigator.serviceWorker){
  try{
    navigator.serviceWorker.register=function(){return Promise.reject(new Error('Service Worker im Chat deaktiviert'))};
    navigator.serviceWorker.getRegistrations=function(){return Promise.resolve([])};
    navigator.serviceWorker.getRegistration=function(){return Promise.resolve(undefined)};
  }catch(e){}
}
// Startbildschirm „Launch taOS“ überspringen (im Chat gibt es keinen Vollbild-Start)
(function(){var done=false;function go(){if(done)return;var b=document.querySelector('button[aria-label="Launch taOS"]');if(b){done=true;b.click();}}
  new MutationObserver(go).observe(document.documentElement,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',go);})();
var st=document.createElement('style');st.textContent='button[aria-label="Return to fullscreen"],[aria-label="Open taOS agent"],[aria-label="taOS agent"],[aria-label="taOS assistant"],[aria-label="Stop agents"]{display:none!important}';(document.head||document.documentElement).appendChild(st);
try{localStorage.setItem('taos.welcome.shown','1');localStorage.setItem('taos-install-dismissed',String(Date.now()))}catch(e){}
window.__TAOS_IN_CHAT__=true;
})();`;

  // Apps, die ohne KI-Server, Internet oder Containerverwaltung nichts können, werden als „optional“ markiert und damit ausgeblendet
  // (Startübersicht, Suche). Übrig bleiben die Apps, die auf dem Chat-Server wirklich laufen.
  const HIDDEN = ['messages', 'mail', 'projects', 'agents', 'store', 'guides', 'models', 'providers', 'cluster', 'memory', 'mcp', 'taos-agent', 'channels', 'secrets', 'tasks', 'import', 'images',
    'coding-studio', 'design-studio', 'music-studio', 'app-studio', 'office-studio', 'web-studio', 'video-studio', 'assistant-studio', 'lora-studio', 'game-studio',
    'library', 'reddit', 'youtube-library', 'github-browser', 'x-monitor', 'agent-browsers', 'feedback', 'decisions', 'observatory', 'hub', 'weather', 'browser', 'terminal'];
  const hideRe = new RegExp('\\{id:`(' + HIDDEN.join('|') + ')`,', 'g');
  const rewriteCache = new Map(); let rewriteBytes = 0;
  function sendFile(req, res, file) {
    let st; try { st = fs.statSync(file); } catch { return false; }
    if (!st.isFile()) return false;
    const ext = path.extname(file).toLowerCase(), etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const hashed = /\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css|svg|woff2?|png|jpg|webp)$/.test(file);
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', ETag: etag, 'Cache-Control': hashed ? 'private, max-age=31536000, immutable' : 'private, no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); res.end(); return true; }
    if (ext === '.js' || ext === '.css') { // absolute Pfade (/static/…, /desktop/…) auf /taos/ umbiegen, Ergebnis wird gemerkt
      let t = rewriteCache.get(file);
      if (rewriteBytes > 24e6) { rewriteCache.clear(); rewriteBytes = 0; } // Speicher auf dem Handy schonen
      if (!t || t.etag !== etag) { t = { etag, buf: Buffer.from(fs.readFileSync(file, 'utf8').replace(/(url\(\s*['"]?|[`'"])\/(static|desktop)\//g, '$1/taos/$2/').replace(/launchpadOrder/.test(fs.readFileSync(file, 'utf8')) ? hideRe : /^$a/, '{id:`$1`,optional:!0,')
        // Startseite der mobilen Ansicht: nur Dinge, die offline etwas können
        .replace('[`messages`,`agents`,`files`,`store`]', '[`files`,`notes`,`todo`,`calendar`]').replace('{type:`widget`,widgetType:`weather`},', '').replace('{type:`widget`,widgetType:`agent-status`}', '{type:`widget`,widgetType:`quick-notes`}')) }; rewriteCache.set(file, t); rewriteBytes += t.buf.length; }
      h['Content-Length'] = t.buf.length; res.writeHead(200, h); if (req.method === 'HEAD') res.end(); else res.end(t.buf); return true;
    }
    h['Content-Length'] = st.size;
    res.writeHead(200, h);
    if (req.method === 'HEAD') { res.end(); return true; }
    fs.createReadStream(file).pipe(res);
    return true;
  }
  // Startseite: Pfade auf /taos/ umbiegen, Prelude zuerst laden.
  function indexHtml(res) {
    let html;
    try { html = fs.readFileSync(path.join(WEB, 'desktop', 'index.html'), 'utf8'); } catch { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('taOS-Dateien fehlen (Ordner taos/desktop).'); return; }
    html = html.replace(/(["'])\/(desktop|static)\//g, '$1/taos/$2/').replace('<head>', '<head>\n    <script src="/taos/_prelude.js"></script>').replace(/<link rel="manifest"[^>]*>/, '').replace(/<title>[^<]*<\/title>/, '<title>taOS Desktop</title>');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(html);
  }

  // true = behandelt
  function handle(req, res, url, user) {
    const p = url.pathname;
    if (p !== '/taos' && !p.startsWith('/taos/')) return false;
    if (p === '/taos') { res.writeHead(302, { Location: '/taos/' }); res.end(); return true; }
    // Dateien vorinstallierter Apps laufen in einer Box ohne Cookies und werden deshalb ohne Anmeldung ausgeliefert (nur Lesen, nur Programmdateien).
    { const mb = /^\/api\/userspace-apps\/([a-z0-9-]+)\/bundle\/(.*)$/.exec(p.slice('/taos'.length)); if (mb && (req.method === 'GET' || req.method === 'HEAD')) { api.bundle(req, res, mb[1], mb[2]); return true; } }
    if (!user) { send(res, 401, { error: 'Bitte im Chat anmelden.' }); return true; }
    const rest = p.slice('/taos'.length); // beginnt mit /
    if (rest === '/' || rest === '/desktop/' || rest === '/desktop/index.html') { indexHtml(res); return true; }
    if (rest === '/_prelude.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(PRELUDE); return true; }
    if (rest === '/desktop/version.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ version: BUILD })); return true; }
    if (rest.startsWith('/desktop/') || rest.startsWith('/static/')) {
      const rel = path.normalize(decodeURIComponent(rest)).replace(/^([/\\])+/, '');
      const file = path.join(WEB, rel);
      if (!file.startsWith(WEB + path.sep)) { send(res, 403, { error: 'Nicht erlaubt.' }); return true; }
      if (!sendFile(req, res, file)) send(res, 404, { error: 'Nicht gefunden.' });
      return true;
    }
    if (rest === '/sw.js') { res.writeHead(404); res.end(); return true; }
    // Alles andere ist die taOS-Schnittstelle (/taos/api/..., /taos/auth/...)
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !originOk(req)) { send(res, 403, { error: 'Ungültiger Origin.' }); return true; }
    res.setHeader('X-Taos-Version', BUILD);
    api.handle(req, res, url, rest, user, { send, readJson });
    return true;
  }
  return { handle };
};
