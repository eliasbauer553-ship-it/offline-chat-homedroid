'use strict';
// Ausführen: node --test tests/
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createEventBus } = require('../src/core/event-bus');
const schema = require('../src/core/schema');
const { createIndex, checkIntegrity } = require('../src/core/db-index');
const { runMigrations, CURRENT_VERSION } = require('../src/core/migrations');
const P = require('../src/permissions/permissions');
const { createAudit } = require('../src/audit/audit');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'oc-'));
function legacyDb() {
  return {
    users: [{ id: 'u1', username: 'a', role: 'admin' }, { id: 'u2', username: 'b', role: 'member' }, { id: 'u3', username: 'c', role: 'member' }],
    rooms: [{ id: 'r1', serverId: 'main', name: 'x' }, { id: 'r2', serverId: 'main', name: 'y', category: 'K' }],
    messages: [{ id: 'm1', roomId: 'r1', userId: 'u2', text: 'hi' }, { id: 'm2', roomId: 'weg', userId: 'u2', text: 'verwaist' }, { id: 'm3', roomId: 'r1', userId: 'geloescht', text: 'alt' }],
    files: [], polls: [], subscriptions: [], events: [], audit: [{ at: 1, by: 'a', text: 'alt1' }],
    servers: [{ id: 'main', ownerId: 'u1', roles: [{ id: 'adm', name: 'Admin', perms: ['manage', 'moderate', 'invite'] }, { id: 'x1', name: 'Eigene', perms: ['invite'] }], members: { u1: { roles: [] }, u2: { roles: ['x1', 'tot'] }, u3: { roles: [] }, nix: { roles: [] } }, invites: [] }]
  };
}
function migrate(db) { const d = tmp(), bus = createEventBus(); const audit = createAudit({ getDb: () => db, dataDir: d, bus }); return { r: runMigrations(db, { audit, bus, dbFile: null }), audit, d }; }

