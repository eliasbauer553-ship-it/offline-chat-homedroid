'use strict';
// Ausführen: node --test tests/
const test = require('node:test'); const assert = require('node:assert/strict');
const { createEventBus } = require('../src/core/event-bus');
const schema = require('../src/core/schema');
const { createIndex, checkIntegrity } = require('../src/core/db-index');
const { runMigrations, CURRENT_VERSION } = require('../src/core/migrations');
const P = require('../src/permissions/permissions');
const { createCommunity } = require('../src/community/community');

function setup() {
  const db = {
    users: ['u1:admin', 'u2:member', 'u3:member', 'u4:member'].map(x => { const [id, role] = x.split(':'); return { id, username: id, displayName: id.toUpperCase(), role }; }),
    rooms: [{ id: 'r1', serverId: 'main', name: 'allgemein' }, { id: 'r2', serverId: 'main', name: 'regeln', category: 'Info' }],
    messages: [], files: [], polls: [], subscriptions: [], events: [],
    servers: [{ id: 'main', name: 'Main', ownerId: 'u1', roles: [{ id: 'adm', name: 'Admin', perms: ['MANAGE_SERVER', 'MANAGE_CHANNELS', 'MANAGE_ROLES', 'MANAGE_MESSAGES', 'MUTE_MEMBERS'], position: 2 }, { id: 'mod', name: 'Mod', perms: ['MANAGE_MESSAGES', 'MUTE_MEMBERS'], position: 1 }, { id: 'fan', name: 'Fan', perms: ['READ_MESSAGES'], position: 0 }],
      members: { u1: { roles: [] }, u2: { roles: [] }, u3: { roles: ['mod'] } }, invites: [] }]
  };
  const bus = createEventBus({ onError: e => { throw e; } }), index = createIndex(() => db, schema);
  runMigrations(db, { bus, audit: { append() {} } });
  const PE = P.createEngine({ getDb: () => db, index, bus }), sys = [];
  const c = createCommunity({ getDb: () => db, bus, PE, index, postSystem: (r, t, n) => sys.push({ r, t, n }) });
  c.init();
  return { db, bus, PE, c, sys };
}

test('Migration 6: Kanaltypen, Positionen, Community-Zeilen; Integrität sauber', () => {
  const { db } = setup();
  assert.equal(db.schemaVersion, CURRENT_VERSION);
  assert.ok(db.rooms.every(r => r.type === 'text' && r.position >= 1));
  assert.equal(db.tables.communities.length, 1); assert.equal(db.tables.community_settings.length, 1);
  assert.equal(checkIntegrity(db, schema).filter(i => i.kind !== 'fk-orphan-soft').length, 0);
});

test('Kanäle: erstellen mit Typ, Rechte, Reihenfolge, Kategorie umbenennen', () => {
  const { db, c } = setup();
  assert.equal(c.createRoom('u2', { serverId: 'main', name: 'abc', type: 'forum' }).status, 403);
  const f = c.createRoom('u1', { serverId: 'main', name: 'ideen', type: 'forum', forum: { requireTag: true, guidelines: 'nett sein' } }).room;
  const v = c.createRoom('u1', { serverId: 'main', name: 'lounge', type: 'voice', userLimit: 99 }).room;
  assert.equal(f.type, 'forum'); assert.equal(f.forum.requireTag, true); assert.equal(v.userLimit, 8);
  assert.equal(c.catKey(v), 'SPRACHKANÄLE');
  const r3 = c.createRoom('u1', { serverId: 'main', name: 'zwei', type: 'text' }).room, sv = db.servers[0];
  assert.ok(c.moveRoom(sv, r3.id, 'up')); assert.ok(r3.position < f.position, 'rutscht über das Forum');
  assert.ok(c.moveRoom(sv, r3.id, 'up')); assert.ok(!c.moveRoom(sv, r3.id, 'up'), 'ganz oben: nichts mehr zu tun');
  assert.deepEqual(c.renameCategory(sv, 'Info', 'Wichtig'), { ok: true }); assert.equal(db.rooms.find(r => r.id === 'r2').category, 'Wichtig');
  assert.ok(c.moveCategory(sv, 'SPRACHKANÄLE', 'up')); assert.equal(c.categories(sv)[0] === 'SPRACHKANÄLE' || c.categories(sv)[1] === 'SPRACHKANÄLE', true);
});

