'use strict';
// Konto-Sicherheit: Sitzungsliste, Beenden, Passwort ändern (mit Ratenbremse).
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const hashPassword = pw => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') }; };
const h = hashPassword('altespasswort1');
const user = { id: 'u1', username: 'anna', displayName: 'Anna', salt: h.salt, passwordHash: h.hash };
const other = { id: 'u2', username: 'ben', displayName: 'Ben', salt: 'x', passwordHash: 'y' };
const sessions = new Map(), audit = [];
const add = (token, u, ua) => sessions.set(token, { userId: u.id, expires: Date.now() + 1e6, created: Date.now(), seen: Date.now(), ua, ip: '192.168.0.5' });
add('tok-ipad', user, 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1');
add('tok-android', user, 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36');
add('tok-ben', other, 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Edg/120');
let saved = 0, dbSaved = 0;
const sec = require('../security')({
  currentUser: req => { const t = req.headers['x-token']; const s = sessions.get(t); return s ? [user, other].find(u => u.id === s.userId) : null; },
  getToken: req => req.headers['x-token'], sessions, saveSessions: () => saved++, getDb: () => ({}), hashPassword, saveDb: () => dbSaved++, log: (t, u) => audit.push([t, u.id]),
});
let server, port;
test.before(async () => { server = http.createServer((req, res) => { if (!sec.handle(req, res, new URL(req.url, 'http://x'))) { res.writeHead(404); res.end(); } }); await new Promise(r => server.listen(0, '127.0.0.1', r)); port = server.address().port; });
test.after(() => server.close());
const call = (token, method, path, body) => new Promise((res, rej) => { const r = http.request({ port, path, method, headers: { 'x-token': token, 'content-type': 'application/json' } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ code: x.statusCode, j: b ? JSON.parse(b) : {} })); }); r.on('error', rej); r.end(body ? JSON.stringify(body) : undefined); });

test('Sitzungsliste: nur eigene, mit Gerätenamen, aktuelle zuerst', async () => {
  const r = await call('tok-ipad', 'GET', '/api/sessions'); assert.equal(r.code, 200);
  assert.deepEqual(r.j.sessions.map(s => s.device).sort(), ['Android · Chrome', 'iPad · Safari']); assert.ok(r.j.sessions[0].current); assert.ok(!JSON.stringify(r.j).includes('tok-'));
  assert.equal((await call('', 'GET', '/api/sessions')).code, 401);
});
test('Sitzung beenden: nur eigene', async () => {
  const list = (await call('tok-ipad', 'GET', '/api/sessions')).j.sessions, droid = list.find(s => /Android/.test(s.device));
  const ben = (await call('tok-ben', 'GET', '/api/sessions')).j.sessions[0];
  assert.equal((await call('tok-ipad', 'POST', '/api/sessions/revoke', { id: ben.id })).code, 404);
  assert.ok(sessions.has('tok-ben'));
  assert.equal((await call('tok-ipad', 'POST', '/api/sessions/revoke', { id: droid.id })).code, 200);
  assert.ok(!sessions.has('tok-android')); add('tok-android', user, 'Mozilla/5.0 (Linux; Android 14) Chrome/120');
  const r = await call('tok-ipad', 'POST', '/api/sessions/revoke-others', {}); assert.equal(r.j.revoked, 1); assert.ok(sessions.has('tok-ipad') && sessions.has('tok-ben'));
});
test('Passwort ändern: Regeln, andere Geräte abmelden, Protokoll', async () => {
  add('tok-zweit', user, 'Mozilla/5.0 (Windows NT 10.0) Firefox/121.0');
  assert.equal((await call('tok-ipad', 'POST', '/api/password', { current: 'falsch', next: 'neuespasswort22' })).code, 403);
  assert.equal((await call('tok-ipad', 'POST', '/api/password', { current: 'altespasswort1', next: 'kurz' })).code, 400);
  assert.equal((await call('tok-ipad', 'POST', '/api/password', { current: 'altespasswort1', next: 'altespasswort1' })).code, 400);
  const r = await call('tok-ipad', 'POST', '/api/password', { current: 'altespasswort1', next: 'neuespasswort22' }); assert.equal(r.code, 200); assert.equal(r.j.loggedOut, 1);
  assert.ok(sessions.has('tok-ipad') && !sessions.has('tok-zweit')); assert.ok(dbSaved >= 1);
  assert.ok(crypto.scryptSync('neuespasswort22', user.salt, 64).toString('hex') === user.passwordHash, 'neuer Hash gespeichert');
  assert.deepEqual(audit.at(-1), ['Passwort geändert', 'u1']);
});
test('Ratenbremse nach 5 falschen Versuchen', async () => {
  let last; for (let i = 0; i < 6; i++) last = await call('tok-ben', 'POST', '/api/password', { current: 'x', next: 'yyyyyyyyyyyy' });
  assert.equal(last.code, 429);
});
