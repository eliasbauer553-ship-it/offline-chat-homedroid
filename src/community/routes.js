'use strict';
// Phase 3: HTTP-Endpunkte und WebSocket-Nachrichten für Community, Kanaltypen, Forum, Events und Stage.
// Alle Rechteprüfungen laufen über die Permission Engine; die Logik selbst steckt in community.js.
function createRoutes(ctx) {
  const { comm, PE, audit, bus, getDb, saveDb, send, readJson, broadcast, broadcastRooms, broadcastServers, toUser, rateOk, sendPushToRoom, publicUser, callUsers, canAccess } = ctx;
  const db = () => getDb();
  const roomFor = id => db().rooms.find(r => r.id === id);
  const svFor = id => db().servers.find(s => s.id === id);
  const log = (user, text, x = {}) => audit.append({ serverId: x.serverId, actorId: user.id, actorName: user.displayName, action: x.action || 'admin', targetType: x.targetType, targetId: x.targetId, text });
  const isMemberOrAdmin = (user, sv) => !!sv && (!!sv.members[user.id] || user.role === 'admin');
  const eventsOfRoom = rid => db().events.filter(e => e.roomId === rid).map(comm.eventView);
  const broadcastEvents = rid => broadcast({ type: 'events', roomId: rid, list: eventsOfRoom(rid) }, rid);

  function stageChanged(roomId) {
    const r = roomFor(roomId); if (!r || comm.typeOf(r) !== 'stage') return;
    broadcast({ type: 'stageState', ...comm.stageView(r, callUsers(roomId)) }, roomId);
  }

  // Zusätzliche Daten für die erste Nachricht nach dem Verbinden (type: 'init').
  function initExtras(uid) {
    const f = comm.forumFor(uid);
    const stages = db().rooms.filter(r => !r.dm && comm.typeOf(r) === 'stage' && PE.canRead(uid, r)).map(r => comm.stageView(r, callUsers(r.id))).filter(s => s.speakers.length || s.hands.length);
    return { forumPosts: f.posts, forumTags: f.tags, forumSubs: f.subs, eventReminders: comm.myReminders(uid), stages };
  }

  function startTimers() {
    return setInterval(() => {
      let touched;
      try { touched = comm.tickEvents(); } catch (e) { console.error('Events:', e.message); return; }
      if (touched.size) { saveDb(); for (const rid of touched) broadcastEvents(rid); }
    }, 20000);
  }

  // ------------------------------------------------------------------ HTTP
  const POSTS = new Set(['/api/community/update', '/api/community/onboard', '/api/community/boost', '/api/channels/move', '/api/channels/category', '/api/channels/follow', '/api/channels/publish', '/api/forum/post', '/api/forum/update', '/api/forum/tags']);

  function handle(req, res, u, user) {
    if (req.method === 'GET' && u.pathname === '/api/community/discover') { send(res, 200, comm.discover(user.id, u.searchParams.get('q'), u.searchParams.get('tag'))); return true; }
    if (req.method === 'GET' && u.pathname === '/api/community/image') {
      const img = comm.imageOf(u.searchParams.get('server') || '', u.searchParams.get('kind') === 'banner' ? 'banner' : 'icon', user.id);
      if (!img) { send(res, 404, { error: 'Kein Bild.' }); return true; }
      res.writeHead(200, { 'Content-Type': img.mime, 'Content-Length': img.buf.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': u.searchParams.get('v') ? 'private, max-age=31536000, immutable' : 'private, max-age=60' });
      res.end(img.buf); return true;
    }
    if (req.method !== 'POST' || !POSTS.has(u.pathname)) return false;
    readJson(req, res, b => {
      try { post(u.pathname, b, user, res); } catch (e) { console.error('Phase 3:', e); send(res, 500, { error: 'Interner Fehler.' }); }
    }, u.pathname === '/api/community/update' ? 300000 : 20000);
    return true;
  }

  function post(p, b, user, res) {
    const no = (m = 'Keine Berechtigung.') => send(res, 403, { error: m });
    const bad = (m, c = 400) => send(res, c, { error: m });

    // ---- Community
    if (p.startsWith('/api/community/')) {
      const sv = svFor(String(b.serverId || '')); if (!sv) return bad('Server nicht gefunden.', 404);
      if (p === '/api/community/update') {
        if (!isMemberOrAdmin(user, sv) || !PE.can(user.id, sv.id, 'MANAGE_SERVER')) return no();
        if ('onboarding' in b && !PE.can(user.id, sv.id, 'MANAGE_ROLES')) return no('Für das Onboarding brauchst du zusätzlich „Rollen verwalten“.');
        const r = comm.updateCommunity(sv, user.id, b); if (r.error) return bad(r.error);
        log(user, 'Community-Einstellungen geändert: ' + sv.name, { serverId: sv.id, action: 'community.update' });
        saveDb(); broadcastServers(); return send(res, 200, {});
      }
      if (!sv.members[user.id]) return no('Du bist kein Mitglied dieses Servers.');
      if (p === '/api/community/onboard') {
        const r = comm.completeOnboarding(sv, user.id, b); if (r.error) return bad(r.error);
        saveDb(); broadcastServers(); return send(res, 200, r);
      }
      if (p === '/api/community/boost') {
        const r = comm.boost(sv, user.id, !!b.on); if (r.error) return bad(r.error);
        log(user, (b.on ? 'Server geboostet: ' : 'Boost zurückgenommen: ') + sv.name, { serverId: sv.id, action: 'server.boost' });
        saveDb(); broadcastServers(); return send(res, 200, r);
      }
    }

    // ---- Kanäle ordnen, folgen, veröffentlichen
    if (p === '/api/channels/move') {
      const r = roomFor(String(b.roomId || '')), sv = r && svFor(r.serverId);
      if (!r || r.dm || !sv) return bad('Kanal nicht gefunden.', 404);
      if (!PE.can(user.id, sv.id, 'MANAGE_CHANNELS')) return no();
      comm.moveRoom(sv, r.id, b.dir === 'up' ? 'up' : 'down');
      saveDb(); broadcastRooms(); return send(res, 200, {});
    }
    if (p === '/api/channels/category') {
      const sv = svFor(String(b.serverId || '')); if (!sv) return bad('Server nicht gefunden.', 404);
      if (!sv.members[user.id] || !PE.can(user.id, sv.id, 'MANAGE_CHANNELS')) return no();
      const cat = String(b.category || '');
      if (b.action === 'move') { if (!comm.moveCategory(sv, cat, b.dir === 'up' ? 'up' : 'down')) return send(res, 200, {}); }
      else if (b.action === 'rename') { const r = comm.renameCategory(sv, cat, b.to); if (r.error) return bad(r.error); log(user, `Kategorie umbenannt: ${cat} → ${String(b.to).trim().slice(0, 24)}`, { serverId: sv.id, action: 'category.rename' }); }
      else return bad('Unbekannte Aktion.');
      saveDb(); broadcastServers(); return send(res, 200, {});
    }
    if (p === '/api/channels/follow') {
      const r = comm.follow(user.id, String(b.roomId || ''), String(b.targetRoomId || ''), !!b.off); if (r.error) return bad(r.error);
      const src = roomFor(b.roomId); log(user, (b.off ? 'Ankündigungen nicht mehr folgen: #' : 'Ankündigungen folgen: #') + src.name, { serverId: src.serverId, action: 'channel.follow', targetType: 'room', targetId: src.id });
      saveDb(); broadcastRooms(); return send(res, 200, {});
    }
    if (p === '/api/channels/publish') {
      const r = comm.publish(user.id, String(b.messageId || '')); if (r.error) return bad(r.error);
      const src = roomFor(r.message.roomId); log(user, `Ankündigung veröffentlicht in #${src.name} (${r.sent} Kanäle)`, { serverId: src.serverId, action: 'channel.publish', targetType: 'room', targetId: src.id });
      saveDb(); broadcast({ type: 'updateMessage', message: r.message }, r.message.roomId); return send(res, 200, { sent: r.sent });
    }

    // ---- Forum
    if (p === '/api/forum/post') {
      const r = roomFor(String(b.roomId || ''));
      if (!r || r.dm || comm.typeOf(r) !== 'forum' || !canAccess(user.id, r.id)) return bad('Forum nicht gefunden.', 404);
      if (user.muted) return no('Du wurdest stummgeschaltet.');
      const cs = PE.canSend(user.id, r); if (!cs.ok) return no(cs.reason);
      const g = comm.gate(user.id, r); if (g) return no(g);
      if (!rateOk(user.id + ':forum', 6)) return bad('Zu viele Beiträge in kurzer Zeit.', 429);
      const out = comm.createPost(user.id, r, b); if (out.error) return bad(out.error);
      saveDb();
      broadcast({ type: 'message', message: { ...out.message, author: publicUser(user) } }, r.id);
      broadcast({ type: 'forumPost', post: comm.postView(out.post) }, r.id);
      toUser(user.id, { type: 'forumSubs', subs: comm.mySubs(user.id) });
      bus.emit('message.created', { message: out.message });
      try { sendPushToRoom({ ...out.message, text: `${out.post.title}: ${out.message.text}` }, user); } catch {}
      return send(res, 200, { post: comm.postView(out.post) });
    }
    if (p === '/api/forum/update') {
      const out = comm.updatePost(user.id, String(b.postId || ''), String(b.action || ''), b); if (out.error) return bad(out.error, out.status || 400);
      const pid = String(b.postId || ''), oldPost = db().tables.forum_posts.find(x => x.id === pid);
      if (out.subs) { saveDb(); toUser(user.id, { type: 'forumSubs', subs: comm.mySubs(user.id) }); return send(res, 200, {}); }
      if (out.deleted) {
        const r = roomFor(out.roomId);
        if (r) log(user, `Forenbeitrag gelöscht in #${r.name}`, { serverId: r.serverId, action: 'forum.delete' });
        saveDb();
        broadcast({ type: 'deleteMessages', ids: out.messageIds, roomId: out.roomId }, out.roomId);
        broadcast({ type: 'forumPostDelete', postIds: out.gone, roomId: out.roomId }, out.roomId);
        for (const id of out.messageIds) bus.emit('message.deleted', { messageId: id, roomId: out.roomId, by: user.id });
        return send(res, 200, {});
      }
      saveDb(); broadcast({ type: 'forumPost', post: out.post }, out.post.roomId);
      if (oldPost && ['pin', 'unpin', 'lock', 'unlock'].includes(b.action)) { const r = roomFor(out.post.roomId); log(user, `Forenbeitrag ${b.action}: ${out.post.title.slice(0, 60)}`, { serverId: r.serverId, action: 'forum.' + b.action }); }
      return send(res, 200, { post: out.post });
    }
    if (p === '/api/forum/tags') {
      const r = roomFor(String(b.roomId || '')); if (!r || r.dm) return bad('Forum nicht gefunden.', 404);
      const out = comm.setForumTags(user.id, r, b.tags); if (out.error) return bad(out.error, out.status || 400);
      log(user, `Forum-Tags geändert: #${r.name}`, { serverId: r.serverId, action: 'forum.tags', targetType: 'room', targetId: r.id });
      saveDb(); broadcast({ type: 'forumTags', roomId: r.id, tags: out.tags }, r.id);
      broadcast({ type: 'forumPosts', roomId: r.id, posts: comm.postsOf(r.id).map(comm.postView) }, r.id);
      return send(res, 200, { tags: out.tags });
    }
    return bad('Unbekannt.', 404);
  }

  // ------------------------------------------------------------------ WebSocket (true = behandelt)
  function wsHandle(ws, me, b) {
    const notice = text => { try { ws.send(JSON.stringify({ type: 'notice', text })); } catch {} };
    switch (b.type) {
      case 'event': {
        const r = roomFor(b.roomId);
        if (!r || !canAccess(me.id, r.id) || me.muted) return true;
        const g = comm.gate(me.id, r); if (g) { notice(g); return true; }
        const out = comm.createEvent(me.id, r, b); if (out.error) { notice(out.error); return true; }
        saveDb(); broadcastEvents(r.id); toUser(me.id, { type: 'eventReminders', list: comm.myReminders(me.id) }); return true;
      }
      case 'eventUpdate': {
        const ev = db().events.find(x => x.id === b.id);
        if (!ev || !canAccess(me.id, ev.roomId) || me.muted) return true;
        const out = comm.updateEvent(me.id, ev, b); if (out.error) { notice(out.error); return true; }
        saveDb(); broadcastEvents(ev.roomId); return true;
      }
      case 'eventDelete': {
        const ev = db().events.find(x => x.id === b.id);
        if (!ev || !canAccess(me.id, ev.roomId)) return true;
        const r = roomFor(ev.roomId);
        if (ev.by !== me.id && !(r && !r.dm && PE.can(me.id, r.serverId, 'MANAGE_EVENTS', r.id))) return true;
        comm.dropEvent(ev); saveDb(); broadcastEvents(ev.roomId);
        for (const w of ctx.sockets) if (w.readyState === 1) w.send(JSON.stringify({ type: 'eventReminders', list: comm.myReminders(w.userId) }));
        return true;
      }
      case 'eventRsvp': {
        const ev = db().events.find(x => x.id === b.id);
        if (!ev || !canAccess(me.id, ev.roomId)) return true;
        comm.setRsvp(me.id, ev, ['going', 'interested'].includes(b.status) ? b.status : 'none', Array.isArray(b.reminders) ? b.reminders : undefined);
        bus.emit('event.rsvp', { eventId: ev.id, userId: me.id, status: b.status });
        saveDb(); broadcastEvents(ev.roomId); toUser(me.id, { type: 'eventReminders', list: comm.myReminders(me.id) }); return true;
      }
      case 'stage': {
        const r = roomFor(b.roomId); if (!r || !canAccess(me.id, r.id)) return true;
        const out = comm.stageOp(me.id, r, String(b.op || ''), String(b.target || ''), callUsers(r.id));
        if (out.error) { notice(out.error); return true; }
        stageChanged(r.id); return true;
      }
      default: return false;
    }
  }

  return { handle, wsHandle, initExtras, startTimers, stageChanged, broadcastEvents };
}
module.exports = { createRoutes };