test('Posten: Ankündigung nur Moderation, Medien nur Dateien, Forum nur über Beiträge', () => {
  const { db, c } = setup(), mk = (name, type) => c.createRoom('u1', { serverId: 'main', name, type }).room;
  const an = mk('news', 'announcement'), me = mk('bilder', 'media'), fo = mk('forum', 'forum');
  assert.equal(c.canPost('u2', an).ok, false); assert.equal(c.canPost('u3', an).ok, true);
  assert.equal(c.canPost('u2', me).ok, false); assert.equal(c.canPost('u2', me, { upload: true, files: true }).ok, true);
  assert.equal(c.canPost('u2', fo).ok, false);
  const { post, message } = c.createPost('u2', fo, { title: 'Hallo Welt', text: 'Text' });
  assert.ok(post && message.forumPostId === post.id);
  assert.equal(c.canPost('u3', fo, { parentId: message.id }).ok, true);
  c.updatePost('u3', post.id, 'lock');
  assert.equal(c.canPost('u2', fo, { parentId: message.id }).ok, false); assert.equal(c.canPost('u3', fo, { parentId: message.id }).ok, true);
  void db;
});

test('Forum: Pflicht-Tag, Abos, Antworten, Rechte, Löschen', () => {
  const { db, c } = setup(); db.servers[0].members.u4 = { roles: [] }; const fo = c.createRoom('u1', { serverId: 'main', name: 'fo', type: 'forum', forum: { requireTag: true } }).room;
  assert.equal(c.setForumTags('u2', fo, [{ name: 'x' }]).status, 403);
  const tg = c.setForumTags('u1', fo, [{ name: 'Frage', color: '#ff0000' }, { name: 'Frage' }, { name: 'Idee' }]).tags; assert.equal(tg.length, 2);
  assert.match(c.createPost('u2', fo, { title: 'Titel', text: 't', tagIds: [] }).error, /Tag/);
  const { post, message } = c.createPost('u2', fo, { title: 'Titel', text: 't', tagIds: [tg[0].id, 'fremd'] }); db.messages.push(message);
  assert.deepEqual(post.tagIds, [tg[0].id]);
  const reply = { id: 'm9', roomId: fo.id, userId: 'u3', text: 'a', createdAt: Date.now(), parentId: message.id }; db.messages.push(reply);
  const r = c.onForumReply(reply); assert.deepEqual(r.notify, ['u2']); assert.equal(post.replyCount, 1); assert.ok(c.subscribed(post.id, 'u3'));
  assert.equal(c.updatePost('u4', post.id, 'pin').status, 403); assert.equal(c.updatePost('u3', post.id, 'pin').post.pinned, true);
  assert.equal(c.updatePost('u4', post.id, 'resolve').status, 403); assert.equal(c.updatePost('u2', post.id, 'resolve').post.resolved, true);
  db.messages = db.messages.filter(m => m.id !== 'm9'); assert.equal(c.onMessagesRemoved(new Set(['m9']), fo.id).changed[0].replyCount, 0);
  const del = c.updatePost('u2', post.id, 'delete'); assert.equal(del.deleted, true);
  assert.equal(c.postsOf(fo.id).length, 0); assert.equal(db.messages.some(m => m.id === message.id), false);
  assert.equal(db.tables.forum_subscriptions.length, 0);
});

test('Community: Regeln-Gate, Onboarding mit sicheren Rollen, Rechteschutz', () => {
  const { db, c } = setup(), sv = db.servers[0];
  assert.equal(c.updateCommunity(sv, 'u1', { enabled: true, rules: ['Sei nett', ' '], settings: { requireRules: true } }).community.rules.length, 1);
  assert.equal(c.gate('u2', db.rooms[0]) !== null, true); assert.equal(c.gate('u1', db.rooms[0]), null);
  assert.equal(c.canPost('u2', db.rooms[0]).ok, false);
  assert.match(c.completeOnboarding(sv, 'u2', {}).error, /Regeln/);
  assert.match(c.updateCommunity(sv, 'u1', { onboarding: { enabled: true, questions: [{ title: 'Was?', options: [{ label: 'Mod', roleIds: ['mod'] }] }] } }).error, /Verwaltungsrechte/);
  c.updateCommunity(sv, 'u1', { onboarding: { enabled: true, questions: [{ id: 'q1', title: 'Was?', multi: false, options: [{ id: 'a', label: 'Fan', roleIds: ['fan'] }, { id: 'b', label: 'Nix', roleIds: [] }] }] } });
  assert.equal(c.pendingFor(sv, 'u2').onboarding, true);
  assert.ok(c.completeOnboarding(sv, 'u2', { accept: true, answers: { q1: ['a', 'b'] } }).ok);
  assert.deepEqual(sv.members.u2.roles, ['fan']); assert.equal(c.canPost('u2', db.rooms[0]).ok, true);
  c.completeOnboarding(sv, 'u2', { accept: true, answers: { q1: ['b'] } }); assert.deepEqual(sv.members.u2.roles, []);
  assert.match(c.updateCommunity(sv, 'u1', { banner: 'data:image/png;base64,AAAA' }).error, /Stufe 1/);
});

