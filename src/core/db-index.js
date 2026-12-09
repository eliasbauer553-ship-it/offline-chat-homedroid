'use strict';
// In-Memory-Indizes über der JSON-Datenbank (Ersatz für SQL-Indizes).
// Ein Index gilt als gültig, solange Array-Referenz, Länge sowie erstes und letztes Element gleich sind.
// Alle bestehenden Schreibstellen ersetzen Arrays (filter) oder ändern ihre Länge (push/splice) – das erkennt die Prüfung.
// Wer ein Element in place austauscht (gleiche Länge), ruft invalidate(name) auf.
const { getColl } = require('./schema');

function createIndex(getDb, schema) {
  const COLL = schema.COLLECTIONS;
  const byId = new Map(), group = new Map();
  const sig = a => [a, a.length, a[0], a[a.length - 1]];
  const same = (s, a) => s && s[0] === a && s[1] === a.length && s[2] === a[0] && s[3] === a[a.length - 1];

  function idMap(name) {
    const arr = getColl(getDb(), name); if (!Array.isArray(arr)) return new Map();
    const c = byId.get(name);
    if (c && same(c.sig, arr)) return c.map;
    const pk = COLL[name].pk, map = new Map();
    for (const x of arr) if (x && x[pk] !== undefined) map.set(x[pk], x);
    byId.set(name, { sig: sig(arr), map });
    return map;
  }
  function get(name, id) { return idMap(name).get(id); }
  function by(name, field, value) {
    const arr = getColl(getDb(), name); if (!Array.isArray(arr)) return [];
    const key = name + '\u0000' + field, c = group.get(key);
    let g;
    if (c && same(c.sig, arr)) g = c.map;
    else { g = new Map(); for (const x of arr) { const k = x && x[field]; if (k === undefined) continue; (g.get(k) || g.set(k, []).get(k)).push(x); } group.set(key, { sig: sig(arr), map: g }); }
    return g.get(value) || [];
  }
  function invalidate(name) {
    if (!name) { byId.clear(); group.clear(); return; }
    byId.delete(name);
    for (const k of [...group.keys()]) if (k.startsWith(name + '\u0000')) group.delete(k);
  }
  return { get, by, invalidate };
}

// Prüft alle Verweise (Fremdschlüssel) und eindeutige Felder. Liefert eine Liste von Problemen.
function checkIntegrity(db, schema) {
  const issues = [], COLL = schema.COLLECTIONS, ids = {};
  const idsOf = n => ids[n] || (ids[n] = new Set((getColl(db, n) || []).map(x => x && x[COLL[n].pk])));
  for (const [name, def] of Object.entries(COLL)) {
    const arr = getColl(db, name); if (!Array.isArray(arr)) continue;
    const seen = new Set();
    for (const x of arr) {
      if (!x || x[def.pk] === undefined) { issues.push({ coll: name, kind: 'pk-missing', id: null }); continue; }
      if (seen.has(x[def.pk])) issues.push({ coll: name, kind: 'pk-duplicate', id: x[def.pk] }); seen.add(x[def.pk]);
      for (const fk of def.fks || []) {
        const v = x[fk.field];
        if (v === undefined || v === null || v === '') { if (!fk.nullable) issues.push({ coll: name, kind: 'fk-missing', id: x[def.pk], field: fk.field, ref: fk.ref }); continue; }
        if (fk.allow && fk.allow.includes(v)) continue;
        if (!idsOf(fk.ref).has(v)) issues.push({ coll: name, kind: fk.soft ? 'fk-orphan-soft' : 'fk-orphan', id: x[def.pk], field: fk.field, ref: fk.ref, value: v });
      }
    }
    for (const f of def.unique || []) {
      const s = new Set();
      for (const x of arr) { const v = x && String(x[f]).toLowerCase(); if (s.has(v)) issues.push({ coll: name, kind: 'unique-duplicate', field: f, value: v }); s.add(v); }
    }
  }
  // Mitglieder- und Rollenverweise innerhalb der Server
  for (const sv of db.servers || []) {
    const rids = new Set((sv.roles || []).map(r => r.id)), uids = idsOf('users');
    for (const [uid, m] of Object.entries(sv.members || {})) {
      if (!uids.has(uid)) issues.push({ coll: 'servers', kind: 'member-orphan', id: sv.id, value: uid });
      for (const rid of (m && m.roles) || []) if (!rids.has(rid)) issues.push({ coll: 'servers', kind: 'role-orphan', id: sv.id, value: rid, user: uid });
    }
  }
  return issues;
}
module.exports = { createIndex, checkIntegrity };
