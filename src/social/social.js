'use strict';

// Phase 4 / 7.9: all social relationships live in the local database.  Keeping
// this logic independent of HTTP makes the rules testable and prevents clients
// from ever deciding who may contact whom.
const crypto = require('node:crypto');

function createSocial({ getDb, now = () => Date.now() }) {
  const db = () => getDb();
  const tables = () => db().tables;
  const user = id => db().users.find(u => u.id === id);
  const pair = (a, b) => [a, b].sort().join(':');
  const friends = () => tables().friends;
  const requests = () => tables().friend_requests;
  const blocks = () => tables().blocked_users;
  const isBlocked = (by, target) => blocks().some(x => x.userId === by && x.targetId === target);
  const blockedEither = (a, b) => isBlocked(a, b) || isBlocked(b, a);
  const friendship = (a, b) => friends().find(x => x.key === pair(a, b));
  const sameServer = (a, b) => db().servers.some(s => s.members?.[a] && s.members?.[b]);
  const allowedDm = (from, to) => {
    if (!user(to) || from === to) return { error: 'Ungültige Person.' };
    if (blockedEither(from, to)) return { error: 'Diese Person kann nicht kontaktiert werden.' };
    const mode = user(to).dmPolicy || 'servers';
    if (mode === 'none') return { error: 'Diese Person nimmt keine Direktnachrichten an.' };
    if (mode === 'friends' && !friendship(from, to)) return { request: true };
    if (mode === 'servers' && !sameServer(from, to) && !friendship(from, to)) return { request: true };
    return { ok: true };
  };
  function directRoom(a, b, create = true) {
    let r = db().rooms.find(x => x.dm && x.dm.length === 2 && x.dm.includes(a) && x.dm.includes(b));
    if (!r && create) { r = { id: crypto.randomUUID(), name: 'dm', description: '', dm: [a, b], dmKind: 'direct', createdAt: now(), createdBy: a }; db().rooms.push(r); }
    return r;
  }
  function requestDm(from, to) {
    // The receiver explicitly accepts an existing request by opening the chat.
    // This must work even when the original sender's own privacy mode is stricter.
    const pending = requests().find(x => x.kind === 'dm' && x.from === to && x.to === from);
    if (pending) { tables().friend_requests = requests().filter(x => x !== pending); return { room: directRoom(from, to), accepted: true }; }
    const rule = allowedDm(from, to); if (rule.error) return rule;
    const r = directRoom(from, to, false);
    if (r || rule.ok) { tables().friend_requests = requests().filter(x => !(x.kind === 'dm' && ((x.from === from && x.to === to) || (x.from === to && x.to === from)))); return { room: r || directRoom(from, to), accepted: true }; }
    let req = requests().find(x => x.kind === 'dm' && x.from === from && x.to === to);
    if (!req) { req = { id: crypto.randomUUID(), kind: 'dm', from, to, createdAt: now() }; requests().push(req); }
    return { request: req, accepted: false };
  }
  function createGroup(owner, input) {
    const memberIds = [...new Set((Array.isArray(input.members) ? input.members : []).map(String).concat(owner))].filter(id => user(id));
    if (memberIds.length < 3 || memberIds.length > 10) return { error: 'Eine Gruppen-DM braucht 3 bis 10 Mitglieder.' };
    for (const id of memberIds) if (id !== owner) { const rule = allowedDm(owner, id); if (rule.error || rule.request) return { error: `${user(id)?.displayName || 'Mitglied'} kann nicht direkt hinzugefügt werden.` }; }
    const name = String(input.name || '').trim().slice(0, 60);
    if (!name) return { error: 'Bitte gib der Gruppen-DM einen Namen.' };
    const room = { id: crypto.randomUUID(), name, description: '', dm: memberIds, dmKind: 'group', dmOwnerId: owner, dmIcon: String(input.icon || '').slice(0, 120), createdAt: now(), createdBy: owner };
    db().rooms.push(room); return { room };
  }
  function groupOp(actor, roomId, action, target, value) {
    const r = db().rooms.find(x => x.id === roomId && x.dmKind === 'group');
    if (!r || !r.dm.includes(actor)) return { error: 'Gruppen-DM nicht gefunden.' };
    if (action === 'leave') { r.dm = r.dm.filter(x => x !== actor); if (!r.dm.length) db().rooms = db().rooms.filter(x => x !== r); return { room: r, removed: actor }; }
    if (r.dmOwnerId !== actor) return { error: 'Nur die erstellende Person kann Mitglieder verwalten.' };
    if (action === 'rename') { const name = String(value || '').trim().slice(0, 60); if (!name) return { error: 'Name fehlt.' }; r.name = name; return { room: r }; }
    if (action === 'remove') { if (!r.dm.includes(target) || target === actor) return { error: 'Mitglied kann nicht entfernt werden.' }; r.dm = r.dm.filter(x => x !== target); return { room: r, removed: target }; }
    if (action === 'add') { if (!user(target) || r.dm.includes(target) || r.dm.length >= 10) return { error: 'Mitglied kann nicht hinzugefügt werden.' }; const rule = allowedDm(actor, target); if (rule.error || rule.request) return { error: 'Diese Person kann nicht hinzugefügt werden.' }; r.dm.push(target); return { room: r }; }
    return { error: 'Unbekannte Aktion.' };
  }
  function friendOp(actor, action, target) {
    if (!user(target) || target === actor) return { error: 'Ungültige Person.' };
    if (action === 'send') { if (blockedEither(actor, target)) return { error: 'Diese Person kann nicht kontaktiert werden.' }; if (friendship(actor, target)) return { error: 'Ihr seid bereits Freunde.' }; const incoming = requests().find(x => x.kind === 'friend' && x.from === target && x.to === actor); if (incoming) { friends().push({ id: crypto.randomUUID(), key: pair(actor, target), a: actor, b: target, createdAt: now() }); tables().friend_requests = requests().filter(x => x !== incoming); return { accepted: true }; } if (!requests().some(x => x.kind === 'friend' && x.from === actor && x.to === target)) requests().push({ id: crypto.randomUUID(), kind: 'friend', from: actor, to: target, createdAt: now() }); return { requested: true }; }
    const req = requests().find(x => x.kind === 'friend' && x.from === target && x.to === actor);
    if (action === 'accept' && req) { friends().push({ id: crypto.randomUUID(), key: pair(actor, target), a: actor, b: target, createdAt: now() }); tables().friend_requests = requests().filter(x => x !== req); return { accepted: true }; }
    if (action === 'decline' && req) { tables().friend_requests = requests().filter(x => x !== req); return { declined: true }; }
    if (action === 'cancel') { tables().friend_requests = requests().filter(x => !(x.kind === 'friend' && x.from === actor && x.to === target)); return { cancelled: true }; }
    if (action === 'remove' && friendship(actor, target)) { tables().friends = friends().filter(x => x.key !== pair(actor, target)); return { removed: true }; }
    return { error: 'Anfrage nicht gefunden.' };
  }
  function block(actor, target, enabled) {
    if (!user(target) || target === actor) return { error: 'Ungültige Person.' };
    if (enabled) { if (!isBlocked(actor, target)) blocks().push({ id: crypto.randomUUID(), userId: actor, targetId: target, createdAt: now() }); tables().friends = friends().filter(x => x.key !== pair(actor, target)); tables().friend_requests = requests().filter(x => !((x.from === actor && x.to === target) || (x.from === target && x.to === actor))); }
    else tables().blocked_users = blocks().filter(x => !(x.userId === actor && x.targetId === target));
    return { blocked: enabled };
  }
  function view(uid) {
    const fs = friends().filter(x => x.a === uid || x.b === uid).map(x => x.a === uid ? x.b : x.a);
    return { friends: fs, outgoing: requests().filter(x => x.from === uid).map(x => ({ id: x.id, kind: x.kind, to: x.to, createdAt: x.createdAt })), incoming: requests().filter(x => x.to === uid).map(x => ({ id: x.id, kind: x.kind, from: x.from, createdAt: x.createdAt })), blocked: blocks().filter(x => x.userId === uid).map(x => x.targetId) };
  }
  return { isBlocked, blockedEither, allowedDm, requestDm, createGroup, groupOp, friendOp, block, view, sameServer };
}
module.exports = { createSocial };