test('Boost: Slots, Stufen, Perks, Rücknahme bei Austritt', () => {
  const { db, c, bus, sys } = setup(), sv = db.servers[0]; sv.members.u4 = { roles: [] };
  assert.equal(c.boost(sv, 'u2', true).level, 0); assert.match(c.boost(sv, 'u2', true).error, /bereits/);
  assert.equal(c.boost(sv, 'u3', true).level, 1); assert.equal(c.roleLimit('main'), 15);
  c.boost(sv, 'u4', true); assert.equal(c.boost(sv, 'u1', true).level, 2); assert.equal(c.roleLimit('main'), 25);
  assert.ok(sys.some(s => /Stufe 2/.test(s.t)));
  assert.equal(c.updateCommunity(sv, 'u1', { banner: 'data:image/png;base64,AAAA' }).community.bannerV > 0, true);
  db.servers.push({ id: 's2', name: 'S2', ownerId: 'u1', roles: [], members: { u2: { roles: [] } }, invites: [] });
  db.rooms.push({ id: 'x', serverId: 's2', name: 'x', type: 'text', position: 1 }); runMigrations(db, {});
  db.tables.communities.push({ id: 'c2', serverId: 's2', boosts: [], tags: [], rules: [], welcome: {}, onboarding: { questions: [] } });
  c.boost(db.servers[1], 'u2', true); assert.match(c.boost(db.servers[1], 'u2', false).error || '', /^$/); // zweiter Slot noch frei
  assert.equal(c.userBoostCount('u2'), 1);
  delete sv.members.u2; bus.emit('member.left', { serverId: 'main', userId: 'u2' }); assert.equal(c.userBoostCount('u2'), 0);
});

test('Beitritt: Zeitstempel und Willkommensnachricht nur bei aktiver Community', () => {
  const { db, c, bus, sys } = setup(), sv = db.servers[0]; sv.members.u4 = { roles: [] };
  bus.emit('member.joined', { serverId: 'main', userId: 'u4' }); assert.ok(sv.members.u4.joinedAt); assert.equal(sys.length, 0);
  c.updateCommunity(sv, 'u1', { enabled: true }); sv.members.u2 = { roles: [] };
  bus.emit('member.joined', { serverId: 'main', userId: 'u2' }); assert.equal(sys.length, 1); assert.equal(sys[0].r, 'r1');
});

test('Ankündigungen: folgen, veröffentlichen genau einmal', () => {
  const { db, c } = setup(), an = c.createRoom('u1', { serverId: 'main', name: 'news', type: 'announcement' }).room;
  assert.match(c.follow('u1', 'r1', 'r2').error, /Ankündigungskanal/);
  assert.ok(c.follow('u1', an.id, 'r1').ok); assert.match(c.follow('u1', an.id, 'r1').error, /schon/);
  assert.match(c.follow('u2', an.id, 'r2').error, /Zielkanal/);
  db.messages.push({ id: 'a1', roomId: an.id, userId: 'u1', text: 'Hallo alle', createdAt: 1, parentId: null });
  assert.equal(c.publish('u2', 'a1').error, 'Keine Berechtigung.');
  assert.equal(c.publish('u3', 'a1').sent, 1); assert.match(c.publish('u3', 'a1').error, /schon/);
  const cp = db.messages.find(m => m.crosspost); assert.equal(cp.roomId, 'r1'); assert.equal(cp.userId, 'system');
  assert.equal(c.roomView('u2', db.rooms.find(r => r.id === an.id)).followers, undefined);
  assert.equal(c.roomView('u1', db.rooms.find(r => r.id === an.id)).followers[0].roomId, 'r1');
});

