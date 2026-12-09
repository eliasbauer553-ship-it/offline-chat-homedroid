'use strict';
const crypto = require('node:crypto');

function createMessageFeatures({ getDb, now = () => Date.now() }) {
  const db = () => getDb(); const t = () => db().tables;
  const clip = (v, n) => String(v || '').trim().slice(0, n);
  function draft(uid, roomId, text) {
    const text2 = String(text || '').slice(0, 8000), all = t().drafts;
    let x = all.find(d => d.userId === uid && d.roomId === roomId);
    if (!text2.trim()) { if (x) t().drafts = all.filter(d => d !== x); return null; }
    if (!x) { x = { id: crypto.randomUUID(), userId: uid, roomId, text: text2, updatedAt: now() }; all.push(x); } else { x.text = text2; x.updatedAt = now(); }
    return x;
  }
  const draftsFor = uid => t().drafts.filter(x => x.userId === uid);
  function touchThread(message) {
    if (!message.parentId) return null;
    const root = db().messages.find(m => m.id === message.parentId); if (!root) return null;
    let x = t().message_threads.find(q => q.rootId === root.id);
    if (!x) { x = { rootId: root.id, roomId: root.roomId, name: '', members: [root.userId], replyCount: 0, lastActivityAt: root.createdAt || now(), archivedAt: 0, createdAt: now() }; t().message_threads.push(x); }
    if (!x.members.includes(message.userId)) x.members.push(message.userId); x.replyCount++; x.lastActivityAt = now(); x.archivedAt = 0; return x;
  }
  function thread(uid, rootId, op, value) {
    const x = t().message_threads.find(q => q.rootId === rootId); if (!x || !x.members.includes(uid)) return { error: 'Thread nicht gefunden.' };
    if (op === 'name') { x.name = clip(value, 80); return { thread: x }; }
    if (op === 'archive') { x.archivedAt = now(); return { thread: x }; }
    return { error: 'Unbekannte Thread-Aktion.' };
  }
  function tickThreads() { const cutoff = now() - 7 * 864e5; let n = 0; for (const x of t().message_threads) if (!x.archivedAt && x.lastActivityAt < cutoff) { x.archivedAt = now(); n++; } return n; }
  function pollVote(p, uid, optionId) { if (p.closedAt || (p.endsAt && now() > p.endsAt)) return { error: 'Diese Umfrage ist beendet.' }; const o = p.options.find(x => x.id === optionId); if (!o) return { error: 'Option nicht gefunden.' }; const had = o.votes.includes(uid); if (!p.multi) for (const q of p.options) q.votes = q.votes.filter(id => id !== uid); else o.votes = o.votes.filter(id => id !== uid); if (!had) o.votes.push(uid); return { poll: p }; }
  function pollView(p, uid) { const voted = p.options.some(o => o.votes.includes(uid)), hidden = p.revealAfterVote && !voted && !p.closedAt; if (!hidden) return p; return { ...p, options: p.options.map(o => ({ id: o.id, label: o.label, votes: [] })), resultsHidden: true }; }
  function closePoll(p, uid) { if (p.userId !== uid) return { error: 'Nur die erstellende Person kann die Umfrage beenden.' }; if (!p.closedAt) p.closedAt = now(); return { poll: p }; }
  return { draft, draftsFor, touchThread, thread, tickThreads, pollVote, pollView, closePoll };
}
module.exports = { createMessageFeatures };
