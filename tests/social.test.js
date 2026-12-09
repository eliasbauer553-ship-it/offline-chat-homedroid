'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSocial } = require('../src/social/social');

function setup() {
  const db = { users: ['a', 'b', 'c', 'd'].map(id => ({ id, username: id, displayName: id.toUpperCase(), dmPolicy: 'servers' })), rooms: [], servers: [{ id: 's', members: { a: {}, b: {}, c: {} } }], tables: { friends: [], friend_requests: [], blocked_users: [] } };
  return { db, social: createSocial({ getDb: () => db, now: () => 42 }) };
}
test('Freundschaft: Anfrage, Annahme und Entfernung sind symmetrisch', () => {
  const { social, db } = setup();
  assert.equal(social.friendOp('a', 'send', 'b').requested, true);
  assert.equal(social.view('b').incoming[0].from, 'a');
  assert.equal(social.friendOp('b', 'accept', 'a').accepted, true);
  assert.deepEqual(social.view('a').friends, ['b']);
  assert.equal(social.friendOp('a', 'remove', 'b').removed, true);
  assert.equal(db.tables.friends.length, 0);
});
test('Blockieren verhindert DMs, löscht Beziehung und ist nur einseitig', () => {
  const { social } = setup();
  social.friendOp('a', 'send', 'b'); social.friendOp('b', 'accept', 'a');
  assert.equal(social.block('a', 'b', true).blocked, true);
  assert.match(social.requestDm('b', 'a').error, /kontaktiert/);
  assert.deepEqual(social.view('a').friends, []);
  assert.deepEqual(social.view('b').blocked, []);
});
test('Nachrichtenanfrage respektiert Datenschutz; Gruppen-DM hat Grenzen und Eigentümerrechte', () => {
  const { social, db } = setup(); db.users.find(u => u.id === 'd').dmPolicy = 'friends';
  assert.equal(social.requestDm('a', 'd').accepted, false);
  assert.equal(social.view('d').incoming[0].kind, 'dm');
  const group = social.createGroup('a', { name: 'Team', members: ['b', 'c'] }).room;
  assert.equal(group.dm.length, 3);
  assert.match(social.groupOp('b', group.id, 'add', 'd').error, /erstellende/);
  assert.equal(social.groupOp('a', group.id, 'leave').removed, 'a');
});
