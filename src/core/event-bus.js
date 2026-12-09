'use strict';
// Zentraler Event-Bus (Plan 6.1). Reines JS, keine Abhängigkeiten.
// Muster: exakter Name ("message.created"), Präfix ("message.*") oder "*" für alles.
// Handler-Fehler werden abgefangen und brechen nie den Auslöser ab.
const KNOWN = [
  'message.created', 'message.updated', 'message.deleted',
  'member.joined', 'member.left', 'voice.joined', 'voice.left',
  'user.status.changed', 'moderation.banned', 'moderation.warned',
  'role.created', 'role.updated', 'role.deleted', 'role.assigned',
  'channel.created', 'channel.updated', 'channel.deleted', 'channel.overrides.updated',
  'server.created', 'server.updated', 'server.deleted',
  'bot.interaction', 'event.created', 'event.rsvp', 'forum.post.created', 'forum.post.updated', 'community.updated', 'server.boosted', 'stage.updated', 'audit.appended', 'schema.migrated'
];

function createEventBus({ historySize = 100, onError } = {}) {
  const handlers = new Map(); // Muster -> Set(fn)
  const history = [];
  const fail = onError || ((e, type) => console.error('[event-bus]', type, e && e.message));

  function matches(pattern, type) {
    if (pattern === '*' || pattern === type) return true;
    return pattern.endsWith('.*') && type.startsWith(pattern.slice(0, -1));
  }
  function on(pattern, fn) {
    if (typeof fn !== 'function') throw new TypeError('Handler muss eine Funktion sein.');
    if (!handlers.has(pattern)) handlers.set(pattern, new Set());
    handlers.get(pattern).add(fn);
    return () => off(pattern, fn);
  }
  function once(pattern, fn) {
    const un = on(pattern, (p, t) => { un(); return fn(p, t); });
    return un;
  }
  function off(pattern, fn) {
    const s = handlers.get(pattern);
    if (!s) return;
    s.delete(fn);
    if (!s.size) handlers.delete(pattern);
  }
  function emit(type, payload = {}) {
    const ev = { type, at: Date.now() };
    history.push(ev);
    if (history.length > historySize) history.shift();
    for (const [pattern, set] of [...handlers]) {
      if (!matches(pattern, type)) continue;
      for (const fn of [...set]) {
        try {
          const r = fn(payload, type);
          if (r && typeof r.catch === 'function') r.catch(e => fail(e, type));
        } catch (e) { fail(e, type); }
      }
    }
    return ev;
  }
  return { on, once, off, emit, history: () => history.slice(), listenerCount: () => [...handlers.values()].reduce((n, s) => n + s.size, 0), KNOWN };
}
module.exports = { createEventBus, KNOWN };
