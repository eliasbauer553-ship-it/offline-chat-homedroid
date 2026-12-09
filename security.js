'use strict';
// Konto-Sicherheit (7.6): aktive Sitzungen anzeigen und beenden, Passwort selbst ändern.
const crypto = require('node:crypto');

module.exports = function createSecurity({ currentUser, getToken, sessions, saveSessions, getDb, hashPassword, saveDb, log }) {
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(obj)); };
  const sid = token => crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
  const tries = new Map(); // userId -> { n, t } : Schutz vor Raten des aktuellen Passworts

  function describe(ua) {
    ua = String(ua || '');
    const os = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unbekanntes Gerät';
    const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return os + ' · ' + br;
  }
  function body(req, limit = 4000) {
    return new Promise((resolve, reject) => {
      let n = 0; const parts = [];
      req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('zu groß')); req.destroy(); } else parts.push(c); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString() || '{}')); } catch (e) { reject(e); } });
      req.on('error', reject);
    });
  }
  function handle(req, res, url) {
    const p = url.pathname;
    if (p !== '/api/sessions' && p !== '/api/sessions/revoke' && p !== '/api/sessions/revoke-others' && p !== '/api/password') return false;
    const user = currentUser(req);
    if (!user) { json(res, 401, { error: 'Bitte anmelden.' }); return true; }
    const mine = getToken(req);
    (async () => {
      try {
        if (req.method === 'GET' && p === '/api/sessions') {
          const list = [];
          for (const [t, s] of sessions) if (s.userId === user.id && s.expires > Date.now())
            list.push({ id: sid(t), current: t === mine, device: describe(s.ua), ip: s.ip || '', created: s.created || null, seen: s.seen || s.created || null, expires: s.expires });
          list.sort((a, b) => (b.current - a.current) || ((b.seen || 0) - (a.seen || 0)));
          return json(res, 200, { sessions: list });
        }
        if (req.method !== 'POST') return json(res, 405, { error: 'Nicht erlaubt.' });
        const b = await body(req);
        if (p === '/api/sessions/revoke') {
          let hit = false;
          for (const [t, s] of [...sessions]) if (s.userId === user.id && sid(t) === String(b.id)) { sessions.delete(t); hit = true; }
          saveSessions(); if (hit) log('Sitzung beendet', user);
          return json(res, hit ? 200 : 404, hit ? {} : { error: 'Sitzung nicht gefunden.' });
        }
        if (p === '/api/sessions/revoke-others') {
          let n = 0; for (const [t, s] of [...sessions]) if (s.userId === user.id && t !== mine) { sessions.delete(t); n++; }
          saveSessions(); if (n) log('Alle anderen Sitzungen beendet', user);
          return json(res, 200, { revoked: n });
        }
        if (p === '/api/password') {
          const r = tries.get(user.id) || { n: 0, t: Date.now() };
          if (Date.now() - r.t > 10 * 60000) { r.n = 0; r.t = Date.now(); }
          if (r.n >= 5) return json(res, 429, { error: 'Zu viele Versuche. Bitte in ein paar Minuten erneut versuchen.' });
          const cur = String(b.current || ''), next = String(b.next || '');
          const cand = crypto.scryptSync(cur, user.salt, 64), real = Buffer.from(user.passwordHash, 'hex');
          if (cand.length !== real.length || !crypto.timingSafeEqual(cand, real)) { r.n++; tries.set(user.id, r); return json(res, 403, { error: 'Das aktuelle Passwort stimmt nicht.' }); }
          if (next.length < 10 || next.length > 128) return json(res, 400, { error: 'Das neue Passwort braucht mindestens 10 Zeichen.' });
          if (next === cur) return json(res, 400, { error: 'Das neue Passwort muss sich vom alten unterscheiden.' });
          const h = hashPassword(next); user.salt = h.salt; user.passwordHash = h.hash;
          let n = 0; for (const [t, s] of [...sessions]) if (s.userId === user.id && t !== mine) { sessions.delete(t); n++; }
          saveSessions(); tries.delete(user.id); log('Passwort geändert', user); saveDb();
          return json(res, 200, { ok: true, loggedOut: n });
        }
      } catch (e) { json(res, 400, { error: 'Ungültige Anfrage.' }); }
    })();
    return true;
  }
  return { handle, describe };
};
