'use strict';
// Manipulationsgeschütztes Audit-Log (Plan 13). Jeder Eintrag enthält einen HMAC über den vorherigen Hash
// und den eigenen Inhalt (Hash-Kette). Wer einen Eintrag ändert, löscht oder einfügt, bricht die Kette;
// verify() findet die Stelle. Der Schlüssel liegt in data/audit.key (nicht in der Datenbank).
// Grenze: Wer Datenbank UND Schlüsseldatei besitzt, kann die Kette neu berechnen. Das Log ist manipulationserkennend, nicht -verhindernd.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GENESIS = '0'.repeat(64);

function createAudit({ getDb, dataDir, bus, save, max = 5000 }) {
  const keyFile = path.join(dataDir, 'audit.key');
  let key;
  try { key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex'); } catch {}
  if (!key || key.length < 32) {
    key = crypto.randomBytes(32);
    try { fs.writeFileSync(keyFile, key.toString('hex'), { mode: 0o600 }); } catch (e) { console.error('audit.key konnte nicht gespeichert werden:', e.message); }
  }
  const fingerprint = crypto.createHash('sha256').update(key).digest('hex').slice(0, 12);

  const log = () => { const db = getDb(); return db.auditLog || (db.auditLog = []); };
  const canon = e => JSON.stringify([e.seq, e.at, e.serverId || null, e.actorId || null, e.actorName || '', e.action || '', e.targetType || '', e.targetId || '', e.text || '', e.meta || null]);
  const mac = (prev, e) => crypto.createHmac('sha256', key).update(prev + '|' + canon(e)).digest('hex');

  function tail() {
    const db = getDb(), l = log();
    if (l.length) return { seq: l[l.length - 1].seq, hash: l[l.length - 1].hash };
    return db.auditBase ? { seq: db.auditBase.seq, hash: db.auditBase.hash } : { seq: 0, hash: GENESIS };
  }

  function append({ at, serverId, actorId, actorName, action, targetType, targetId, text, meta }) {
    const db = getDb(), l = log(), t = tail();
    const e = {
      seq: t.seq + 1, at: at || Date.now(), serverId: serverId || null, actorId: actorId || null,
      actorName: String(actorName || '').slice(0, 64), action: String(action || 'misc').slice(0, 64),
      targetType: targetType ? String(targetType).slice(0, 32) : '', targetId: targetId ? String(targetId).slice(0, 64) : '',
      text: String(text || '').slice(0, 300), meta: meta && typeof meta === 'object' ? meta : null
    };
    e.prev = t.hash; e.hash = mac(t.hash, e);
    l.push(e);
    if (l.length > max) { // älteste Einträge auslagern; die Kette beginnt dann bei auditBase
      const cut = l.splice(0, l.length - max), last = cut[cut.length - 1];
      db.auditBase = { seq: last.seq, hash: last.hash };
    }
    db.auditMeta = { keyFp: fingerprint };
    if (bus) bus.emit('audit.appended', { seq: e.seq, action: e.action, serverId: e.serverId });
    if (save) save();
    return e;
  }

  function verify() {
    const db = getDb(), l = log();
    if (db.auditMeta && db.auditMeta.keyFp && db.auditMeta.keyFp !== fingerprint) return { ok: false, count: l.length, reason: 'key-mismatch' };
    let prev = db.auditBase ? db.auditBase.hash : GENESIS, seq = db.auditBase ? db.auditBase.seq : 0;
    for (const e of l) {
      if (e.seq !== seq + 1) return { ok: false, count: l.length, brokenAt: e.seq, reason: 'seq-gap' };
      if (e.prev !== prev) return { ok: false, count: l.length, brokenAt: e.seq, reason: 'prev-mismatch' };
      if (mac(prev, e) !== e.hash) return { ok: false, count: l.length, brokenAt: e.seq, reason: 'hash-mismatch' };
      prev = e.hash; seq = e.seq;
    }
    return { ok: true, count: l.length, head: prev.slice(0, 16) };
  }

  // Ansicht für die Oberfläche: neueste zuerst, im alten Format { at, by, text } plus Zusatzfelder.
  function list({ serverId, limit = 100 } = {}) {
    const out = [];
    const l = log();
    for (let i = l.length - 1; i >= 0 && out.length < limit; i--) {
      const e = l[i];
      if (serverId !== undefined && e.serverId !== serverId) continue;
      out.push({ seq: e.seq, at: e.at, by: e.actorName, text: e.text, action: e.action, serverId: e.serverId });
    }
    return out;
  }
  return { append, verify, list, fingerprint, GENESIS };
}
module.exports = { createAudit, GENESIS };
