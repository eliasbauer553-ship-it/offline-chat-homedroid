'use strict';
// Phase 3 – Oberfläche (Teil 1): Kanaltypen, Seitenleiste, Forum, Medienkanal, Stage, Ankündigungen.
// Läuft nach app.js/extras.js und erweitert deren globale Funktionen (renderRooms, renderMessages, openThread, addChannel …).
(function () {
  const CM = window.CM = { posts: [], tags: [], subs: new Set(), stage: {}, calls: {}, rem: [], fst: { q: '', tag: '', sort: '', res: 'all' } };
  Object.assign(P, {
    forum: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>',
    megaphone: '<path d="m3 11 15-6v14L3 13z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
    speaker: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    stage: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V12M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.7-2.3L3 14a1.5 1.5 0 0 1 2.4-1.8L8 15"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    chev: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>', downc: '<path d="m6 9 6 6 6-6"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    hashi: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>', lockc: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6"/><path d="M20 4v14h-6"/>'
  });
  const ic = (n, s = 16) => I(n, s);
  const TYPES = {
    text: { label: 'Textkanal', icon: 'hashi', desc: 'Nachrichten, Bilder, Dateien und Threads' },
    announcement: { label: 'Ankündigungen', icon: 'megaphone', desc: 'Nur die Moderation schreibt; Beiträge lassen sich in andere Kanäle veröffentlichen' },
    forum: { label: 'Forum', icon: 'forum', desc: 'Jedes Thema ist ein eigener Beitrag mit Tags und Antworten' },
    media: { label: 'Medien', icon: 'image', desc: 'Galerie für Bilder und Videos, Kommentare unter jedem Beitrag' },
    voice: { label: 'Sprachkanal', icon: 'speaker', desc: 'Sprach-/Videoanruf, der jederzeit offen ist' },
    stage: { label: 'Stage', icon: 'stage', desc: 'Wenige sprechen, viele hören zu; Handzeichen und Sprecher einladen' }
  };
  const rtype = r => (r && TYPES[r.type] ? r.type : 'text');
  const isVoiceT = t => t === 'voice' || t === 'stage';
  const curRoom = () => rooms.find(r => r.id === activeRoom);
  const srvOf = r => r && servers.find(s => s.id === r.serverId);
  const catKey = r => r.category || (isVoiceT(rtype(r)) ? 'SPRACHKANÄLE' : 'TEXTKANÄLE');
  const after = fn => setTimeout(fn, 0);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ago = t => { const s = Math.max(1, Math.round((Date.now() - t) / 1000)); if (s < 60) return 'gerade eben'; if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`; if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`; return `vor ${Math.floor(s / 86400)} Tg.`; };
  const uOf = id => users.find(u => u.id === id) || { id, displayName: 'Jemand', color: '#6478d0' };
  const roomIcon = r => { const t = rtype(r); if (t === 'text') return r.private ? I('lock', 15) : '#'; return ic(TYPES[t].icon, 15); };
  window.CMX = { TYPES, rtype, isVoiceT, curRoom, srvOf, catKey, after, el, ago, uOf, ic };

  // ------------------------------------------------------------ Ereignisse vom Server
  const upsertPost = p => { const i = CM.posts.findIndex(x => x.id === p.id); if (i >= 0) CM.posts[i] = p; else CM.posts.push(p); };
  const prevEx = window.extrasEvent;
  window.extrasEvent = function (d) {
    const t = d.type;
    if (t === 'init') {
      CM.posts = d.forumPosts || []; CM.tags = d.forumTags || []; CM.subs = new Set(d.forumSubs || []); CM.rem = d.eventReminders || []; CM.stage = {};
      (d.stages || []).forEach(s => { CM.stage[s.roomId] = s; });
    } else if (t === 'forumPost') { upsertPost(d.post); after(refreshForum); return true; }
    else if (t === 'forumPosts') { CM.posts = CM.posts.filter(p => p.roomId !== d.roomId).concat(d.posts); after(refreshForum); return true; }
    else if (t === 'forumPostDelete') { CM.posts = CM.posts.filter(p => !d.postIds.includes(p.id)); if (currentThread && !CM.posts.some(p => p.messageId === currentThread) && curRoom() && rtype(curRoom()) === 'forum') { currentThread = null; $('#thread-banner').classList.add('hidden'); } after(() => renderMessages()); return true; }
    else if (t === 'forumTags') { CM.tags = CM.tags.filter(x => x.roomId !== d.roomId).concat(d.tags); after(refreshForum); return true; }
    else if (t === 'forumSubs') { CM.subs = new Set(d.subs || []); after(refreshForum); return true; }
    else if (t === 'forumReply') { if (!(document.hidden === false && curRoom() && curRoom().id === d.roomId && currentThread && CM.posts.find(p => p.id === d.postId && p.messageId === currentThread))) toast(`${d.by} hat im Beitrag „${d.title}“ geantwortet`); return true; }
    else if (t === 'stageState') { CM.stage[d.roomId] = d; after(() => { renderBar(); syncMic(); renderRooms(); }); return true; }
    else if (t === 'callState') { CM.calls[d.roomId] = d.users || []; after(() => { renderRooms(); renderBar(); }); }
    if (window.CMX.event && window.CMX.event(d)) return true;
    return prevEx ? prevEx(d) : false;
  };

  // ------------------------------------------------------------ Stage: Mikrofon nur für Sprecher (clientseitig)
  const canMuteHere = r => { const sv = srvOf(r); return hasP(sv, 'MUTE_MEMBERS'); };
  const speaksOnStage = r => { const st = CM.stage[r.id]; return !!(st && st.speakers.includes(me.id)) || canMuteHere(r); };
  window.stageJoinMuted = rid => { const r = rooms.find(x => x.id === rid); return !!r && rtype(r) === 'stage' && !speaksOnStage(r); };
  function syncMic() {
    const cc = window.callControl; if (!cc) return;
    const rid = cc.roomId(); if (!rid) return;
    const r = rooms.find(x => x.id === rid);
    cc.setLocked(!!r && rtype(r) === 'stage' && !speaksOnStage(r));
  }

  // ------------------------------------------------------------ Seitenleiste
  const closedSet = () => { try { return new Set(JSON.parse(ls.get('cm-closed') || '[]')); } catch { return new Set(); } };
  function toggleCat(key) { const s = closedSet(); s.has(key) ? s.delete(key) : s.add(key); ls.set('cm-closed', JSON.stringify([...s])); renderRooms(); }
  function roomRow(r) {
    const n = r.id === activeRoom ? 0 : unreadCount(r.id), row = el('div', 'room-item' + (r.id === activeRoom ? ' active' : '') + (n ? ' unread' : ''));
    row.innerHTML = `<span class="hash">${roomIcon(r)}</span><span class="room-name">${esc(r.name)}</span>${n ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : ''}`;
    row.onclick = () => { selectRoom(r.id); if (isVoiceT(rtype(r)) && !(CM.calls[r.id] || []).includes(me.id)) setTimeout(() => document.getElementById('call-btn')?.click(), 80); };
    return row;
  }
  function renderRoomsCm() {
    const list = $('#room-list'), dml = $('#dm-list'), sv = curServer(), mine = rooms.filter(r => !isDm(r) && r.serverId === activeServer);
    list.innerHTML = ''; dml.innerHTML = '';
    rooms.forEach(r => { if (isDm(r)) dml.append(roomItem(r, dmName(r), '@')); });
    const groups = new Map();
    for (const r of mine.slice().sort((a, b) => (a.position || 0) - (b.position || 0))) { const k = catKey(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    const order = (sv && sv.categoryOrder) || [], idx = k => { const i = order.indexOf(k); return i < 0 ? 1e9 : i; };
    const closed = closedSet(), canMg = hasP(sv, 'MANAGE_CHANNELS');
    for (const key of [...groups.keys()].sort((a, b) => idx(a) - idx(b))) {
      const ck = activeServer + '|' + key, isClosed = closed.has(ck), head = el('div', 'side-label cm-cat' + (isClosed ? ' closed' : ''));
      head.innerHTML = `<span class="cm-chev">${ic('chev', 12)}</span><span class="cm-cname">${esc(key)}</span>${canMg ? `<button type="button" title="Kanal in dieser Kategorie erstellen" data-add>${ic('plus', 14)}</button>` : ''}`;
      head.onclick = e => { if (e.target.closest('[data-add]')) { addChannel(key); return; } toggleCat(ck); };
      list.append(head);
      for (const r of groups.get(key)) {
        if (isClosed && r.id !== activeRoom) continue;
        list.append(roomRow(r));
        if (isVoiceT(rtype(r)) && (CM.calls[r.id] || []).length) {
          const box = el('div', 'cm-voice-users'), st = CM.stage[r.id];
          for (const id of CM.calls[r.id]) { const u = uOf(id); box.append(el('span', '', `<i></i>${esc(u.displayName)}${st && st.speakers.includes(id) ? ' ' + ic('speaker', 12) : ''}`)); }
          list.append(box);
        }
      }
    }
    if (canMg) { const b = el('button', 'add-channel', ic('plus', 14) + ' Kanal hinzufügen'); b.type = 'button'; b.onclick = () => addChannel(); list.append(b); }
    renderRail();
    const hs = document.querySelector('.workspace-head strong'), hm = document.querySelector('.workspace-head small');
    if (hs) { hs.textContent = sv ? sv.name : 'Direktnachrichten'; hm.textContent = sv ? `${Object.keys(sv.members).length} Mitglieder${sv.community && sv.community.level ? ' · Boost-Stufe ' + sv.community.level : ''} · Einstellungen` : 'Privat'; }
    const r = rooms.find(x => x.id === activeRoom) || rooms[0];
    if (r) {
      const d = isDm(r), t = rtype(r), sym = document.querySelector('.channel-symbol');
      $('#channel-name').textContent = d ? dmName(r) : r.name;
      $('#channel-desc').textContent = d ? 'Direktnachricht' : ((r.description || TYPES[t].label) + (r.slow ? ` · Langsamer Modus ${r.slow}s` : '') + (r.readOnly ? ' · schreibgeschützt' : '') + (r.userLimit ? ` · max. ${r.userLimit} Personen` : ''));
      if (sym) sym.innerHTML = d ? '@' : (t === 'text' ? '#' : ic(TYPES[t].icon, 20));
      $('#message-input').placeholder = d ? 'Nachricht an @' + dmName(r) : (currentThread ? 'Antworten …' : 'Nachricht an #' + r.name);
      $('#manage-room').classList.toggle('hidden', !canManageRoom(r));
    }
    const tot = rooms.reduce((n, x) => n + (x.id === activeRoom ? 0 : unreadCount(x.id)), 0);
    document.title = (tot ? `(${tot}) ` : '') + 'Offline Chat';
  }
  renderRooms = renderRoomsCm;

  // Server-Symbole in der linken Leiste
  const _rr = renderRail;
  renderRail = function () {
    _rr();
    const btns = [...document.querySelectorAll('#rail-rooms .rail-btn.srv')];
    servers.forEach((sv, i) => { const b = btns[i], c = sv.community; if (!b || !c || !c.hasIcon) return; b.classList.add('cm-img'); b.style.backgroundImage = `url(/api/community/image?server=${encodeURIComponent(sv.id)}&kind=icon&v=${c.iconV})`; b.textContent = ''; });
  };

  // ------------------------------------------------------------ Kanal erstellen
  addChannel = function (category) {
    const sv = curServer(); if (!sv) return;
    const cats = [...new Set(rooms.filter(r => r.serverId === sv.id).map(catKey))];
    openModal('Neuen Kanal erstellen', `<form class="cm-sec"><div id="cm-types">${Object.entries(TYPES).map(([k, t], i) => `<label class="check detail-card"><input type="radio" name="type" value="${k}" ${i === 0 ? 'checked' : ''}> <span>${ic(t.icon, 18)} <b>${esc(t.label)}</b><br><small class="muted">${esc(t.desc)}</small></span></label>`).join('')}</div>
      <label>Kanalname<input name="name" required minlength="2" maxlength="32" placeholder="z. B. ideen"></label>
      <label>Beschreibung<input name="description" maxlength="120"></label>
      <label>Kategorie<input name="category" list="cm-cats" maxlength="24" value="${esc(category || '')}" placeholder="leer = Standard"><datalist id="cm-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label id="cm-lim" style="display:none">Höchstens so viele Personen (0 = bis 8)<input name="limit" type="number" min="0" max="8" value="0"></label>
      <label class="check" id="cm-rt" style="display:none"><input type="checkbox" name="reqtag"> Beiträge brauchen mindestens einen Tag</label>
      <div class="modal-actions"><button class="primary">Erstellen</button></div></form>`,
    async e => {
      const f = e.target, type = f.type.value;
      const d = await postJ('/api/rooms', { serverId: sv.id, name: f.name.value, description: f.description.value, category: f.category.value, type, userLimit: f.limit.value, forum: { requireTag: f.reqtag.checked } });
      setTimeout(() => selectRoom(d.room.id), 350);
    });
    const sync = () => { const t = document.querySelector('#cm-types input:checked').value; $('#cm-lim').style.display = isVoiceT(t) ? '' : 'none'; $('#cm-rt').style.display = t === 'forum' ? '' : 'none'; };
    document.querySelectorAll('#cm-types input').forEach(i => i.onchange = sync); sync();
  };

  // ------------------------------------------------------------ Kanal verwalten
  function openRoomSettings() {
    const r = curRoom(); if (!r || r.dm) return;
    const sv = srvOf(r), t = rtype(r), vo = isVoiceT(t), f = r.forum || {};
    const swap = ['text', 'announcement'].includes(t);
    openModal('Kanal verwalten', `<form class="cm-sec"><label>Name<input name="name" required minlength="2" maxlength="32" value="${esc(r.name)}"></label>
      <label>Thema<input name="description" maxlength="120" value="${esc(r.description || '')}"></label>
      <label>Kategorie<input name="category" maxlength="24" placeholder="z. B. Schule, Freizeit" value="${esc(r.category || '')}"></label>
      ${swap ? `<label>Typ<select name="type"><option value="text" ${t === 'text' ? 'selected' : ''}>Textkanal</option><option value="announcement" ${t === 'announcement' ? 'selected' : ''}>Ankündigungen</option></select></label>` : `<p class="tiny muted">Typ: ${esc(TYPES[t].label)} (lässt sich nicht ändern)</p>`}
      ${vo ? '' : `<label>Langsamer Modus (Sekunden, 0 = aus)<input name="slow" type="number" min="0" max="3600" value="${r.slow || 0}"></label><label class="check"><input type="checkbox" name="ro" ${r.readOnly ? 'checked' : ''}> Schreibgeschützt (nur Moderation darf schreiben)</label>`}
      ${vo ? `<label>Höchstens so viele Personen (0 = bis 8)<input name="limit" type="number" min="0" max="8" value="${r.userLimit || 0}"></label>` : ''}
      ${t === 'forum' ? `<label class="check"><input type="checkbox" name="reqtag" ${f.requireTag ? 'checked' : ''}> Beiträge brauchen mindestens einen Tag</label><label>Richtlinien (oben im Forum sichtbar)<textarea name="guide" maxlength="400">${esc(f.guidelines || '')}</textarea></label><label>Standard-Sortierung<select name="fsort">${[['activity', 'Letzte Aktivität'], ['new', 'Neueste zuerst'], ['replies', 'Meiste Antworten']].map(([v, l]) => `<option value="${v}" ${(f.sort || 'activity') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <label class="check"><input type="checkbox" name="priv" ${r.private ? 'checked' : ''}> Privater Kanal (nur ausgewählte Mitglieder)</label>
      <div class="member-pick">${users.filter(u => sv && sv.members[u.id]).map(u => `<label class="check"><input type="checkbox" name="mem" value="${esc(u.id)}" ${(r.members || []).includes(u.id) || u.id === me.id ? 'checked' : ''}> ${esc(u.displayName)}</label>`).join('')}</div>
      ${t === 'announcement' ? `<h3 class="mini-h">Follower: Kanäle, in die du Ankündigungen veröffentlichen kannst</h3><div id="cm-fol">${(r.followers || []).map(x => `<div class="detail-card row"><span class="grow">${esc(x.label)}</span><button type="button" class="mini-btn" data-unfol="${esc(x.roomId)}">Entfernen</button></div>`).join('') || '<p class="muted tiny">Noch keine Follower.</p>'}</div><div class="row"><select id="cm-fsel" class="grow">${rooms.filter(x => !x.dm && rtype(x) === 'text' && hasP(srvOf(x), 'MANAGE_CHANNELS') && x.id !== r.id).map(x => `<option value="${esc(x.id)}">#${esc(x.name)} · ${esc(srvOf(x).name)}</option>`).join('')}</select><button type="button" class="mini-btn" id="cm-fadd">Hinzufügen</button></div>` : ''}
      <div class="modal-actions"><button type="button" class="secondary" data-mv="up" title="Im Kanalbaum nach oben">${ic('up', 14)}</button><button type="button" class="secondary" data-mv="down" title="Im Kanalbaum nach unten">${ic('downc', 14)}</button>${t === 'forum' ? '<button type="button" class="secondary" id="cm-tags">Tags …</button>' : ''}<button type="button" class="secondary danger-text" id="del-room">Kanal löschen</button>${hasP(sv, 'MANAGE_ROLES') ? '<button type="button" class="secondary" id="room-perms">Kanalrechte …</button>' : ''}<button class="primary">Speichern</button></div></form>`,
    async e => {
      const x = e.target, b = { roomId: r.id, name: x.name.value, description: x.description.value, category: x.category.value, slow: x.slow ? x.slow.value : 0, private: x.priv.checked, readOnly: x.ro ? x.ro.checked : false, members: [...x.querySelectorAll('[name=mem]:checked')].map(i => i.value) };
      if (x.type) b.type = x.type.value;
      if (x.limit) b.userLimit = x.limit.value;
      if (t === 'forum') b.forum = { requireTag: x.reqtag.checked, guidelines: x.guide.value, sort: x.fsort.value };
      await postJ('/api/rooms/update', b);
    });
    const B = $('#modal-body'), mv = d => postJ('/api/channels/move', { roomId: r.id, dir: d }).then(() => toast('Verschoben.')).catch(e => toast(e.message));
    B.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => mv(b.dataset.mv));
    $('#room-perms')?.addEventListener('click', () => openOverrides(r));
    $('#cm-tags')?.addEventListener('click', () => openForumTags(r));
    $('#cm-fadd')?.addEventListener('click', () => { const v = $('#cm-fsel').value; if (v) postJ('/api/channels/follow', { roomId: r.id, targetRoomId: v }).then(() => { toast('Kanal folgt jetzt.'); closeModal(); }).catch(e => toast(e.message)); });
    B.querySelectorAll('[data-unfol]').forEach(b => b.onclick = () => postJ('/api/channels/follow', { roomId: r.id, targetRoomId: b.dataset.unfol, off: true }).then(() => { toast('Entfernt.'); closeModal(); }).catch(e => toast(e.message)));
    $('#del-room').onclick = async () => { closeModal(); if (await ask('Kanal und alle Nachrichten löschen?', 'Löschen')) { try { await postJ('/api/rooms/delete', { roomId: r.id }); } catch (e) { toast(e.message); } } };
  }
  $('#manage-room').onclick = openRoomSettings;

  // ------------------------------------------------------------ Hinweisleiste (Stage, Ankündigungen, Regeln)
  function ensureBar() { let b = $('#cm-bar'); if (!b) { b = el('div', 'cm-bar'); b.id = 'cm-bar'; msgList.parentNode.insertBefore(b, msgList); } return b; }
  function renderBar() {
    const bar = ensureBar(), r = curRoom(), sv = srvOf(r), comp = $('#composer');
    bar.className = 'cm-bar'; bar.innerHTML = ''; let hideComposer = false;
    if (r && !r.dm) {
      const t = rtype(r), pend = sv && sv.community && sv.community.pending;
      if (t === 'announcement' && !hasP(sv, 'MANAGE_MESSAGES')) { hideComposer = true; bar.classList.add('show'); bar.innerHTML = `${ic('megaphone', 18)}<span class="grow">Hier schreibt nur die Moderation.</span>`; }
      if (pend && pend.rules) { hideComposer = true; bar.classList.add('show', 'warn'); bar.innerHTML = `${ic('flag', 18)}<span class="grow">Akzeptiere die Serverregeln, um schreiben zu können.</span><button type="button" class="primary" id="cm-rules">Regeln lesen</button>`; $('#cm-rules').onclick = () => window.CMX.runOnboarding && window.CMX.runOnboarding(sv); }
      if (t === 'stage') renderStage(bar, r);
      if (currentThread && t === 'forum') { const p = CM.posts.find(x => x.messageId === currentThread); if (p && p.locked && !hasP(sv, 'MANAGE_MESSAGES')) { hideComposer = true; bar.classList.add('show'); bar.innerHTML = `${ic('lockc', 18)}<span class="grow">Dieser Beitrag ist gesperrt.</span>`; } }
      if (!currentThread && (t === 'forum' || t === 'media')) hideComposer = true;
    }
    if (comp) comp.classList.toggle('cm-off', hideComposer);
  }
  function renderStage(bar, r) {
    const st = CM.stage[r.id] || { speakers: [], hands: [] }, inCall = CM.calls[r.id] || [], mine = inCall.includes(me.id), mod = canMuteHere(r), spk = speaksOnStage(r);
    bar.classList.add('show', 'cm-stage');
    const chip = (id, extra = '', cls = '') => { const u = uOf(id); return `<span class="cm-chip ${cls}">${av(u)}${esc(u.displayName)}${extra}</span>`; };
    const speakers = inCall.filter(id => st.speakers.includes(id));
    bar.innerHTML = `<div class="cm-stage-row"><b>${ic('stage', 16)} Stage</b><span class="muted">${inCall.length ? `${speakers.length} sprechen · ${inCall.length - speakers.length} hören zu` : 'Noch niemand auf der Bühne'}</span><span class="grow"></span>
      ${mine ? (spk ? (mod ? '' : '<button type="button" class="mini-btn" data-st="demote" data-t="' + esc(me.id) + '">Zuhörer werden</button>') : `<button type="button" class="mini-btn" data-st="hand">${ic('hand', 14)} ${st.hands.includes(me.id) ? 'Hand senken' : 'Hand heben'}</button>`) + '<span class="muted tiny">Anruf-Fenster: Symbol oben rechts</span>' : '<button type="button" class="primary" id="cm-stjoin">Stage beitreten</button>'}</div>
      ${speakers.length ? `<div class="cm-stage-row"><span class="tiny muted">Sprecher</span>${speakers.map(id => chip(id, mod && id !== me.id && !canMuteFor(id) ? ` <button type="button" class="mini-btn" data-st="demote" data-t="${esc(id)}">Zurückstufen</button>` : '')).join('')}</div>` : ''}
      ${st.hands.length ? `<div class="cm-stage-row"><span class="tiny muted">Handzeichen</span>${st.hands.map(id => chip(id, mod ? ` <button type="button" class="mini-btn" data-st="invite" data-t="${esc(id)}">Sprechen lassen</button><button type="button" class="mini-btn" data-st="lower" data-t="${esc(id)}">Ablehnen</button>` : '', 'hand')).join('')}</div>` : ''}`;
    bar.querySelectorAll('[data-st]').forEach(b => b.onclick = () => emit({ type: 'stage', roomId: r.id, op: b.dataset.st, target: b.dataset.t || '' }));
    $('#cm-stjoin')?.addEventListener('click', () => document.getElementById('call-btn')?.click());
  }
  const canMuteFor = id => { const r = curRoom(), sv = srvOf(r); return !!sv && (sv.ownerId === id || users.find(u => u.id === id)?.role === 'admin'); };

  // ------------------------------------------------------------ Nachrichtenliste je Kanaltyp
  const _rm = renderMessages;
  renderMessages = function (scroll) {
    const r = curRoom(), t = r && !r.dm ? rtype(r) : 'text';
    renderBar();
    if (!currentThread && t === 'forum') { renderForum(); return; }
    if (!currentThread && t === 'media') { renderMedia(); return; }
    _rm(scroll);
    if (t === 'announcement') addPublishButtons(r);
  };
  function addPublishButtons(r) {
    const sv = srvOf(r); if (!hasP(sv, 'MANAGE_MESSAGES') || !(r.followers || []).length) return;
    msgList.querySelectorAll('.message[data-id]').forEach(node => {
      const m = messages.find(x => x.id === node.dataset.id), acts = node.querySelector('.message-actions'); if (!m || m.userId === 'system' || !acts) return;
      const b = el('button', 'mini-btn cm-msgpub', `${ic('megaphone', 14)} ${m.published ? 'Veröffentlicht' : 'Veröffentlichen'}`); b.type = 'button'; b.disabled = !!m.published;
      b.onclick = () => postJ('/api/channels/publish', { messageId: m.id }).then(d => toast(`In ${d.sent} Kanälen veröffentlicht.`)).catch(e => toast(e.message));
      acts.append(b);
    });
  }
  function refreshForum() { const r = curRoom(); if (!r || rtype(r) !== 'forum') return; if (currentThread) { forumBanner(currentThread); renderBar(); } else renderForum(); }

  // ------------------------------------------------------------ Forum
  const postsOfRoom = rid => CM.posts.filter(p => p.roomId === rid);
  const tagsOfRoom = rid => CM.tags.filter(t => t.roomId === rid);
  const tagChip = (tg, on) => `<span class="cm-tag${on ? ' on' : ''}" style="--tc:${esc(tg.color)}">${esc(tg.name)}</span>`;
  function renderForum() {
    const r = curRoom(), sv = srvOf(r), f = r.forum || {}, st = CM.fst, sort = st.sort || f.sort || 'activity', tags = tagsOfRoom(r.id);
    const focus = document.activeElement && document.activeElement.id === 'cm-fq' ? document.activeElement.selectionStart : -1;
    let list = postsOfRoom(r.id).filter(p => (!st.tag || (p.tagIds || []).includes(st.tag)) && (st.res === 'all' || (st.res === 'open') === !p.resolved) && (!st.q || p.title.toLowerCase().includes(st.q.toLowerCase())));
    const by = { activity: (a, b) => b.lastActivityAt - a.lastActivityAt, new: (a, b) => b.createdAt - a.createdAt, replies: (a, b) => b.replyCount - a.replyCount }[sort];
    list.sort((a, b) => (b.pinned - a.pinned) || by(a, b));
    msgList.innerHTML = '';
    const box = el('div', 'cm-forum');
    box.innerHTML = `${f.guidelines ? `<div class="cm-guide">${ic('book', 14)} ${esc(f.guidelines)}</div>` : ''}
      <div class="cm-fhead"><input type="search" id="cm-fq" placeholder="Beiträge suchen …" value="${esc(st.q)}"><select id="cm-fsort"><option value="activity">Letzte Aktivität</option><option value="new">Neueste</option><option value="replies">Meiste Antworten</option></select><select id="cm-fres"><option value="all">Alle</option><option value="open">Offen</option><option value="done">Erledigt</option></select>${hasP(sv, 'MANAGE_CHANNELS') ? '<button type="button" class="mini-btn" id="cm-ftags">Tags</button>' : ''}<button type="button" class="primary" id="cm-fnew">${ic('plus', 14)} Neuer Beitrag</button></div>
      ${tags.length ? `<div class="cm-tags">${tags.map(tg => `<button type="button" class="cm-tag${st.tag === tg.id ? ' on' : ''}" style="--tc:${esc(tg.color)}" data-tg="${esc(tg.id)}">${esc(tg.name)}</button>`).join('')}</div>` : ''}
      <div id="cm-plist">${list.map(p => postCard(p, tags)).join('') || `<div class="cm-empty">${postsOfRoom(r.id).length ? 'Keine Beiträge für diesen Filter.' : 'Noch keine Beiträge. Starte das erste Thema!'}</div>`}</div>`;
    msgList.append(box);
    $('#cm-fsort').value = sort; $('#cm-fres').value = st.res;
    $('#cm-fq').oninput = e => { st.q = e.target.value; renderForum(); };
    $('#cm-fsort').onchange = e => { st.sort = e.target.value; renderForum(); };
    $('#cm-fres').onchange = e => { st.res = e.target.value; renderForum(); };
    $('#cm-fnew').onclick = () => newPost(r);
    $('#cm-ftags')?.addEventListener('click', () => openForumTags(r));
    box.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { st.tag = st.tag === b.dataset.tg ? '' : b.dataset.tg; renderForum(); });
    box.querySelectorAll('[data-post]').forEach(c => c.onclick = () => openThread(c.dataset.post));
    if (focus >= 0) { const q = $('#cm-fq'); q.focus(); try { q.setSelectionRange(focus, focus); } catch {} }
  }
  function postCard(p, tags) {
    const u = uOf(p.userId), unread = (reads[p.roomId] || 0) < p.lastActivityAt && p.lastReplyBy !== me.id && p.userId !== me.id;
    return `<div class="cm-post" data-post="${esc(p.messageId)}"><h3>${p.pinned ? ic('pin', 14) + ' ' : ''}${esc(p.title)}</h3>
      ${(p.tagIds || []).length ? `<div class="cm-tags">${(p.tagIds || []).map(id => tags.find(t => t.id === id)).filter(Boolean).map(tg => tagChip(tg)).join('')}</div>` : ''}
      <div class="cm-meta"><span class="row">${av(u)} ${esc(u.displayName)}</span><span>${ago(p.createdAt)}</span><span class="cm-badge ${unread ? 'hot' : ''}">${ic('chat', 13)} ${p.replyCount} ${p.replyCount === 1 ? 'Antwort' : 'Antworten'}</span><span>Aktiv ${ago(p.lastActivityAt)}</span>
      ${p.resolved ? `<span class="cm-badge ok">${ic('check', 13)} Erledigt</span>` : ''}${p.locked ? `<span class="cm-badge">${ic('lockc', 13)} Gesperrt</span>` : ''}${CM.subs.has(p.id) ? `<span class="cm-badge">${ic('bell', 13)} Abonniert</span>` : ''}</div></div>`;
  }
  function newPost(r, p) {
    const tags = tagsOfRoom(r.id), cur = p ? p.tagIds || [] : [];
    openModal(p ? 'Beitrag bearbeiten' : 'Neuer Beitrag', `<form class="cm-sec"><label>Titel<input name="title" required minlength="3" maxlength="100" value="${esc(p ? p.title : '')}" placeholder="Worum geht es?"></label>
      ${p ? '' : '<label>Text<textarea name="text" required maxlength="8000" rows="6"></textarea></label>'}
      ${tags.length ? `<div class="tiny muted">Tags${r.forum && r.forum.requireTag ? ' (mindestens einer)' : ''}</div><div class="cm-tags">${tags.map(tg => `<label class="check"><input type="checkbox" name="tg" value="${esc(tg.id)}" ${cur.includes(tg.id) ? 'checked' : ''}> ${tagChip(tg)}</label>`).join('')}</div>` : ''}
      <div class="modal-actions"><button class="primary">${p ? 'Speichern' : 'Beitrag erstellen'}</button></div></form>`,
    async e => {
      const f = e.target, tagIds = [...f.querySelectorAll('[name=tg]:checked')].map(x => x.value);
      if (p) await postJ('/api/forum/update', { postId: p.id, action: 'edit', title: f.title.value, tagIds });
      else { const d = await postJ('/api/forum/post', { roomId: r.id, title: f.title.value, text: f.text.value, tagIds }); setTimeout(() => openThread(d.post.messageId), 250); }
    });
  }
  function openForumTags(r) {
    let list = tagsOfRoom(r.id).map(x => ({ ...x }));
    const draw = () => {
      $('#cm-tl').innerHTML = list.map((tg, i) => `<div class="row" style="margin-bottom:6px"><input type="color" value="${esc(tg.color)}" data-c="${i}"><input class="grow" value="${esc(tg.name)}" maxlength="20" data-n="${i}"><button type="button" class="mini-btn" data-d="${i}">${ic('trash', 14)}</button></div>`).join('') || '<p class="muted">Noch keine Tags.</p>';
      $('#cm-tl').querySelectorAll('[data-c]').forEach(i => i.oninput = () => { list[i.dataset.c].color = i.value; });
      $('#cm-tl').querySelectorAll('[data-n]').forEach(i => i.oninput = () => { list[i.dataset.n].name = i.value; });
      $('#cm-tl').querySelectorAll('[data-d]').forEach(b => b.onclick = () => { list.splice(+b.dataset.d, 1); draw(); });
    };
    openModal('Forum-Tags: #' + r.name, `<div id="cm-tl"></div><div class="modal-actions"><button type="button" class="secondary" id="cm-tadd">${ic('plus', 14)} Tag hinzufügen</button><button type="button" class="primary" id="cm-tsave">Speichern</button></div>`);
    draw();
    $('#cm-tadd').onclick = () => { if (list.length >= 20) return toast('Höchstens 20 Tags.'); list.push({ id: '', name: 'Neu', color: '#5865f2' }); draw(); };
    $('#cm-tsave').onclick = () => postJ('/api/forum/tags', { roomId: r.id, tags: list }).then(() => { toast('Tags gespeichert.'); closeModal(); }).catch(e => toast(e.message));
  }
  function forumBanner(msgId) {
    const p = CM.posts.find(x => x.messageId === msgId), r = curRoom(), sv = srvOf(r), tb = $('#thread-banner');
    if (!p || !r) return;
    const mod = hasP(sv, 'MANAGE_MESSAGES'), own = p.userId === me.id, tags = tagsOfRoom(r.id), sub = CM.subs.has(p.id);
    tb.classList.remove('hidden');
    tb.innerHTML = `<div class="row" style="flex-wrap:wrap"><button type="button" class="mini-btn" id="cm-back">${ic('left', 14)} Zum Forum</button><b class="grow">${esc(p.title)}</b>
      ${(p.tagIds || []).map(id => tags.find(t => t.id === id)).filter(Boolean).map(tg => tagChip(tg)).join('')}
      <button type="button" class="mini-btn" data-fa="${sub ? 'unsubscribe' : 'subscribe'}">${ic('bell', 14)} ${sub ? 'Abonniert' : 'Abonnieren'}</button>
      ${own || mod ? `<button type="button" class="mini-btn" data-fa="${p.resolved ? 'unresolve' : 'resolve'}">${ic('check', 14)} ${p.resolved ? 'Wieder öffnen' : 'Erledigt'}</button><button type="button" class="mini-btn" id="cm-pedit">${ic('edit', 14)}</button>` : ''}
      ${mod ? `<button type="button" class="mini-btn" data-fa="${p.pinned ? 'unpin' : 'pin'}">${ic('pin', 14)} ${p.pinned ? 'Lösen' : 'Anheften'}</button><button type="button" class="mini-btn" data-fa="${p.locked ? 'unlock' : 'lock'}">${ic('lockc', 14)} ${p.locked ? 'Entsperren' : 'Sperren'}</button>` : ''}
      ${own || mod ? `<button type="button" class="mini-btn danger-text" id="cm-pdel">${ic('trash', 14)}</button>` : ''}</div>`;
    $('#cm-back').onclick = () => { currentThread = null; tb.classList.add('hidden'); renderRooms(); renderMessages(true); };
    tb.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => postJ('/api/forum/update', { postId: p.id, action: b.dataset.fa }).catch(e => toast(e.message)));
    $('#cm-pedit')?.addEventListener('click', () => newPost(r, p));
    $('#cm-pdel')?.addEventListener('click', async () => { if (await ask('Beitrag samt allen Antworten löschen?', 'Löschen')) postJ('/api/forum/update', { postId: p.id, action: 'delete' }).catch(e => toast(e.message)); });
  }
  const _ot = openThread;
  openThread = function (id) { _ot(id); const r = curRoom(); if (r && !r.dm && rtype(r) === 'forum') { forumBanner(id); renderRooms(); renderBar(); } };

  // ------------------------------------------------------------ Medienkanal
  function renderMedia() {
    const r = curRoom(), items = messages.filter(m => m.roomId === r.id && !m.parentId && m.fileId).sort((a, b) => b.createdAt - a.createdAt);
    msgList.innerHTML = '';
    const box = el('div', 'cm-media');
    box.innerHTML = `<div class="cm-fhead"><b class="grow">${items.length} ${items.length === 1 ? 'Beitrag' : 'Beiträge'}</b><button type="button" class="primary" id="cm-mup">${ic('plus', 14)} Hochladen</button></div><div class="cm-grid">${items.map(m => {
      const f = files.find(x => x.id === m.fileId), n = messages.filter(x => x.parentId === m.id).length, u = uOf(m.userId), src = `/api/files/${encodeURIComponent(m.fileId)}?inline=1`;
      const kind = f && /^image\//.test(f.mime) ? 'img' : f && /^video\//.test(f.mime) ? 'vid' : 'file';
      return `<div class="cm-tile" data-mid="${esc(m.id)}"><div class="cm-th" data-open="${kind}" data-src="${esc(src)}">${kind === 'img' ? `<img loading="lazy" src="${esc(src)}" alt="${esc(f.name)}">` : kind === 'vid' ? `<video preload="metadata" muted src="${esc(src)}#t=0.1"></video>` : `<div class="cm-file">${ic('file', 28)}<br>${esc(f ? f.name : 'Datei')}</div>`}</div>
        <div class="cm-cap"><span title="${esc(u.displayName)}">${esc(u.displayName)}</span><button type="button" class="mini-btn" data-c="${esc(m.id)}">${ic('chat', 12)} ${n}</button></div></div>`;
    }).join('') || '<div class="cm-empty" style="grid-column:1/-1">Noch keine Medien. Lade das erste Bild oder Video hoch.</div>'}</div>`;
    msgList.append(box);
    $('#cm-mup').onclick = () => $('#attach').click();
    box.querySelectorAll('[data-open]').forEach(t => t.onclick = () => {
      const k = t.dataset.open, src = t.dataset.src;
      if (k === 'img') lightbox(src); else if (k === 'vid') openModal('Video', `<video controls autoplay playsinline style="width:100%;max-height:70dvh" src="${esc(src)}"></video>`); else window.open(src.replace('?inline=1', ''), '_blank');
    });
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => openThread(b.dataset.c));
  }
  // Aufruf von außen (Kanal wechseln): Filter des Forums zurücksetzen
  const _sr = selectRoom;
  selectRoom = function (id) { if (id !== activeRoom) { CM.fst.q = ''; CM.fst.tag = ''; CM.fst.res = 'all'; CM.fst.sort = ''; } _sr(id); };
  window.CMX.renderBar = renderBar; window.CMX.openForumTags = openForumTags;
  after(() => { if (me && rooms.length) { renderRooms(); renderBar(); } });
})();
