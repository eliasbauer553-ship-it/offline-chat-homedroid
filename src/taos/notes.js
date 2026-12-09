'use strict';
// Notizen (/api/notes) und Todo-Listen (/api/todo) für die taOS-Apps – gleiche Antwortformate wie der Original-Server, lokal gespeichert.
// Nicht enthalten: Agenten als Mitglieder und Teilen mit anderen (dafür fehlt der KI-Server).
const crypto = require('node:crypto');
const nid = p => p + '_' + crypto.randomBytes(5).toString('hex');

module.exports = function registerNotes({ get, post, put, patch, del, fail, col, saveCol }) {
  const now = () => Date.now() / 1000;
  const members = (u, d) => [{ doc_id: d.id, member_type: 'user', member_id: u.id, standing_instruction: '', permission: 'editor', action: null, created_at: d.created_at }];
  const head = d => { const { entries, items, ...h } = d; return h; };

  // ---------------- Notizen
  const docs = u => col(u, 'notes-docs'), save = (u, l) => saveCol(u, 'notes-docs', l);
  const find = (u, id) => docs(u).find(d => d.id === id);
  const view = (u, d) => ({ ...head(d), entries: (d.entries || []).map(({ revs, ...e }) => e), members: members(u, d) });
  get('/api/notes', ({ user, q }) => docs(user).filter(d => q.include_archived === 'true' || !d.archived_at).sort((a, b) => b.updated_at - a.updated_at).map(head));
  post('/api/notes', ({ user }, b) => { const l = docs(user), t = now(), d = { id: nid('doc'), owner_user_id: user.id, kind: 'note', title: String(b.title || '').slice(0, 200), created_at: t, updated_at: t, archived_at: null, entries: [] }; l.push(d); save(user, l); return view(user, d); });
  get('/api/notes/:id', ({ user, params }) => { const d = find(user, params[0]); return d ? view(user, d) : fail(404, 'not found'); });
  patch('/api/notes/:id', ({ user, params }, b) => {
    const l = docs(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    if (typeof b.title === 'string') d.title = b.title.slice(0, 200);
    if (typeof b.archived === 'boolean') d.archived_at = b.archived ? now() : null;
    d.updated_at = now(); save(user, l); return view(user, d);
  });
  post('/api/notes/:id/entries', ({ user, params }, b) => {
    const l = docs(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    const t = now(), text = String(b.text == null ? '' : b.text).slice(0, 200000);
    const e = { id: nid('ent'), doc_id: d.id, text, done: false, author: user.id, created_at: t, revs: [{ rev_index: 0, editor_id: user.id, editor_type: 'user', op: 'create', created_at: t, snapshot: text }] };
    d.entries.push(e); d.updated_at = t; save(user, l); const { revs, ...out } = e; return out;
  });
  del('/api/notes/:id/entries/:eid', ({ user, params }) => { const l = docs(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found'); d.entries = d.entries.filter(e => e.id !== params[1]); d.updated_at = now(); save(user, l); return { ok: true }; });
  patch('/api/notes/:id/entries/:eid/text', ({ user, params }, b) => {
    const l = docs(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    const e = d.entries.find(x => x.id === params[1]); if (!e) return fail(404, 'entry not found');
    const text = String(b.text == null ? '' : b.text).slice(0, 200000), t = now();
    if (text !== e.text) { e.text = text; e.revs.push({ rev_index: e.revs.length, editor_id: user.id, editor_type: 'user', op: 'edit', created_at: t, snapshot: text }); if (e.revs.length > 100) e.revs.splice(1, e.revs.length - 100); e.revs.forEach((r, i) => { r.rev_index = i; }); }
    d.updated_at = t; save(user, l); const { revs, ...out } = e; return out;
  });
  get('/api/notes/:id/entries/:eid/history', ({ user, params }) => { const d = find(user, params[0]); if (!d) return fail(404, 'not found'); const e = d.entries.find(x => x.id === params[1]); return e ? e.revs.map(({ snapshot, ...r }) => r) : []; });
  get('/api/notes/:id/entries/:eid/at/:i', ({ user, params }) => {
    const d = find(user, params[0]); if (!d) return fail(404, 'not found'); const e = d.entries.find(x => x.id === params[1]); const r = e && e.revs[+params[2]]; if (!r) return fail(404, 'not found');
    const prev = e.revs[+params[2] - 1]; return { text: r.snapshot, diff: prev ? `-${prev.snapshot}\n+${r.snapshot}` : null };
  });
  get('/api/notes/:id/members', ({ user, params }) => { const d = find(user, params[0]); return d ? members(user, d) : fail(404, 'not found'); });
  post('/api/notes/:id/members', () => fail(400, 'Teilen ist in der Offline-Fassung nicht verfügbar.'));
  del('/api/notes/:id/members/:t/:m', () => ({ ok: true }));

  // ---------------- Todo-Listen
  const lists = u => col(u, 'todo-lists'), saveL = (u, l) => saveCol(u, 'todo-lists', l);
  const lview = d => ({ ...head(d), items: (d.items || []).slice().sort((a, b) => a.position - b.position) });
  const ts = v => { if (v == null) return undefined; if (v === '') return null; const t = Date.parse(v); return Number.isFinite(t) ? t / 1000 : NaN; };
  get('/api/todo', ({ user, q }) => lists(user).filter(d => q.include_archived === 'true' || !d.archived_at).sort((a, b) => b.updated_at - a.updated_at).map(head));
  post('/api/todo', ({ user }, b) => { const l = lists(user), t = now(), d = { id: nid('tl'), owner_user_id: user.id, title: String(b.title || '').slice(0, 200), created_at: t, updated_at: t, archived_at: null, items: [] }; l.push(d); saveL(user, l); return lview(d); });
  get('/api/todo/:id', ({ user, params }) => { const d = lists(user).find(x => x.id === params[0]); return d ? lview(d) : fail(404, 'not found'); });
  patch('/api/todo/:id', ({ user, params }, b) => {
    const l = lists(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    if (typeof b.title === 'string') d.title = b.title.slice(0, 200); if (typeof b.archived === 'boolean') d.archived_at = b.archived ? now() : null;
    d.updated_at = now(); saveL(user, l); return lview(d);
  });
  post('/api/todo/:id/items', ({ user, params }, b) => {
    const l = lists(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    const text = String(b.text || '').trim().slice(0, 1000); if (!text) return fail(400, 'Item text cannot be empty or whitespace-only');
    const due = ts(b.due_at), rem = ts(b.remind_at); if (Number.isNaN(due)) return fail(400, `invalid due_at: ${b.due_at}`); if (Number.isNaN(rem)) return fail(400, `invalid remind_at: ${b.remind_at}`);
    const t = now(), it = { id: nid('ti'), list_id: d.id, text, done: false, position: d.items.reduce((m, i) => Math.max(m, i.position), -1) + 1, due_at: due || null, remind_at: rem || null, author: user.id, created_at: t, updated_at: t };
    d.items.push(it); d.updated_at = t; saveL(user, l); return it;
  });
  put('/api/todo/:id/items/reorder', ({ user, params }, b) => {
    const l = lists(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    const items = Array.isArray(b.items) ? b.items : [], ids = new Set(items.map(i => i.id));
    if (ids.size !== d.items.length || !d.items.every(i => ids.has(i.id))) return fail(400, 'Reorder payload must include exactly every item in the list');
    if (new Set(items.map(i => i.position)).size !== items.length) return fail(400, 'Positions must be unique');
    items.forEach(r => { d.items.find(i => i.id === r.id).position = +r.position; }); saveL(user, l); return { ok: true };
  });
  patch('/api/todo/:id/items/:iid', ({ user, params }, b) => {
    const l = lists(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found');
    const it = d.items.find(i => i.id === params[1]); if (!it) return fail(404, 'item not found');
    const due = ts(b.due_at), rem = ts(b.remind_at); if (Number.isNaN(due)) return fail(400, `invalid due_at: ${b.due_at}`); if (Number.isNaN(rem)) return fail(400, `invalid remind_at: ${b.remind_at}`);
    if (typeof b.text === 'string') { const t = b.text.trim().slice(0, 1000); if (!t) return fail(400, 'Item text cannot be empty or whitespace-only'); it.text = t; }
    if (typeof b.done === 'boolean') it.done = b.done; if (due !== undefined) it.due_at = due; if (rem !== undefined) it.remind_at = rem;
    it.updated_at = d.updated_at = now(); saveL(user, l); return it;
  });
  del('/api/todo/:id/items/:iid', ({ user, params }) => { const l = lists(user), d = l.find(x => x.id === params[0]); if (!d) return fail(404, 'not found'); if (!d.items.some(i => i.id === params[1])) return fail(404, 'item not found'); d.items = d.items.filter(i => i.id !== params[1]); d.updated_at = now(); saveL(user, l); return { ok: true }; });
};
