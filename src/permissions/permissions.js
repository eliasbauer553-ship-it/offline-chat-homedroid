'use strict';
// Zentrale Permission Engine (Plan 6.3). Die gesamte Rechteprüfung läuft ausschließlich im Backend.
// Es gibt genau eine Stelle, die Rechte berechnet: effective(). Alles andere (can, canSend, Rollenhierarchie …) baut darauf auf.

// Gruppen und Beschriftungen (deutsch) – dienen auch dem Frontend (GET /api/permissions/meta).
const PERMS = {
  ADMINISTRATOR:      { group: 'server',  label: 'Administrator', desc: 'Hat alle Rechte, umgeht Kanalregeln' },
  MANAGE_SERVER:      { group: 'server',  label: 'Server verwalten', desc: 'Name, Farbe, Sichtbarkeit ändern' },
  MANAGE_CHANNELS:    { group: 'server',  label: 'Kanäle verwalten', desc: 'Kanäle erstellen, ändern, löschen; private Kanäle sehen' },
  MANAGE_ROLES:       { group: 'server',  label: 'Rollen verwalten', desc: 'Rollen und Kanalrechte bearbeiten, Rollen vergeben (nur unterhalb der eigenen Rolle)' },
  MANAGE_EVENTS:      { group: 'server',  label: 'Events verwalten', desc: 'Events anderer bearbeiten und löschen' },
  MANAGE_WEBHOOKS:    { group: 'server',  label: 'Webhooks verwalten', desc: 'Webhooks anlegen (ab Phase 8)' },
  MANAGE_BOTS:        { group: 'server',  label: 'Bots verwalten', desc: 'Bots installieren und einstellen (ab Phase 8)' },
  VIEW_AUDIT_LOG:     { group: 'server',  label: 'Audit-Log einsehen', desc: 'Protokoll der Verwaltungsaktionen lesen' },
  CREATE_INVITE:      { group: 'server',  label: 'Einladen', desc: 'Einladungscodes erstellen, Nutzer hinzufügen' },
  MANAGE_MEMBERS:     { group: 'members', label: 'Mitglieder verwalten', desc: 'Mitglieder bearbeiten' },
  KICK_MEMBERS:       { group: 'members', label: 'Mitglieder entfernen', desc: 'Mitglieder vom Server werfen' },
  BAN_MEMBERS:        { group: 'members', label: 'Mitglieder sperren', desc: 'Sperren und Entsperren (ab Phase 6)' },
  MODERATE_MEMBERS:   { group: 'members', label: 'Mitglieder moderieren', desc: 'Timeouts und Verwarnungen (ab Phase 6)' },
  READ_MESSAGES:      { group: 'text',    label: 'Kanal sehen und lesen', desc: 'Kanal und Verlauf sehen', channel: true },
  SEND_MESSAGES:      { group: 'text',    label: 'Nachrichten senden', desc: 'In Kanälen schreiben', channel: true },
  MANAGE_MESSAGES:    { group: 'text',    label: 'Nachrichten verwalten', desc: 'Fremde Nachrichten löschen, anheften; Schreibschutz und Langsammodus umgehen', channel: true },
  ATTACH_FILES:       { group: 'text',    label: 'Dateien anhängen', desc: 'Dateien hochladen', channel: true },
  EMBED_LINKS:        { group: 'text',    label: 'Links einbetten', desc: 'Link-Vorschauen (ab Phase 5)', channel: true },
  ADD_REACTIONS:      { group: 'text',    label: 'Reaktionen hinzufügen', desc: 'Mit Emojis reagieren', channel: true },
  USE_EXTERNAL_EMOJIS:{ group: 'text',    label: 'Emojis anderer Server nutzen', desc: 'Ab Phase 5', channel: true },
  CONNECT_VOICE:      { group: 'voice',   label: 'Anrufen beitreten', desc: 'Sprach-/Videoanruf betreten', channel: true },
  SPEAK:              { group: 'voice',   label: 'Sprechen', desc: 'Mikrofon im Anruf nutzen', channel: true },
  STREAM:             { group: 'voice',   label: 'Bildschirm teilen / Go Live', desc: 'Ab Phase 7', channel: true },
  USE_VIDEO:          { group: 'voice',   label: 'Kamera nutzen', desc: 'Ab Phase 7', channel: true },
  MUTE_MEMBERS:       { group: 'voice',   label: 'Teilnehmer stummschalten', desc: 'Andere im Anruf stummschalten', channel: true },
  MOVE_MEMBERS:       { group: 'voice',   label: 'Teilnehmer verschieben', desc: 'Andere in einen anderen Anruf verschieben', channel: true }
};
const ALL = Object.keys(PERMS);
const CHANNEL_SCOPED = ALL.filter(p => PERMS[p].channel);
const GROUPS = [
  { id: 'server', label: 'Server' }, { id: 'members', label: 'Mitglieder' },
  { id: 'text', label: 'Text' }, { id: 'voice', label: 'Sprache und Video' }
].map(g => ({ ...g, perms: ALL.filter(p => PERMS[p].group === g.id) }));