test('Event-Bus: exakt, Präfix, *, Fehlerisolation', () => {
  const bus = createEventBus({ onError: () => {} }), got = [];
  bus.on('message.*', (p, t) => got.push(t)); bus.on('*', (p, t) => got.push('*' + t)); bus.on('message.created', () => { throw new Error('x'); });
  bus.emit('message.created', {}); bus.emit('role.updated', {});
  assert.deepEqual(got, ['message.created', '*message.created', '*role.updated']);
  const un = bus.on('a', () => got.push('a')); un(); bus.emit('a'); assert.ok(!got.includes('a'));
});
test('Migration: Rechte, Ränge, Quarantäne, Idempotenz', () => {
  const db = legacyDb(); const { r } = migrate(db);
  assert.equal(db.schemaVersion, CURRENT_VERSION); assert.equal(r.applied.length, CURRENT_VERSION - 1);
  const adm = db.servers[0].roles.find(x => x.id === 'adm'), eig = db.servers[0].roles.find(x => x.id === 'x1');
  assert.ok(adm.perms.includes('MANAGE_CHANNELS') && adm.perms.includes('CREATE_INVITE')); assert.deepEqual(eig.perms, ['CREATE_INVITE']);
  assert.ok(adm.position > eig.position); assert.deepEqual(db.servers[0].everyone.perms, P.EVERYONE_DEFAULT);
  assert.equal(db.messages.length, 2); assert.equal(db.quarantine.messages[0].id, 'm2', 'verwaiste Nachricht nicht gelöscht, sondern isoliert');
  assert.ok(db.messages.some(m => m.id === 'm3'), 'Beitrag gelöschter Nutzer bleibt');
  assert.ok(!('nix' in db.servers[0].members) && !db.servers[0].members.u2.roles.includes('tot'));
  assert.equal(db.audit.length, 1); assert.equal(db.auditLog[0].text, 'alt1');
  const snap = JSON.stringify(db); const again = runMigrations(db, {}); assert.equal(again.applied.length, 0); assert.equal(JSON.stringify(db), snap);
});
test('Migration: Backup vor dem Schritt, neuere Schemaversion wird abgelehnt', () => {
  const d = tmp(), f = path.join(d, 'database.json'); fs.writeFileSync(f, '{"users":[]}');
  const db = legacyDb(), bus = createEventBus(), audit = createAudit({ getDb: () => db, dataDir: d, bus });
  const r = runMigrations(db, { audit, bus, dbFile: f, backupDir: path.join(d, 'backups') });
  assert.equal(fs.readFileSync(r.backup, 'utf8'), '{"users":[]}');
  assert.throws(() => runMigrations({ schemaVersion: 99 }, {}), /neuere Version/);
});
test('Migration: Fehler bricht ab und nennt den Schritt', () => {
  const db = legacyDb(); db.servers = [null]; // kaputte Struktur
  assert.throws(() => migrate(db), /Migration \d/);
});
test('Schema: keine Plan-Tabelle fehlt', () => {
  const plan = 'voice_rooms voice_sessions voice_participants communities community_settings invites forum_posts forum_tags forum_subscriptions events event_participants event_reminders friends friend_requests blocked_users bots bot_commands bot_permissions bot_installs warnings bans timeouts reports automod_rules audit_logs roles permissions role_permissions channel_overrides custom_emojis stickers sticker_packs user_themes user_settings server_profiles dm_conversations dm_members dm_messages'.split(' ');
  const known = new Set([...Object.keys(schema.COLLECTIONS), ...Object.keys(schema.EMBEDDED), ...Object.keys(schema.SKIPPED)]);
  assert.deepEqual(plan.filter(p => !known.has(p)), []);
});
test('Index: findet, erkennt Änderungen', () => {
  const db = legacyDb(), ix = createIndex(() => db, schema);
  assert.equal(ix.get('users', 'u2').username, 'b'); assert.equal(ix.by('messages', 'roomId', 'r1').length, 2);
  db.users.push({ id: 'u9', username: 'z' }); assert.equal(ix.get('users', 'u9').username, 'z');
  db.users = db.users.filter(u => u.id !== 'u9'); assert.equal(ix.get('users', 'u9'), undefined);
  assert.ok(checkIntegrity(db, schema).some(i => i.kind === 'fk-orphan' && i.id === 'm2'));
});
function engine() {
  const db = legacyDb(); migrate(db); const sv = db.servers[0];
  sv.roles.push({ id: 'mod', name: 'Mod', perms: ['MANAGE_MESSAGES', 'MANAGE_ROLES', 'CREATE_INVITE'], position: 1.5 });
  const ix = createIndex(() => db, schema), E = P.createEngine({ getDb: () => db, index: ix }); E.normalizePositions(sv); return { db, sv, E };
}
test('Engine: Basisrechte, Besitzer/Admin, ADMINISTRATOR', () => {
  const { db, sv, E } = engine();
  assert.ok(E.has('u1', 'main', 'BAN_MEMBERS')); assert.ok(E.has('u3', 'main', 'SEND_MESSAGES')); assert.ok(!E.has('u3', 'main', 'KICK_MEMBERS'));
  assert.ok(!E.has('fremd', 'main', 'SEND_MESSAGES'), 'Nicht-Mitglied hat nichts');
  sv.roles.push({ id: 'ad', name: 'A', perms: ['ADMINISTRATOR'], position: 9 }); sv.members.u3.roles = ['ad']; assert.equal(E.permList('u3', 'main').length, 26);
});
test('Engine: Überschreibungen (everyone → Rollen → Mitglied, Kategorie vor Kanal)', () => {
  const { db, sv, E } = engine(); const r2 = db.rooms[1]; sv.members.u3.roles = ['mod'];
  sv.categoryOverrides = { K: [{ type: 'role', id: 'everyone', deny: ['SEND_MESSAGES'] }] };
  assert.ok(!E.has('u2', 'main', 'SEND_MESSAGES', 'r2')); assert.ok(E.has('u2', 'main', 'SEND_MESSAGES', 'r1'));
  r2.overrides = [{ type: 'role', id: 'mod', allow: ['SEND_MESSAGES'], deny: [] }]; assert.ok(E.has('u3', 'main', 'SEND_MESSAGES', 'r2'), 'Kanal überstimmt Kategorie');
  r2.overrides.push({ type: 'member', id: 'u3', allow: [], deny: ['SEND_MESSAGES'] }); assert.ok(!E.has('u3', 'main', 'SEND_MESSAGES', 'r2'), 'Mitglied zuletzt');
  assert.ok(E.has('u1', 'main', 'SEND_MESSAGES', 'r2'), 'Besitzer unberührt');
  assert.equal(E.canSend('u2', r2).ok, false); db.rooms[0].readOnly = true; assert.equal(E.canSend('u2', db.rooms[0]).ok, false); assert.equal(E.canSend('u1', db.rooms[0]).ok, true);
});
test('Engine: Hierarchie und Rechte-Eskalation', () => {
  const { sv, E } = engine(); sv.members.u3.roles = ['mod'];
  assert.ok(E.outranksMember('u3', sv, 'u2')); assert.ok(!E.outranksMember('u2', sv, 'u3')); assert.ok(!E.outranksMember('u3', sv, 'u1'), 'Besitzer unantastbar');
  assert.ok(E.checkAssign('u3', sv, 'u2', [], ['adm'])); assert.equal(E.checkAssign('u3', sv, 'u2', [], ['x1']), null);
  assert.ok(E.canGrant('u3', sv, ['MANAGE_MESSAGES'])); assert.ok(!E.canGrant('u3', sv, ['BAN_MEMBERS']));
});
test('Engine: Überschreibungen werden bereinigt', () => {
  const { sv, E } = engine();
  const out = E.sanitizeOverrides([{ type: 'role', id: 'everyone', allow: ['MANAGE_ROLES', 'SEND_MESSAGES', 'GIBTS_NICHT'], deny: ['SEND_MESSAGES'] }, { type: 'role', id: 'unbekannt', deny: ['SPEAK'] }, { type: 'role', id: 'x1', deny: ['SPEAK'] }], sv);
  assert.deepEqual(out, [{ type: 'role', id: 'everyone', allow: [], deny: ['SEND_MESSAGES'] }, { type: 'role', id: 'x1', allow: [], deny: ['SPEAK'] }]);
});
test('Engine: alte can()-Strings funktionieren weiter', () => {
  const { sv, E } = engine(); sv.members.u3.roles = ['mod'];
  assert.ok(E.can('u3', 'main', 'moderate')); assert.ok(E.can('u3', 'main', 'invite')); assert.ok(!E.can('u3', 'main', 'manage')); assert.ok(E.can('u1', 'main', 'manage'));
});
test('Audit: Kette gültig, Manipulation und Löschung erkannt, Auslagerung behält Kette', () => {
  const db = {}, d = tmp(), a = createAudit({ getDb: () => db, dataDir: d, max: 5 });
  for (let i = 0; i < 8; i++) a.append({ actorName: 'x', action: 't', text: 'e' + i, serverId: i % 2 ? 's' : null });
  assert.equal(db.auditLog.length, 5); assert.ok(db.auditBase); assert.equal(a.verify().ok, true);
  assert.equal(a.list({ serverId: 's' }).every(e => e.serverId === 's'), true);
  const copy = JSON.parse(JSON.stringify(db)); db.auditLog[2].text = 'fälscht'; const v = a.verify(); assert.equal(v.ok, false); assert.equal(v.brokenAt, db.auditLog[2].seq);
  db.auditLog = copy.auditLog; db.auditLog.splice(1, 1); assert.equal(a.verify().ok, false);
  const b = createAudit({ getDb: () => copy, dataDir: tmp(), max: 5 }); assert.equal(b.verify().reason, 'key-mismatch');
});