test('Events: Zusagen, Erinnerungen einzeln, Serien, Aufräumen', () => {
  let t = 1_000_000; const sent = [];
  const { db, PE, bus } = setup(), index = createIndex(() => db, schema);
  const c = createCommunity({ getDb: () => db, bus, PE, index, now: () => t, toUser: (u, m) => sent.push([u, m]), postSystem: () => {} });
  const r = db.rooms[0], vc = c.createRoom('u1', { serverId: 'main', name: 'treff', type: 'voice' }).room;
  assert.match(c.createEvent('u2', r, { title: 'X', at: t - 5 }).error, /Zukunft/);
  const ev = c.createEvent('u2', r, { title: 'Spieleabend', at: t + 3_600_000, endAt: t + 7_200_000, description: 'bring Snacks', location: { type: 'voice', roomId: vc.id }, repeat: 'daily' }).event;
  assert.equal(c.eventView(ev).going[0], 'u2'); assert.equal(ev.location.roomId, vc.id);
  c.setRsvp('u3', ev, 'going', [60, 5, 7]); assert.deepEqual(c.myReminders('u3')[0].offsets, [5, 60]);
  c.setRsvp('u4', ev, 'interested'); assert.equal(c.eventView(ev).interested.length, 1);
  t += 3_000_000; c.tickEvents(); assert.deepEqual(sent.filter(s => s[0] === 'u3').map(s => s[1].offsetMin), [60]);
  t += 400_000; c.tickEvents(); assert.equal(sent.filter(s => s[0] === 'u3').length, 2);
  t += 900_000; c.tickEvents(); // Start vorbei -> nächste Runde
  assert.ok(ev.at > t); assert.equal(ev.endAt - ev.at, 3_600_000); assert.equal(db.tables.event_reminders.filter(x => x.sent).length, 0);
  c.setRsvp('u3', ev, 'none'); assert.equal(c.myReminders('u3').length, 0);
  assert.equal(c.updateEvent('u4', ev, { title: 'neu' }).status, 403); assert.ok(c.updateEvent('u2', ev, { title: 'neu' }).event);
  const once = c.createEvent('u2', r, { title: 'Einmalig', at: t + 1000 }).event; t += 7 * 3_600_000 + 5000; c.tickEvents();
  assert.equal(db.events.includes(once), false); assert.equal(db.tables.event_participants.some(x => x.eventId === once.id), false);
  c.onRoomDropped(r.id); assert.equal(db.events.length, 0); assert.equal(db.tables.event_participants.length, 0);
});

test('Stage: Handzeichen, Einladen, Rechte', () => {
  const { c } = setup(), st = c.createRoom('u1', { serverId: 'main', name: 'bühne', type: 'stage' }).room, inCall = ['u2', 'u3', 'u4'];
  assert.deepEqual(c.stageView(st, inCall).speakers, ['u3']);
  assert.ok(c.stageOp('u2', st, 'hand', '', inCall).state.hands.includes('u2'));
  assert.match(c.stageOp('u4', st, 'invite', 'u2', inCall).error, /Moderatoren/);
  const s = c.stageOp('u3', st, 'invite', 'u2', inCall).state; assert.ok(s.speakers.includes('u2')); assert.deepEqual(s.hands, []);
  assert.ok(!c.stageOp('u2', st, 'demote', 'u2', inCall).state.speakers.includes('u2'));
  assert.match(c.stageOp('u2', c.createRoom('u1', { serverId: 'main', name: 'tx', type: 'text' }).room, 'hand', '', inCall).error, /Stage/);
});

test('Nachrichten-Begrenzung schont Forenbeiträge; Entdecken filtert', () => {
  const { db, c } = setup(), fo = c.createRoom('u1', { serverId: 'main', name: 'fo', type: 'forum' }).room;
  db.messages.push({ id: 'f1', roomId: fo.id, userId: 'u2', text: 'x' }); for (let i = 0; i < 10; i++) db.messages.push({ id: 'n' + i, roomId: 'r1', userId: 'u2', text: 'y' });
  assert.equal(c.trimMessages(5), 6); assert.ok(db.messages.some(m => m.id === 'f1'));
  db.servers[0].public = true; c.updateCommunity(db.servers[0], 'u1', { enabled: true, description: 'Lernen und Spielen', tags: 'Schule, Spiele!, a' });
  assert.deepEqual(db.tables.communities[0].tags, ['schule', 'spiele']);
  assert.equal(c.discover('u2', 'lernen').servers.length, 1); assert.equal(c.discover('u2', '', 'nix').servers.length, 0); assert.equal(c.discover('u2', '').tags[0].tag, 'schule');
});