// Was jedes Mitglied ohne Rolle darf (das „@everyone“ eines Servers).
const EVERYONE_DEFAULT = ['READ_MESSAGES', 'SEND_MESSAGES', 'ATTACH_FILES', 'EMBED_LINKS', 'ADD_REACTIONS', 'USE_EXTERNAL_EMOJIS', 'CONNECT_VOICE', 'SPEAK', 'STREAM', 'USE_VIDEO'];

// Abbildung der alten Rechte-Strings (bis v7.0) auf die neuen Rechte.
const LEGACY_TO_NEW = {
  manage:   ['MANAGE_SERVER', 'MANAGE_CHANNELS', 'MANAGE_ROLES', 'MANAGE_MEMBERS', 'KICK_MEMBERS'],
  moderate: ['MANAGE_MESSAGES', 'MODERATE_MEMBERS', 'MUTE_MEMBERS', 'MANAGE_EVENTS'],
  invite:   ['CREATE_INVITE']
};
// Alte can()-Aufrufe (z. B. in office.js) werden auf EIN stellvertretendes Recht abgebildet.
const LEGACY_CHECK = { manage: 'MANAGE_SERVER', moderate: 'MANAGE_MESSAGES', invite: 'CREATE_INVITE' };

const isPerm = p => Object.prototype.hasOwnProperty.call(PERMS, p);
const cleanPerms = (list, only) => [...new Set((Array.isArray(list) ? list : []).filter(p => typeof p === 'string' && isPerm(p) && (!only || only.includes(p))))];
function migrateLegacyPerms(list) {
  const out = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    if (isPerm(p)) out.add(p);
    else if (LEGACY_TO_NEW[p]) LEGACY_TO_NEW[p].forEach(x => out.add(x));
  }
  return ALL.filter(p => out.has(p));
}

function defaultRoles() {
  return [
    { id: 'adm', name: 'Admin', color: '#f23f43', position: 2, perms: migrateLegacyPerms(['manage', 'moderate', 'invite']) },
    { id: 'mod', name: 'Moderator', color: '#23a559', position: 1, perms: migrateLegacyPerms(['moderate', 'invite']) }
  ];
}

