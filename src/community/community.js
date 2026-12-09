'use strict';
// Phase 3: Server, Community und Kanäle.
// Reine Logik über der JSON-Datenbank – kein HTTP, kein WebSocket. Alles, was nach außen geht (Broadcast, Push,
// Systemnachrichten, Speichern), wird als Funktion injiziert. So lässt sich das Modul ohne Server testen.
//
// Inhalt: Kanaltypen und Reihenfolge · Community-Profil (Regeln, Willkommen, Onboarding, Boost) · Forum ·
//         Ankündigungen (Folgen/Veröffentlichen) · Events mit Zusagen und Erinnerungen · Stage (Sprecher/Handzeichen).
const crypto = require('node:crypto');

// ---------------------------------------------------------------- Konstanten
const ROOM_TYPES = {
  text: { label: 'Textkanal', voice: false },
  announcement: { label: 'Ankündigungen', voice: false },
  forum: { label: 'Forum', voice: false },
  media: { label: 'Medien', voice: false },
  voice: { label: 'Sprachkanal', voice: true },
  stage: { label: 'Stage', voice: true }
};
const DEFAULT_CATEGORY = { text: 'TEXTKANÄLE', voice: 'SPRACHKANÄLE' };
const BOOST_LEVELS = [2, 4, 7];          // Anzahl Boosts, ab der Stufe 1, 2, 3 gilt
const BOOST_SLOTS = 2;                   // Boosts pro Person (verteilbar auf Server)
const BASE_ROLE_LIMIT = 15, BOOSTED_ROLE_LIMIT = 25;
const PERK_TEXT = ['', 'Server-Banner freigeschaltet.', 'Bis zu 25 Rollen statt 15.', 'Eigener Einladungscode möglich.'];
// Rollen mit nur diesen Rechten dürfen im Onboarding frei gewählt werden (keine Verwaltungsrechte).
const SAFE_SELF_PERMS = ['READ_MESSAGES', 'SEND_MESSAGES', 'ATTACH_FILES', 'EMBED_LINKS', 'ADD_REACTIONS', 'USE_EXTERNAL_EMOJIS', 'CONNECT_VOICE', 'SPEAK', 'STREAM', 'USE_VIDEO'];
const LIM = { roomsPerServer: 60, rules: 10, ruleLen: 200, tags: 5, welcomeChannels: 5, questions: 5, options: 8, forumTags: 20, followers: 10, events: 200, voiceMax: 8 };
const REMINDER_OFFSETS = [5, 15, 60, 1440];
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const WELCOME_LINES = [
  n => `Willkommen, ${n}! Schön, dass du da bist.`,
  n => `${n} ist dem Server beigetreten. Sag Hallo!`,
  n => `Hallo ${n}! Mach es dir gemütlich.`,
  n => `${n} ist jetzt dabei. Herzlich willkommen!`,
  n => `Neu hier: ${n}. Willkommen im Team!`
];

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const uid8 = () => crypto.randomUUID().slice(0, 8);
const clamp = (v, lo, hi, d = 0) => { v = parseInt(v, 10); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const okColor = v => /^#[0-9a-f]{6}$/i.test(v || '');

function createCommunity(deps) {
  const { getDb, bus, PE, index, saveDb = () => {}, broadcast = () => {}, toUser = () => {}, postSystem = () => {}, notifyPush = () => {}, maxMessage = 8000, now = () => Date.now() } = deps;
  const db = () => getDb();
  const tbl = name => { const d = db(); d.tables = d.tables || {}; return Array.isArray(d.tables[name]) ? d.tables[name] : (d.tables[name] = []); };
  const server = id => index.get('servers', id);
  const room = id => index.get('rooms', id);
  const user = id => index.get('users', id);
  const userName = id => (user(id) || {}).displayName || 'Jemand';
  const typeOf = r => (r && ROOM_TYPES[r.type] ? r.type : 'text');
  const isVoice = r => ROOM_TYPES[typeOf(r)].voice;
  const catKey = r => r.category || (isVoice(r) ? DEFAULT_CATEGORY.voice : DEFAULT_CATEGORY.text);
  const roomsOf = sid => db().rooms.filter(r => r.serverId === sid && !r.dm);

  // ============================================================ Community-Daten
  const blankCommunity = sid => ({ id: crypto.randomUUID(), serverId: sid, enabled: false, icon: '', banner: '', description: '', tags: [], rules: [], welcome: { title: '', text: '', channels: [] }, onboarding: { enabled: false, questions: [] }, boosts: [], iconV: 0, bannerV: 0, createdAt: now() });
  const blankSettings = sid => ({ serverId: sid, systemChannelId: null, joinMessages: true, requireRules: false, boostMessages: true });
  function getCommunity(sid, create) {
    let c = tbl('communities').find(x => x.serverId === sid);
    if (!c && create) { c = blankCommunity(sid); tbl('communities').push(c); }
    return c;
  }
  function getSettings(sid, create) {
    let s = tbl('community_settings').find(x => x.serverId === sid);
    if (!s && create) { s = blankSettings(sid); tbl('community_settings').push(s); }
    return s;
  }
  const levelOf = c => { const n = c && c.boosts ? c.boosts.length : 0; return BOOST_LEVELS.filter(t => n >= t).length; };
  const perksOf = level => ({ banner: level >= 1, roles: level >= 2 ? BOOSTED_ROLE_LIMIT : BASE_ROLE_LIMIT, vanityInvite: level >= 3 });
  const roleLimit = sid => perksOf(levelOf(getCommunity(sid))).roles;
  const canVanity = sid => perksOf(levelOf(getCommunity(sid))).vanityInvite;
  function userBoostCount(uid) { let n = 0; for (const c of tbl('communities')) for (const b of c.boosts || []) if (b.userId === uid) n++; return n; }

  function pendingFor(sv, uid) {
    const none = { rules: false, onboarding: false };
    const c = getCommunity(sv.id), m = sv.members && sv.members[uid];
    if (!c || !c.enabled || !m || PE.isSuper(uid, sv)) return none;
    const s = getSettings(sv.id) || blankSettings(sv.id);
    return {
      rules: !!(s.requireRules && c.rules.length && !m.rulesAcceptedAt),
      onboarding: !!(c.onboarding.enabled && c.onboarding.questions.length && !m.onboardedAt)
    };
  }

  // Alles, was die Oberfläche über einen Server wissen darf (geht in serversFor()).
  function publicInfo(sv, uid) {
    const c = getCommunity(sv.id) || blankCommunity(sv.id), s = getSettings(sv.id) || blankSettings(sv.id);
    const level = levelOf(c), m = sv.members && sv.members[uid];
    return {
      enabled: !!c.enabled, description: c.description || '', tags: c.tags || [],
      hasIcon: !!c.icon, iconV: c.iconV || 0, hasBanner: level >= 1 && !!c.banner, bannerV: c.bannerV || 0,
      level, boosts: (c.boosts || []).length, nextAt: BOOST_LEVELS[level] || 0, levels: BOOST_LEVELS,
      boostedByMe: (c.boosts || []).some(b => b.userId === uid), freeBoosts: Math.max(0, BOOST_SLOTS - userBoostCount(uid)), perks: perksOf(level),
      rules: c.rules || [], welcome: c.welcome, onboarding: c.onboarding,
      settings: { systemChannelId: s.systemChannelId, joinMessages: !!s.joinMessages, requireRules: !!s.requireRules, boostMessages: !!s.boostMessages },
      pending: pendingFor(sv, uid), joinedAt: (m && m.joinedAt) || 0
    };
  }

  // Server-Symbol/-Banner als Bild ausliefern (kleiner Broadcast: nur Versionsnummer, das Bild kommt per GET und wird gecacht).
  function imageOf(sid, kind, uid) {
    const sv = server(sid), c = getCommunity(sid); if (!sv || !c) return null;
    if (!sv.public && !(sv.members && sv.members[uid]) && !(user(uid) && user(uid).role === 'admin')) return null;
    const d = kind === 'banner' ? (levelOf(c) >= 1 ? c.banner : '') : c.icon;
    const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(d || ''); if (!m) return null;
    return { mime: m[1], buf: Buffer.from(m[2], 'base64'), v: kind === 'banner' ? c.bannerV : c.iconV };
  }

  // ---- Eingaben bereinigen
  const cleanTags = list => [...new Set((Array.isArray(list) ? list : String(list || '').split(',')).map(t => String(t).trim().toLowerCase().replace(/[^a-z0-9äöüß-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 16)).filter(t => t.length >= 2))].slice(0, LIM.tags);
  const cleanRules = list => (Array.isArray(list) ? list : []).map(r => clip(r, LIM.ruleLen)).filter(Boolean).slice(0, LIM.rules);
  function cleanWelcome(w, sv) {
    w = w && typeof w === 'object' ? w : {};
    const chans = [];
    for (const x of (Array.isArray(w.channels) ? w.channels : []).slice(0, LIM.welcomeChannels)) {
      const r = x && room(String(x.roomId || ''));
      if (r && r.serverId === sv.id && !r.private && !chans.some(c => c.roomId === r.id)) chans.push({ roomId: r.id, text: clip(x.text, 80) });
    }
    return { title: clip(w.title, 60), text: clip(w.text, 500), channels: chans };
  }
  const isSafeRole = r => (r.perms || []).every(p => SAFE_SELF_PERMS.includes(p));
  function cleanOnboarding(o, sv) {
    o = o && typeof o === 'object' ? o : {};
    const out = { enabled: !!o.enabled, questions: [] };
    for (const q of (Array.isArray(o.questions) ? o.questions : []).slice(0, LIM.questions)) {
      const title = clip(q && q.title, 80); if (!title) continue;
      const options = [];
      for (const op of (Array.isArray(q.options) ? q.options : []).slice(0, LIM.options)) {
        const label = clip(op && op.label, 40); if (!label) continue;
        const roleIds = [];
        for (const id of [...new Set(Array.isArray(op.roleIds) ? op.roleIds : [])]) {
          const r = (sv.roles || []).find(x => x.id === id); if (!r) continue;
          if (!isSafeRole(r)) return { error: `Die Rolle „${r.name}“ hat Verwaltungsrechte und kann nicht im Onboarding vergeben werden.` };
          roleIds.push(r.id);
        }
        options.push({ id: clip(op.id, 12) || uid8(), label, roleIds });
      }
      if (options.length) out.questions.push({ id: clip(q.id, 12) || uid8(), title, multi: !!q.multi, options });
    }
    if (!out.questions.length) out.enabled = false;
    return { value: out };
  }

  // Server-Profil, Community-Funktionen und Einstellungen ändern. Rechteprüfung macht der Aufrufer (MANAGE_SERVER, für Onboarding zusätzlich MANAGE_ROLES).
  function updateCommunity(sv, actorId, b) {
    const c = getCommunity(sv.id, true), s = getSettings(sv.id, true), level = levelOf(c);
    const img = (v, max, what) => { v = String(v || ''); if (v && (!IMG.test(v) || v.length > max)) return `${what} ungültig oder zu groß (PNG, JPEG oder WebP).`; return ''; };
    let e;
    if ('icon' in b) { if ((e = img(b.icon, 40000, 'Das Symbol'))) return { error: e }; c.icon = String(b.icon || ''); c.iconV = now(); }
    if ('banner' in b) {
      if (b.banner && level < 1) return { error: 'Das Banner braucht Boost-Stufe 1.' };
      if ((e = img(b.banner, 150000, 'Das Banner'))) return { error: e };
      c.banner = String(b.banner || ''); c.bannerV = now();
    }
    if ('description' in b) c.description = clip(b.description, 200);
    if ('tags' in b) c.tags = cleanTags(b.tags);
    if ('enabled' in b) c.enabled = !!b.enabled;
    if ('rules' in b) c.rules = cleanRules(b.rules);
    if ('welcome' in b) c.welcome = cleanWelcome(b.welcome, sv);
    if ('onboarding' in b) { const r = cleanOnboarding(b.onboarding, sv); if (r.error) return r; c.onboarding = r.value; }
    if (b.settings && typeof b.settings === 'object') {
      const x = b.settings;
      if ('systemChannelId' in x) { const r = room(String(x.systemChannelId || '')); s.systemChannelId = r && r.serverId === sv.id && !isVoice(r) && !r.private ? r.id : null; }
      for (const k of ['joinMessages', 'requireRules', 'boostMessages']) if (k in x) s[k] = !!x[k];
    }
    bus.emit('community.updated', { serverId: sv.id, by: actorId });
    return { community: c };
  }

  // Willkommen-Ablauf abschließen: Regeln akzeptieren, Interessen wählen (→ Rollen).
  function completeOnboarding(sv, uid, b) {
    const m = sv.members && sv.members[uid]; if (!m) return { error: 'Du bist kein Mitglied dieses Servers.' };
    const c = getCommunity(sv.id); if (!c || !c.enabled) return { error: 'Community-Funktionen sind auf diesem Server nicht aktiv.' };
    const p = pendingFor(sv, uid);
    if (p.rules && !b.accept) return { error: 'Bitte akzeptiere die Regeln, um mitzumachen.' };
    if (b.accept && c.rules.length) m.rulesAcceptedAt = now();
    if (c.onboarding.enabled && c.onboarding.questions.length) {
      if (!b.skip) {
        const managed = new Set(), picked = new Set(), answers = b.answers && typeof b.answers === 'object' ? b.answers : {};
        for (const q of c.onboarding.questions) {
          for (const o of q.options) o.roleIds.forEach(id => managed.add(id));
          let ids = Array.isArray(answers[q.id]) ? answers[q.id].map(String) : [];
          if (!q.multi) ids = ids.slice(0, 1);
          for (const o of q.options) if (ids.includes(o.id)) o.roleIds.forEach(id => picked.add(id));
        }
        const valid = id => { const r = (sv.roles || []).find(x => x.id === id); return !!r && isSafeRole(r); };
        const next = (m.roles || []).filter(id => !managed.has(id));
        for (const id of picked) if (valid(id) && !next.includes(id)) next.push(id);
        const changed = next.length !== (m.roles || []).length || next.some(id => !(m.roles || []).includes(id));
        m.roles = next;
        if (changed) bus.emit('role.assigned', { serverId: sv.id, userId: uid, roles: m.roles, by: uid, onboarding: true });
      }
      m.onboardedAt = now();
    }
    return { ok: true, pending: pendingFor(sv, uid) };
  }

  // Wer die Serverregeln noch nicht akzeptiert hat, darf lesen, aber nicht schreiben.
  function gate(uid, r) {
    if (!r || r.dm || !r.serverId) return null;
    const sv = server(r.serverId); if (!sv) return null;
    return pendingFor(sv, uid).rules ? 'Bitte akzeptiere zuerst die Serverregeln (Servername oben links → Willkommen).' : null;
  }

  // ---- Boost
  function systemRoomOf(sv) {
    const s = getSettings(sv.id);
    const chosen = s && s.systemChannelId && room(s.systemChannelId);
    if (chosen && chosen.serverId === sv.id) return chosen;
    return roomsOf(sv.id).filter(r => !r.private && !isVoice(r) && typeOf(r) !== 'forum' && typeOf(r) !== 'media').sort((a, b) => (a.position || 0) - (b.position || 0))[0] || null;
  }
  function boost(sv, uid, on) {
    if (!sv.members || !sv.members[uid]) return { error: 'Du bist kein Mitglied dieses Servers.' };
    const c = getCommunity(sv.id, true), s = getSettings(sv.id, true), before = levelOf(c), i = c.boosts.findIndex(b => b.userId === uid);
    if (on) {
      if (i >= 0) return { error: 'Du boostest diesen Server bereits.' };
      if (userBoostCount(uid) >= BOOST_SLOTS) return { error: `Du hast schon alle ${BOOST_SLOTS} Boosts vergeben. Nimm bei einem anderen Server einen zurück, um ihn hier einzusetzen.` };
      c.boosts.push({ userId: uid, at: now() });
    } else {
      if (i < 0) return { error: 'Du boostest diesen Server nicht.' };
      c.boosts.splice(i, 1);
    }
    const after = levelOf(c);
    bus.emit('server.boosted', { serverId: sv.id, userId: uid, on, level: after, from: before });
    const sr = systemRoomOf(sv);
    if (on && s.boostMessages && sr) postSystem(sr.id, after > before ? `${userName(uid)} boostet den Server – Stufe ${after} erreicht! ${PERK_TEXT[after]}` : `${userName(uid)} boostet den Server.`, 'Boost');
    return { level: after, from: before };
  }

  // ---- Neue Mitglieder
  function onJoined({ serverId, userId }) {
    const sv = server(serverId), m = sv && sv.members && sv.members[userId]; if (!m) return;
    if (!m.joinedAt) m.joinedAt = now();
    const c = getCommunity(serverId), s = getSettings(serverId);
    if (!c || !c.enabled || !s || !s.joinMessages) return;
    const sr = systemRoomOf(sv); if (!sr) return;
    const n = userName(userId);
    postSystem(sr.id, WELCOME_LINES[crypto.createHash('sha1').update(userId).digest()[0] % WELCOME_LINES.length](n), 'Willkommen');
  }

  // ---- Entdecken (öffentliche Server)
  function discover(uid, q, tag) {
    q = String(q || '').trim().toLowerCase().slice(0, 40); tag = String(tag || '').trim().toLowerCase().slice(0, 16);
    const all = db().servers.filter(x => x.public).map(sv => {
      const c = getCommunity(sv.id), lvl = levelOf(c), on = !!(c && c.enabled);
      return { id: sv.id, name: sv.name, color: sv.color, members: Object.keys(sv.members).length, joined: !!sv.members[uid], owner: (user(sv.ownerId) || {}).displayName || '',
        community: on, description: c ? c.description : '', tags: c ? c.tags : [], level: lvl, boosts: c ? c.boosts.length : 0,
        hasIcon: !!(c && c.icon), iconV: c ? c.iconV : 0, hasBanner: lvl >= 1 && !!(c && c.banner), bannerV: c ? c.bannerV : 0 };
    });
    const tags = {}; for (const s of all) for (const t of s.tags) tags[t] = (tags[t] || 0) + 1;
    const list = all.filter(s => (!tag || s.tags.includes(tag)) && (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q) || s.tags.some(t => t.includes(q))))
      .sort((a, b) => (b.boosts - a.boosts) || (b.members - a.members) || a.name.localeCompare(b.name));
    return { servers: list, tags: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => ({ tag: t, n })) };
  }

  // ============================================================ Kanäle
  const byPos = (a, b) => (a.position || 0) - (b.position || 0);
  function nextPosition(sid, key) { return roomsOf(sid).filter(r => catKey(r) === key).reduce((m, r) => Math.max(m, r.position || 0), 0) + 1; }
  function categories(sv) {
    const seen = []; for (const r of roomsOf(sv.id).sort(byPos)) { const k = catKey(r); if (!seen.includes(k)) seen.push(k); }
    const order = sv.categoryOrder || [], idx = k => { const i = order.indexOf(k); return i < 0 ? 1e9 : i; };
    return seen.sort((a, b) => idx(a) - idx(b));
  }
  function createRoom(uid, b) {
    const sid = String(b.serverId || ''), sv = server(sid);
    if (!sv || !sv.members[uid] || !PE.can(uid, sid, 'MANAGE_CHANNELS')) return { status: 403, error: 'Keine Berechtigung auf diesem Server.' };
    const name = clip(b.name, 32); if (name.length < 2) return { status: 400, error: 'Raumname zu kurz.' };
    if (roomsOf(sid).length >= LIM.roomsPerServer) return { status: 400, error: `Maximal ${LIM.roomsPerServer} Kanäle pro Server.` };
    const type = ROOM_TYPES[b.type] ? b.type : 'text';
    const r = { id: crypto.randomUUID(), serverId: sid, name, description: clip(b.description, 120), type, createdAt: now(), createdBy: uid };
    const cat = clip(b.category, 24); if (cat) r.category = cat;
    r.position = nextPosition(sid, catKey(r));
    applyRoomSettings(r, b);
    db().rooms.push(r);
    bus.emit('channel.created', { serverId: sid, roomId: r.id, type, by: uid });
    return { room: r };
  }
  // Typabhängige Einstellungen (beim Erstellen und Bearbeiten). Der Typ selbst bleibt fest – nur Text ↔ Ankündigung ist tauschbar.
  function applyRoomSettings(r, b) {
    const t = typeOf(r);
    if (b.type && b.type !== r.type && ['text', 'announcement'].includes(b.type) && ['text', 'announcement'].includes(t)) r.type = b.type;
    if (ROOM_TYPES[t].voice && 'userLimit' in b) r.userLimit = clamp(b.userLimit, 0, LIM.voiceMax);
    if (t === 'forum' && (b.forum || !r.forum)) {
      const f = b.forum && typeof b.forum === 'object' ? b.forum : {}, old = r.forum || {};
      r.forum = { requireTag: 'requireTag' in f ? !!f.requireTag : !!old.requireTag, guidelines: 'guidelines' in f ? clip(f.guidelines, 400) : (old.guidelines || ''), sort: ['activity', 'new', 'replies'].includes(f.sort) ? f.sort : (old.sort || 'activity') };
    }
  }
  function moveRoom(sv, roomId, dir) {
    const r = room(roomId); if (!r || r.serverId !== sv.id) return false;
    const group = roomsOf(sv.id).filter(x => catKey(x) === catKey(r)).sort(byPos);
    group.forEach((x, i) => { x.position = i + 1; });
    const i = group.indexOf(r), j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= group.length) return false;
    const t = r.position; r.position = group[j].position; group[j].position = t;
    return true;
  }
  function moveCategory(sv, key, dir) {
    const list = categories(sv), i = list.indexOf(key), j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return false;
    [list[i], list[j]] = [list[j], list[i]]; sv.categoryOrder = list; return true;
  }
  function renameCategory(sv, from, to) {
    to = clip(to, 24); if (!to) return { error: 'Kategoriename fehlt.' };
    const rs = roomsOf(sv.id).filter(r => catKey(r) === from); if (!rs.length) return { error: 'Kategorie nicht gefunden.' };
    const pos = nextPosition(sv.id, to);
    rs.sort(byPos).forEach((r, i) => { r.category = to; r.position = pos + i; });
    if (sv.categoryOverrides && from !== to) { if (sv.categoryOverrides[from] && !sv.categoryOverrides[to]) sv.categoryOverrides[to] = sv.categoryOverrides[from]; delete sv.categoryOverrides[from]; }
    if (sv.categoryOrder) sv.categoryOrder = [...new Set(sv.categoryOrder.map(k => (k === from ? to : k)))];
    return { ok: true };
  }

  // Darf in diesem Kanal gepostet werden? Rechte (Phase 2) + Kanaltyp + Regelbestätigung.
  // opts: { files, upload, parentId }
  function canPost(uid, r, opts = {}) {
    const cs = PE.canSend(uid, r, { files: !!opts.files });
    if (!cs.ok) return cs;
    if (r.dm) return cs;
    const g = gate(uid, r); if (g) return { ok: false, reason: g };
    const t = typeOf(r), eff = cs.eff;
    const parent = opts.parentId ? db().messages.find(m => m.id === opts.parentId && m.roomId === r.id) : null;
    if (t === 'announcement' && !(eff && eff.has('MANAGE_MESSAGES'))) return { ok: false, reason: 'In Ankündigungskanälen schreibt nur die Moderation.' };
    if (t === 'media' && !parent && !opts.upload) return { ok: false, reason: 'Hier kannst du nur Dateien hochladen. Kommentiere einen Beitrag mit „Antworten“.' };
    if (t === 'forum') {
      if (!parent || !parent.forumPostId) return { ok: false, reason: 'Neue Beiträge erstellst du im Forum mit „Neuer Beitrag“.' };
      const p = tbl('forum_posts').find(x => x.id === parent.forumPostId);
      if (p && p.locked && !(eff && eff.has('MANAGE_MESSAGES'))) return { ok: false, reason: 'Dieser Beitrag ist gesperrt.' };
    }
    return cs;
  }

  // ============================================================ Ankündigungen: folgen und veröffentlichen
  function follow(uid, srcId, targetId, off) {
    const src = room(srcId), dst = room(targetId);
    if (!src || src.dm || typeOf(src) !== 'announcement') return { error: 'Das ist kein Ankündigungskanal.' };
    if (!PE.canRead(uid, src)) return { error: 'Du hast keinen Zugriff auf diesen Ankündigungskanal.' };
    if (!dst || dst.dm || typeOf(dst) !== 'text' || !PE.can(uid, dst.serverId, 'MANAGE_CHANNELS')) return { error: 'Zielkanal: nur Textkanäle, die du verwalten darfst.' };
    if (dst.id === src.id) return { error: 'Ein Kanal kann sich nicht selbst folgen.' };
    src.followers = (src.followers || []).filter(f => room(f.roomId));
    const has = src.followers.some(f => f.roomId === dst.id);
    if (off) { src.followers = src.followers.filter(f => f.roomId !== dst.id); return { ok: true }; }
    if (has) return { error: 'Dieser Kanal folgt schon.' };
    if (src.followers.length >= LIM.followers) return { error: `Höchstens ${LIM.followers} Follower pro Ankündigungskanal.` };
    src.followers.push({ roomId: dst.id, by: uid, at: now() });
    return { ok: true };
  }
  // Raum für die Oberfläche: Follower-Liste nur für Kanalverwalter, mit lesbaren Namen.
  function roomView(uid, r) {
    if (!r.followers) return r;
    const { followers, ...rest } = r;
    if (r.dm || !PE.can(uid, r.serverId, 'MANAGE_CHANNELS')) return rest;
    return { ...rest, followers: followers.map(f => { const t = room(f.roomId), sv = t && server(t.serverId); return t ? { roomId: t.id, label: `#${t.name} · ${sv ? sv.name : '?'}` } : null; }).filter(Boolean) };
  }
  function publish(uid, messageId) {
    const m = db().messages.find(x => x.id === messageId), src = m && room(m.roomId);
    if (!m || !src || typeOf(src) !== 'announcement' || m.parentId || m.userId === 'system') return { error: 'Nur Beiträge im Ankündigungskanal lassen sich veröffentlichen.' };
    if (!PE.can(uid, src.serverId, 'MANAGE_MESSAGES', src.id)) return { error: 'Keine Berechtigung.' };
    if (m.published) return { error: 'Diese Nachricht wurde schon veröffentlicht.' };
    const sv = server(src.serverId), label = `${sv ? sv.name : 'Server'} · #${src.name}`;
    const file = m.fileId && (db().files || []).find(f => f.id === m.fileId);
    const text = m.text || (file ? `[Datei] ${file.name}` : '');
    const sent = [];
    for (const f of (src.followers || [])) {
      const dst = room(f.roomId); if (!dst || typeOf(dst) !== 'text') continue;
      const msg = { id: crypto.randomUUID(), roomId: dst.id, userId: 'system', authorName: label, text, createdAt: now(), parentId: null, reactions: {}, crosspost: { roomId: src.id, messageId: m.id } };
      db().messages.push(msg); broadcast({ type: 'message', message: msg }, dst.id); sent.push(dst.id);
    }
    m.published = true;
    return { sent: sent.length, message: m };
  }

  // ============================================================ Forum
  const postsOf = rid => tbl('forum_posts').filter(p => p.roomId === rid);
  const postView = p => ({ id: p.id, roomId: p.roomId, userId: p.userId, title: p.title, tagIds: p.tagIds || [], messageId: p.messageId, createdAt: p.createdAt, lastActivityAt: p.lastActivityAt, replyCount: p.replyCount || 0, lastReplyBy: p.lastReplyBy || null, pinned: !!p.pinned, locked: !!p.locked, resolved: !!p.resolved });
  const tagsOf = rid => tbl('forum_tags').filter(t => t.roomId === rid);
  const subscribed = (postId, uid) => tbl('forum_subscriptions').some(s => s.postId === postId && s.userId === uid);
  function subscribe(postId, uid, on) {
    const t = tbl('forum_subscriptions'), i = t.findIndex(s => s.postId === postId && s.userId === uid);
    if (on && i < 0) t.push({ id: crypto.randomUUID(), postId, userId: uid, at: now() });
    if (!on && i >= 0) t.splice(i, 1);
  }
  const mySubs = uid => tbl('forum_subscriptions').filter(s => s.userId === uid).map(s => s.postId);

  function forumFor(uid) {
    const readable = new Set(db().rooms.filter(r => !r.dm && typeOf(r) === 'forum' && PE.canRead(uid, r)).map(r => r.id));
    const posts = tbl('forum_posts').filter(p => readable.has(p.roomId)).sort((a, b) => b.lastActivityAt - a.lastActivityAt).slice(0, 400);
    return { posts: posts.map(postView), tags: tbl('forum_tags').filter(t => readable.has(t.roomId)), subs: mySubs(uid) };
  }
  function createPost(uid, r, b) {
    const title = clip(b.title, 100), text = String(b.text || '').trim();
    if (title.length < 3) return { error: 'Der Titel braucht mindestens 3 Zeichen.' };
    if (!text) return { error: 'Schreibe einen Text zum Beitrag.' };
    if (text.length > maxMessage) return { error: 'Der Text ist zu lang.' };
    const valid = new Set(tagsOf(r.id).map(t => t.id)), tagIds = [...new Set((Array.isArray(b.tagIds) ? b.tagIds : []).map(String))].filter(id => valid.has(id)).slice(0, 5);
    if (r.forum && r.forum.requireTag && !tagIds.length) return { error: 'Wähle mindestens einen Tag.' };
    const t = now(), mid = crypto.randomUUID();
    const message = { id: mid, roomId: r.id, userId: uid, text, createdAt: t, parentId: null, reactions: {}, forumPostId: null };
    const post = { id: crypto.randomUUID(), roomId: r.id, userId: uid, title, tagIds, messageId: mid, createdAt: t, lastActivityAt: t, replyCount: 0, lastReplyBy: null, pinned: false, locked: false, resolved: false, participants: [uid] };
    message.forumPostId = post.id;
    db().messages.push(message); tbl('forum_posts').push(post); subscribe(post.id, uid, true);
    bus.emit('forum.post.created', { postId: post.id, roomId: r.id, by: uid });
    return { post, message };
  }
  // Nach jeder Antwort in einem Forenbeitrag: Zähler, Abos. Gibt die Personen zurück, die benachrichtigt werden sollen.
  function onForumReply(m) {
    const root = db().messages.find(x => x.id === m.parentId); if (!root || !root.forumPostId) return { post: null, notify: [] };
    const p = tbl('forum_posts').find(x => x.id === root.forumPostId); if (!p) return { post: null, notify: [] };
    p.replyCount = (p.replyCount || 0) + 1; p.lastActivityAt = m.createdAt; p.lastReplyBy = m.userId;
    p.participants = p.participants || [];
    if (!p.participants.includes(m.userId)) { p.participants.push(m.userId); subscribe(p.id, m.userId, true); }
    const notify = tbl('forum_subscriptions').filter(s => s.postId === p.id && s.userId !== m.userId && PE.canRead(s.userId, room(p.roomId))).map(s => s.userId);
    return { post: p, notify };
  }
  // Nach dem Löschen von Nachrichten: Beiträge ohne Startnachricht entfernen, Zähler neu berechnen.
  function onMessagesRemoved(ids, roomId) {
    const gone = [], changed = [];
    for (const p of postsOf(roomId)) {
      if (ids.has(p.messageId)) { gone.push(p.id); continue; }
      const n = db().messages.filter(x => x.parentId === p.messageId).length;
      if (n !== p.replyCount) { p.replyCount = n; changed.push(p); }
    }
    if (gone.length) {
      db().tables.forum_posts = tbl('forum_posts').filter(p => !gone.includes(p.id));
      db().tables.forum_subscriptions = tbl('forum_subscriptions').filter(s => !gone.includes(s.postId));
    }
    return { gone, changed: changed.map(postView) };
  }
  function updatePost(uid, postId, action, b) {
    const p = tbl('forum_posts').find(x => x.id === postId), r = p && room(p.roomId);
    if (!p || !r || !PE.canRead(uid, r)) return { status: 404, error: 'Beitrag nicht gefunden.' };
    const mod = PE.can(uid, r.serverId, 'MANAGE_MESSAGES', r.id), own = p.userId === uid, deny = { status: 403, error: 'Keine Berechtigung.' };
    switch (action) {
      case 'subscribe': subscribe(p.id, uid, true); return { subs: true };
      case 'unsubscribe': subscribe(p.id, uid, false); return { subs: true };
      case 'pin': case 'unpin': if (!mod) return deny; p.pinned = action === 'pin'; break;
      case 'lock': case 'unlock': if (!mod) return deny; p.locked = action === 'lock'; break;
      case 'resolve': case 'unresolve': if (!own && !mod) return deny; p.resolved = action === 'resolve'; break;
      case 'edit': {
        if (!own && !mod) return deny;
        const title = clip(b.title, 100); if (title.length < 3) return { status: 400, error: 'Der Titel braucht mindestens 3 Zeichen.' };
        const valid = new Set(tagsOf(r.id).map(t => t.id)), tagIds = [...new Set((Array.isArray(b.tagIds) ? b.tagIds : []).map(String))].filter(id => valid.has(id)).slice(0, 5);
        if (r.forum && r.forum.requireTag && !tagIds.length) return { status: 400, error: 'Wähle mindestens einen Tag.' };
        p.title = title; p.tagIds = tagIds; break;
      }
      case 'delete': {
        if (!own && !mod) return deny;
        const ids = new Set([p.messageId]); for (const m of db().messages) if (m.parentId === p.messageId) ids.add(m.id);
        db().messages = db().messages.filter(m => !ids.has(m.id));
        const res = onMessagesRemoved(ids, r.id);
        return { deleted: true, messageIds: [...ids], gone: res.gone, roomId: r.id };
      }
      default: return { status: 400, error: 'Unbekannte Aktion.' };
    }
    bus.emit('forum.post.updated', { postId: p.id, roomId: r.id, action, by: uid });
    return { post: postView(p) };
  }
  function setForumTags(uid, r, list) {
    if (!r || typeOf(r) !== 'forum') return { error: 'Das ist kein Forum.' };
    if (!PE.can(uid, r.serverId, 'MANAGE_CHANNELS')) return { status: 403, error: 'Keine Berechtigung.' };
    const old = tagsOf(r.id), out = [], seen = new Set();
    for (const x of (Array.isArray(list) ? list : []).slice(0, LIM.forumTags)) {
      const name = clip(x && x.name, 20); if (!name || seen.has(name.toLowerCase())) continue; seen.add(name.toLowerCase());
      const prev = old.find(t => t.id === x.id);
      out.push({ id: prev ? prev.id : uid8(), roomId: r.id, name, color: okColor(x.color) ? x.color : '#5865f2' });
    }
    db().tables.forum_tags = tbl('forum_tags').filter(t => t.roomId !== r.id).concat(out);
    const keep = new Set(out.map(t => t.id));
    for (const p of postsOf(r.id)) p.tagIds = (p.tagIds || []).filter(id => keep.has(id));
    return { tags: out };
  }

  // ============================================================ Events (Zusagen und Erinnerungen)
  const partsOf = id => tbl('event_participants').filter(x => x.eventId === id);
  function eventView(e) {
    const ps = partsOf(e.id);
    return { id: e.id, roomId: e.roomId, title: e.title, at: e.at, endAt: e.endAt || 0, allDay: !!e.allDay, by: e.by, description: e.description || '', location: e.location || null, repeat: e.repeat || 'none',
      going: ps.filter(x => x.status === 'going').map(x => x.userId), interested: ps.filter(x => x.status === 'interested').map(x => x.userId) };
  }
  function cleanLocation(l, r) {
    if (!l || typeof l !== 'object') return null;
    if (l.type === 'voice') { const v = room(String(l.roomId || '')); return v && v.serverId === r.serverId && isVoice(v) ? { type: 'voice', roomId: v.id } : null; }
    if (l.type === 'text') { const t = clip(l.text, 60); return t ? { type: 'text', text: t } : null; }
    return null;
  }
  function eventFields(b, r, at) {
    const f = {};
    f.description = clip(b.description, 300);
    f.allDay = !!b.allDay;
    const end = Number(b.endAt); f.endAt = f.allDay ? at + 864e5 : (end > at && end <= at + 7 * 864e5 ? end : 0);
    f.location = cleanLocation(b.location, r);
    f.repeat = ['none', 'daily', 'weekly'].includes(b.repeat) ? b.repeat : 'none';
    return f;
  }
  const offsetsOf = list => [...new Set((Array.isArray(list) ? list : []).map(Number).filter(n => REMINDER_OFFSETS.includes(n)))].sort((a, b) => a - b);
  function setRsvp(uid, ev, status, offsets) {
    const ps = tbl('event_participants'), rem = tbl('event_reminders');
    db().tables.event_participants = ps.filter(x => !(x.eventId === ev.id && x.userId === uid));
    db().tables.event_reminders = rem.filter(x => !(x.eventId === ev.id && x.userId === uid));
    if (status !== 'going' && status !== 'interested') return;
    tbl('event_participants').push({ id: crypto.randomUUID(), eventId: ev.id, userId: uid, status, at: now() });
    const offs = offsets === undefined ? [15] : offsetsOf(offsets);
    for (const o of offs) tbl('event_reminders').push({ id: crypto.randomUUID(), eventId: ev.id, userId: uid, offsetMin: o, sent: false });
  }
  function createEvent(uid, r, b) {
    const title = clip(b.title, 80), at = Number(b.at);
    if (!title) return { error: 'Titel fehlt.' };
    if (!(at > now())) return { error: 'Der Zeitpunkt muss in der Zukunft liegen.' };
    if (db().events.length >= LIM.events) return { error: 'Zu viele Termine.' };
    const ev = { id: crypto.randomUUID(), roomId: r.id, title, at, by: uid, ...eventFields(b, r, at) };
    db().events.push(ev); setRsvp(uid, ev, 'going', [15]);
    bus.emit('event.created', { roomId: r.id, title, by: uid });
    return { event: ev };
  }
  function updateEvent(uid, ev, b) {
    const r = room(ev.roomId); if (!r) return { error: 'Kanal fehlt.' };
    if (ev.by !== uid && !PE.can(uid, r.serverId, 'MANAGE_EVENTS', r.id)) return { status: 403, error: 'Keine Berechtigung.' };
    if ('title' in b) { const t = clip(b.title, 80); if (!t) return { error: 'Titel fehlt.' }; ev.title = t; }
    let at = ev.at;
    if ('at' in b) { at = Number(b.at); if (!(at > now())) return { error: 'Der Zeitpunkt muss in der Zukunft liegen.' }; }
    Object.assign(ev, eventFields({ description: 'description' in b ? b.description : ev.description, endAt: 'endAt' in b ? b.endAt : (ev.endAt ? ev.endAt + (at - ev.at) : 0), allDay: 'allDay' in b ? b.allDay : ev.allDay, location: 'location' in b ? b.location : ev.location, repeat: 'repeat' in b ? b.repeat : ev.repeat }, r, at));
    if (at !== ev.at) { ev.at = at; delete ev.r15; delete ev.r0; for (const x of tbl('event_reminders')) if (x.eventId === ev.id) x.sent = false; }
    return { event: ev };
  }
  const myReminders = uid => { const m = {}; for (const x of tbl('event_reminders')) if (x.userId === uid) (m[x.eventId] = m[x.eventId] || []).push(x.offsetMin); return Object.entries(m).map(([eventId, offsets]) => ({ eventId, offsets: offsets.sort((a, b) => a - b) })); };
  function dropEvent(ev) {
    db().events = db().events.filter(x => x !== ev);
    db().tables.event_participants = tbl('event_participants').filter(x => x.eventId !== ev.id);
    db().tables.event_reminders = tbl('event_reminders').filter(x => x.eventId !== ev.id);
  }
  // Wird alle paar Sekunden aufgerufen. Erinnert im Kanal und einzeln, wiederholt Serien, räumt Beendetes auf.
  // Gibt zurück, welche Kanäle ihre Event-Liste neu senden müssen.
  function tickEvents() {
    const t = now(), touched = new Set();
    for (const e of [...db().events]) {
      const r = room(e.roomId); if (!r) { dropEvent(e); continue; }
      const d = e.at - t, going = partsOf(e.id).filter(x => x.status === 'going').length;
      if (!e.r15 && d <= 15 * 60000 && d > 0) { e.r15 = 1; touched.add(e.roomId); postSystem(e.roomId, `Erinnerung: „${e.title}“ beginnt in ${Math.max(1, Math.round(d / 60000))} Minuten.${going ? ` ${going} ${going === 1 ? 'Person hat' : 'Personen haben'} zugesagt.` : ''}`); }
      if (!e.r0 && d <= 0 && d > -10 * 60000) {
        e.r0 = 1; touched.add(e.roomId);
        const v = e.location && e.location.type === 'voice' && room(e.location.roomId);
        postSystem(e.roomId, `Jetzt: „${e.title}“ beginnt.${v ? ` Treffpunkt: ${v.name} (Sprachkanal).` : e.location && e.location.type === 'text' ? ` Ort: ${e.location.text}.` : ''}`);
      }
      for (const x of tbl('event_reminders')) {
        if (x.eventId !== e.id || x.sent || e.at - x.offsetMin * 60000 > t) continue;
        x.sent = true;
        if (t > e.at + 5 * 60000) continue; // Server war aus: keine verspäteten Erinnerungen
        const msg = { type: 'eventReminder', eventId: e.id, roomId: e.roomId, title: e.title, at: e.at, offsetMin: x.offsetMin };
        toUser(x.userId, msg);
        notifyPush(x.userId, { title: `Erinnerung: ${e.title}`, body: d > 60000 ? `Beginnt in ${Math.round(d / 60000)} Minuten` : 'Beginnt jetzt', roomId: e.roomId, url: `/?room=${encodeURIComponent(e.roomId)}` });
      }
      const end = e.endAt || e.at;
      if (e.repeat && e.repeat !== 'none') {
        if (t >= e.at + 10 * 60000) { // Start ist durch: nächste Runde planen
          const step = e.repeat === 'daily' ? 864e5 : 7 * 864e5, len = e.endAt ? e.endAt - e.at : 0;
          while (e.at <= t) e.at += step;
          e.endAt = len ? e.at + len : 0; delete e.r15; delete e.r0;
          for (const x of tbl('event_reminders')) if (x.eventId === e.id) x.sent = false;
          touched.add(e.roomId);
        }
      } else if (end < t - 6 * 3600000) { dropEvent(e); touched.add(e.roomId); }
    }
    return touched;
  }

  // ============================================================ Stage (Sprecher und Handzeichen)
  const stages = new Map(); // roomId -> { speakers:Set, hands:Map }
  const stageOf = rid => { let s = stages.get(rid); if (!s) stages.set(rid, s = { speakers: new Set(), hands: new Map() }); return s; };
  const isStageMod = (uid, r) => PE.can(uid, r.serverId, 'MUTE_MEMBERS', r.id);
  const isSpeaker = (uid, r) => isStageMod(uid, r) || stageOf(r.id).speakers.has(uid);
  function stageView(r, inCall) {
    const s = stageOf(r.id), users = inCall || [];
    return { roomId: r.id, speakers: users.filter(u => isSpeaker(u, r)), hands: [...s.hands.keys()].filter(u => users.includes(u)).sort((a, b) => s.hands.get(a) - s.hands.get(b)) };
  }
  function stageOp(uid, r, op, target, inCall) {
    if (!r || typeOf(r) !== 'stage') return { error: 'Das ist kein Stage-Kanal.' };
    const s = stageOf(r.id), users = inCall || [], mod = isStageMod(uid, r);
    if (op === 'hand') { if (!users.includes(uid)) return { error: 'Tritt zuerst der Stage bei.' }; if (isSpeaker(uid, r)) return { error: 'Du darfst schon sprechen.' }; if (s.hands.has(uid)) s.hands.delete(uid); else s.hands.set(uid, now()); }
    else if (op === 'invite') { if (!mod) return { error: 'Nur Moderatoren laden Sprecher ein.' }; if (!users.includes(target)) return { error: 'Die Person ist nicht in der Stage.' }; s.speakers.add(target); s.hands.delete(target); }
    else if (op === 'demote') { if (!mod && target !== uid) return { error: 'Nur Moderatoren können Sprecher zurückstufen.' }; s.speakers.delete(target); }
    else if (op === 'lower') { if (!mod) return { error: 'Keine Berechtigung.' }; s.hands.delete(target); }
    else return { error: 'Unbekannte Aktion.' };
    bus.emit('stage.updated', { roomId: r.id, by: uid, op });
    return { state: stageView(r, users) };
  }
  function stageLeave(uid, rid) { const s = stages.get(rid); if (!s) return; s.hands.delete(uid); s.speakers.delete(uid); }
  function stageClear(rid) { stages.delete(rid); }

  // ============================================================ Aufräumen
  function onRoomDropped(id) {
    const posts = postsOf(id).map(p => p.id);
    db().tables.forum_posts = tbl('forum_posts').filter(p => p.roomId !== id);
    db().tables.forum_tags = tbl('forum_tags').filter(t => t.roomId !== id);
    db().tables.forum_subscriptions = tbl('forum_subscriptions').filter(s => !posts.includes(s.postId));
    for (const e of db().events.filter(x => x.roomId === id)) dropEvent(e);
    for (const r of db().rooms) if (r.followers) r.followers = r.followers.filter(f => f.roomId !== id);
    for (const c of tbl('communities')) { if (c.welcome) c.welcome.channels = (c.welcome.channels || []).filter(x => x.roomId !== id); }
    for (const s of tbl('community_settings')) if (s.systemChannelId === id) s.systemChannelId = null;
    // Events, die einen Sprachkanal als Treffpunkt hatten
    for (const e of db().events) if (e.location && e.location.type === 'voice' && e.location.roomId === id) e.location = null;
    stages.delete(id);
  }
  function onServerDropped(id) {
    db().tables.communities = tbl('communities').filter(c => c.serverId !== id);
    db().tables.community_settings = tbl('community_settings').filter(s => s.serverId !== id);
  }
  function onUserRemoved(uid) {
    for (const c of tbl('communities')) c.boosts = (c.boosts || []).filter(b => b.userId !== uid);
    db().tables.forum_subscriptions = tbl('forum_subscriptions').filter(s => s.userId !== uid);
    db().tables.event_participants = tbl('event_participants').filter(x => x.userId !== uid);
    db().tables.event_reminders = tbl('event_reminders').filter(x => x.userId !== uid);
    for (const e of db().events) if (e.by === uid) e.by = null;
  }
  // Wer einen Server verlässt oder entfernt wird: Boost zurück, Abos und Zusagen dieses Servers weg.
  function onLeft({ serverId, userId }) {
    const c = getCommunity(serverId); if (c) c.boosts = (c.boosts || []).filter(b => b.userId !== userId);
    const rids = new Set(roomsOf(serverId).map(r => r.id)), posts = tbl('forum_posts').filter(p => rids.has(p.roomId)).map(p => p.id);
    db().tables.forum_subscriptions = tbl('forum_subscriptions').filter(s => !(s.userId === userId && posts.includes(s.postId)));
    const evs = new Set(db().events.filter(e => rids.has(e.roomId)).map(e => e.id));
    db().tables.event_participants = tbl('event_participants').filter(x => !(x.userId === userId && evs.has(x.eventId)));
    db().tables.event_reminders = tbl('event_reminders').filter(x => !(x.userId === userId && evs.has(x.eventId)));
    for (const r of roomsOf(serverId)) stageLeave(userId, r.id);
  }
  // Forumbeiträge dürfen nicht durch die Begrenzung auf 20 000 Nachrichten verschwinden: gekürzt wird zuerst anderswo.
  function trimMessages(limit = 20000) {
    const d = db(); if (d.messages.length <= limit) return 0;
    const keepRooms = new Set(d.rooms.filter(r => typeOf(r) === 'forum').map(r => r.id));
    let drop = d.messages.length - limit; const out = [];
    for (const m of d.messages) { if (drop > 0 && !keepRooms.has(m.roomId)) { drop--; continue; } out.push(m); }
    const n = d.messages.length - out.length; d.messages = out; return n;
  }

  function init() {
    bus.on('member.joined', onJoined);
    bus.on('member.left', onLeft);
  }

  return {
    ROOM_TYPES, DEFAULT_CATEGORY, BOOST_LEVELS, BOOST_SLOTS, REMINDER_OFFSETS, SAFE_SELF_PERMS, LIM, IMG,
    init, typeOf, isVoice, catKey, categories,
    getCommunity, getSettings, levelOf, perksOf, roleLimit, canVanity, userBoostCount, pendingFor, publicInfo, imageOf,
    updateCommunity, completeOnboarding, gate, boost, onJoined, discover, systemRoomOf, isSafeRole,
    createRoom, applyRoomSettings, nextPosition, moveRoom, moveCategory, renameCategory, canPost,
    follow, publish, roomView,
    forumFor, createPost, onForumReply, onMessagesRemoved, updatePost, setForumTags, subscribe, subscribed, mySubs, postView, postsOf, tagsOf,
    eventView, createEvent, updateEvent, setRsvp, myReminders, dropEvent, tickEvents, partsOf,
    stageView, stageOp, stageLeave, stageClear, isSpeaker, isStageMod,
    onRoomDropped, onServerDropped, onUserRemoved, onLeft, trimMessages
  };
}
module.exports = { createCommunity, ROOM_TYPES, BOOST_LEVELS, BOOST_SLOTS, SAFE_SELF_PERMS, REMINDER_OFFSETS };
