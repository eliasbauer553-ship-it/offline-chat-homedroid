'use strict';
function createApprovalService({ now = () => Date.now(), ttl = 15 * 60e3 } = {}) {
  const pending = new Map();
  function add(action) { const id = require('node:crypto').randomUUID(); const item = { ...action, id, expires: now() + ttl, used: false }; pending.set(id, item); return item; }
  function take(id, userId) { const item = pending.get(String(id)); if (!item || item.used || item.userId !== userId || item.expires < now()) return null; item.used = true; pending.delete(item.id); return item; }
  function cancel(id, userId) { const item = pending.get(String(id)); if (!item || item.userId !== userId) return false; pending.delete(item.id); return true; }
  function prune() { for (const [id, item] of pending) if (item.expires < now()) pending.delete(id); }
  return { add, take, cancel, prune, pending };
}
module.exports = { createApprovalService };