function createEngine({ getDb, index, bus }) {
  const user = id => index.get('users', id);
  const server = id => index.get('servers', id);
  const room = id => index.get('rooms', id);
  const sorted = a => ALL.filter(p => a.has(p));

  // Besitzer des Servers und globale Administratoren stehen über allem.
  function isSuper(uid, sv) { const u = user(uid); return !!u && !!sv && (u.role === 'admin' || sv.ownerId === uid); }
  function memberOf(sv, uid) { return sv && sv.members ? sv.members[uid] : undefined; }
  function roleById(sv, id) { return (sv.roles || []).find(r => r.id === id); }
  function memberRoles(sv, uid) { const m = memberOf(sv, uid); return m ? (m.roles || []).map(id => roleById(sv, id)).filter(Boolean) : []; }

  function basePerms(sv, uid) {
    const s = new Set(sv.everyone && Array.isArray(sv.everyone.perms) ? sv.everyone.perms : EVERYONE_DEFAULT);
    for (const r of memberRoles(sv, uid)) for (const p of r.perms || []) if (isPerm(p)) s.add(p);
    return s;
  }
  function applyLayer(s, layer, roleIds, uid) {
    if (!Array.isArray(layer) || !layer.length) return;
    const ev = layer.find(o => o.type === 'role' && o.id === 'everyone');
    if (ev) { (ev.deny || []).forEach(p => s.delete(p)); (ev.allow || []).forEach(p => s.add(p)); }
    const deny = new Set(), allow = new Set();
    for (const o of layer) if (o.type === 'role' && roleIds.includes(o.id)) { (o.deny || []).forEach(p => deny.add(p)); (o.allow || []).forEach(p => allow.add(p)); }
    deny.forEach(p => s.delete(p)); allow.forEach(p => s.add(p));
    const mo = layer.find(o => o.type === 'member' && o.id === uid);
    if (mo) { (mo.deny || []).forEach(p => s.delete(p)); (mo.allow || []).forEach(p => s.add(p)); }
  }

  // Wirksame Rechte eines Nutzers; mit roomId zusätzlich Kategorie- und Kanalregeln.
  function effective(uid, sid, roomId) {
    const sv = server(sid), u = user(uid);
    if (!sv || !u) return new Set();
    if (isSuper(uid, sv)) return new Set(ALL);
    if (!memberOf(sv, uid)) return new Set();
    const s = basePerms(sv, uid);
    if (s.has('ADMINISTRATOR')) return new Set(ALL);
    if (roomId) {
      const r = room(roomId);
      if (r && !r.dm && r.serverId === sid) {
        const roleIds = (memberOf(sv, uid).roles || []);
        if (r.category && sv.categoryOverrides) applyLayer(s, sv.categoryOverrides[r.category], roleIds, uid);
        applyLayer(s, r.overrides, roleIds, uid);
      }
    }
    return s;
  }
  const has = (uid, sid, perm, roomId) => effective(uid, sid, roomId).has(perm);
  const permList = (uid, sid, roomId) => sorted(effective(uid, sid, roomId));

  // Kompatibilität: alte Aufrufe can(uid, serverId, 'manage'|'moderate'|'invite') und neue can(uid, serverId, 'MANAGE_ROLES', roomId).
  function can(uid, sid, perm, roomId) {
    const p = LEGACY_CHECK[perm] || perm;
    return isPerm(p) ? has(uid, sid, p, roomId) : false;
  }

  // Räume: Lesen (inkl. private Kanäle), Senden.
  function canRead(uid, r) {
    if (!r) return false;
    if (r.dm) return r.dm.includes(uid);
    const sv = server(r.serverId); if (!sv || !memberOf(sv, uid)) return false;
    const eff = effective(uid, sv.id, r.id);
    if (r.private && !(r.members || []).includes(uid) && !eff.has('MANAGE_CHANNELS')) return false;
    return eff.has('READ_MESSAGES');
  }
  // Liefert { ok, reason } – reason erscheint dem Nutzer als Hinweis.
  function canSend(uid, r, { files = false } = {}) {
    if (!r) return { ok: false, reason: 'Kanal nicht gefunden.' };
    if (r.dm) return { ok: r.dm.includes(uid), reason: 'Kein Zugriff.' };
    const eff = effective(uid, r.serverId, r.id);
    if (!eff.has('READ_MESSAGES')) return { ok: false, reason: 'Kein Zugriff auf diesen Kanal.' };
    if (!eff.has('SEND_MESSAGES')) return { ok: false, reason: 'Du darfst in diesem Kanal nicht schreiben.' };
    if (r.readOnly && !eff.has('MANAGE_MESSAGES')) return { ok: false, reason: 'Dieser Kanal ist schreibgeschützt.' };
    if (files && !eff.has('ATTACH_FILES')) return { ok: false, reason: 'Du darfst in diesem Kanal keine Dateien senden.' };
    return { ok: true, eff };
  }

  // ---- Rollen-Hierarchie: position = Rang, höher = mächtiger. Besitzer/Admin = unendlich. ----
  function topRank(uid, sv) {
    if (isSuper(uid, sv)) return Infinity;
    return memberRoles(sv, uid).reduce((m, r) => Math.max(m, r.position || 0), 0);
  }
  const outranksRole = (uid, sv, role) => topRank(uid, sv) > (role.position || 0);
  function outranksMember(uid, sv, tid) {
    if (tid === sv.ownerId) return false;
    const t = user(tid); if (t && t.role === 'admin' && !(user(uid) && user(uid).role === 'admin')) return false;
    return topRank(uid, sv) > topRank(tid, sv);
  }
  // Darf der Handelnde diese Rechte vergeben? Nur Rechte, die er selbst besitzt (Super ausgenommen).
  function canGrant(uid, sv, perms) {
    if (isSuper(uid, sv)) return true;
    const mine = effective(uid, sv.id);
    return perms.every(p => mine.has(p));
  }
  // Rollenzuweisung prüfen: gibt null (ok) oder eine Fehlermeldung zurück.
  function checkAssign(uid, sv, tid, oldIds, newIds) {
    if (!isSuper(uid, sv)) {
      if (tid !== uid && !outranksMember(uid, sv, tid)) return 'Dieses Mitglied steht in der Rangfolge nicht unter dir.';
      const changed = [...oldIds.filter(i => !newIds.includes(i)), ...newIds.filter(i => !oldIds.includes(i))];
      for (const id of changed) {
        const r = roleById(sv, id); if (!r) continue;
        if (!outranksRole(uid, sv, r)) return `Die Rolle „${r.name}“ steht nicht unter deiner höchsten Rolle.`;
        if (tid === uid && newIds.includes(id)) return 'Du kannst dir selbst keine Rollen geben.';
      }
    }
    return null;
  }
  // Positionen zu dichten Rängen 1..n normalisieren (höher = mächtiger).
  function normalizePositions(sv) {
    (sv.roles || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.name).localeCompare(String(b.name)))
      .forEach((r, i) => { r.position = i + 1; });
  }

  // ---- Überschreibungen bereinigen (Eingaben des Frontends) ----
  function sanitizeOverrides(list, sv) {
    const out = [], seen = new Set();
    for (const o of (Array.isArray(list) ? list : []).slice(0, 40)) {
      if (!o || (o.type !== 'role' && o.type !== 'member')) continue;
      const id = String(o.id || '');
      if (o.type === 'role' && id !== 'everyone' && !roleById(sv, id)) continue;
      if (o.type === 'member' && !memberOf(sv, id)) continue;
      const k = o.type + ':' + id; if (seen.has(k)) continue; seen.add(k);
      const deny = cleanPerms(o.deny, CHANNEL_SCOPED), allow = cleanPerms(o.allow, CHANNEL_SCOPED).filter(p => !deny.includes(p));
      if (!deny.length && !allow.length) continue;
      out.push({ type: o.type, id, allow, deny });
    }
    return out;
  }

  return {
    PERMS, ALL, CHANNEL_SCOPED, GROUPS, EVERYONE_DEFAULT,
    effective, has, permList, can, canRead, canSend, isSuper,
    topRank, outranksRole, outranksMember, canGrant, checkAssign, normalizePositions,
    sanitizeOverrides, cleanPerms, memberRoles, bus
  };
}

module.exports = { createEngine, PERMS, ALL, CHANNEL_SCOPED, GROUPS, EVERYONE_DEFAULT, LEGACY_TO_NEW, LEGACY_CHECK, migrateLegacyPerms, cleanPerms, defaultRoles, isPerm };
