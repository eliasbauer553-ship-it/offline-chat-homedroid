'use strict';
// Schema-Registry der JSON-Datenbank. Die Datenhaltung bleibt eine JSON-Datei (kein nativer SQLite-Baustein,
// siehe docs/IMPLEMENTATION_STATUS.md). Die Registry ersetzt, was SQL über Tabellen, Indizes und Fremdschlüssel
// leistet: sie beschreibt jede Sammlung, ihren Primärschlüssel, die In-Memory-Indizes und die Verweise.
//
// loc:  'root'   = db[name]        (bestehende Sammlungen)
//       'tables' = db.tables[name] (neu ab Phase 2, Namen wie im Plan, Abschnitt 16)
// fks:  Verweis auf eine andere Sammlung. allow = zulässige Sonderwerte (z. B. 'system'), nullable = leer erlaubt,
//       soft = Verweis darf ins Leere zeigen (Beiträge gelöschter Nutzer bleiben bewusst erhalten).
// since: Phase, ab der die Sammlung genutzt wird (nur Dokumentation).
const COLLECTIONS = {
  users:         { loc: 'root', pk: 'id', indexes: ['username'], unique: ['username'], desc: 'Konten' },
  rooms:         { loc: 'root', pk: 'id', indexes: ['serverId'], fks: [{ field: 'serverId', ref: 'servers', nullable: true }], desc: 'Kanäle und Direktnachrichten (dm = [userId, userId])' },
  messages:      { loc: 'root', pk: 'id', indexes: ['roomId', 'userId'], fks: [{ field: 'roomId', ref: 'rooms' }, { field: 'userId', ref: 'users', allow: ['system'], soft: true }], desc: 'Alle Nachrichten (auch DMs)' },
  files:         { loc: 'root', pk: 'id', indexes: ['roomId'], fks: [{ field: 'roomId', ref: 'rooms' }, { field: 'userId', ref: 'users', nullable: true, soft: true }], desc: 'Datei-Metadaten (Inhalt in data/uploads)' },
  polls:         { loc: 'root', pk: 'id', indexes: ['roomId'], fks: [{ field: 'roomId', ref: 'rooms' }], desc: 'Umfragen' },
  subscriptions: { loc: 'root', pk: 'id', indexes: ['userId'], fks: [{ field: 'userId', ref: 'users' }], desc: 'Web-Push-Abos' },
  servers:       { loc: 'root', pk: 'id', fks: [{ field: 'ownerId', ref: 'users', nullable: true }], desc: 'Server inkl. eingebetteter Rollen (roles), Mitglieder (members), Einladungen (invites), everyone, categoryOverrides' },
  events:        { loc: 'root', pk: 'id', indexes: ['roomId'], fks: [{ field: 'roomId', ref: 'rooms' }, { field: 'by', ref: 'users', nullable: true, soft: true }], desc: 'Kalender-/Kanal-Events' },
  auditLog:      { loc: 'root', pk: 'seq', indexes: ['serverId'], desc: 'Audit-Log mit HMAC-Hash-Kette (Plan: audit_logs)' },

  // Neu ab Phase 2: leer angelegt, damit spätere Phasen keine Strukturänderung am Dateiformat brauchen.
  voice_rooms:        { loc: 'tables', pk: 'id', since: 7, fks: [{ field: 'roomId', ref: 'rooms' }], desc: 'Sprachkanal-Einstellungen (Limits, Bitrate)' },
  voice_sessions:     { loc: 'tables', pk: 'id', since: 7, fks: [{ field: 'roomId', ref: 'rooms' }], desc: 'Laufende/vergangene Sprachsitzungen' },
  voice_participants: { loc: 'tables', pk: 'id', since: 7, fks: [{ field: 'sessionId', ref: 'voice_sessions' }, { field: 'userId', ref: 'users' }], desc: 'Teilnehmer je Sitzung' },
  communities:        { loc: 'tables', pk: 'id', since: 3, fks: [{ field: 'serverId', ref: 'servers' }], desc: 'Community-Daten eines Servers (Banner, Level, Onboarding)' },
  community_settings: { loc: 'tables', pk: 'serverId', since: 3, fks: [{ field: 'serverId', ref: 'servers' }], desc: 'Community-/Moderationseinstellungen' },
  forum_posts:        { loc: 'tables', pk: 'id', since: 3, indexes: ['roomId'], fks: [{ field: 'roomId', ref: 'rooms' }, { field: 'userId', ref: 'users', soft: true }], desc: 'Forenbeiträge (Startnachricht in messages, Antworten = Nachrichten mit parentId)' },
  forum_tags:         { loc: 'tables', pk: 'id', since: 3, fks: [{ field: 'roomId', ref: 'rooms' }], desc: 'Forum-Tags' },
  forum_subscriptions:{ loc: 'tables', pk: 'id', since: 3, fks: [{ field: 'postId', ref: 'forum_posts' }, { field: 'userId', ref: 'users' }], desc: 'Beitrags-Abos' },
  event_participants: { loc: 'tables', pk: 'id', since: 3, fks: [{ field: 'eventId', ref: 'events' }, { field: 'userId', ref: 'users' }], desc: 'Zusagen zu Events' },
  event_reminders:    { loc: 'tables', pk: 'id', since: 3, fks: [{ field: 'eventId', ref: 'events' }], desc: 'Erinnerungen' },
  friends:            { loc: 'tables', pk: 'id', since: 4, fks: [{ field: 'a', ref: 'users' }, { field: 'b', ref: 'users' }], desc: 'Freundschaften' },
  friend_requests:    { loc: 'tables', pk: 'id', since: 4, fks: [{ field: 'from', ref: 'users' }, { field: 'to', ref: 'users' }], desc: 'Freundschaftsanfragen' },
  blocked_users:      { loc: 'tables', pk: 'id', since: 4, fks: [{ field: 'userId', ref: 'users' }, { field: 'targetId', ref: 'users' }], desc: 'Blockiert/ignoriert' },
  drafts:             { loc: 'tables', pk: 'id', since: 5, fks: [{ field: 'userId', ref: 'users' }, { field: 'roomId', ref: 'rooms' }], desc: 'Geräteübergreifende Entwürfe je Nutzer und Kanal' },
  message_threads:    { loc: 'tables', pk: 'rootId', since: 5, fks: [{ field: 'rootId', ref: 'messages' }, { field: 'roomId', ref: 'rooms' }], desc: 'Thread-Metadaten und Archivstatus' },
  custom_emojis:      { loc: 'tables', pk: 'id', since: 5, fks: [{ field: 'serverId', ref: 'servers', nullable: true }], desc: 'Eigene Emojis' },
  stickers:           { loc: 'tables', pk: 'id', since: 5, desc: 'Sticker' },
  sticker_packs:      { loc: 'tables', pk: 'id', since: 5, desc: 'Sticker-Pakete' },
  warnings:           { loc: 'tables', pk: 'id', since: 6, fks: [{ field: 'serverId', ref: 'servers' }, { field: 'userId', ref: 'users' }], desc: 'Verwarnungen' },
  bans:               { loc: 'tables', pk: 'id', since: 6, fks: [{ field: 'serverId', ref: 'servers' }, { field: 'userId', ref: 'users' }], desc: 'Sperren' },
  timeouts:           { loc: 'tables', pk: 'id', since: 6, fks: [{ field: 'serverId', ref: 'servers' }, { field: 'userId', ref: 'users' }], desc: 'Zeitliche Sperren' },
  reports:            { loc: 'tables', pk: 'id', since: 6, desc: 'Meldungen von Nachrichten/Nutzern' },
  automod_rules:      { loc: 'tables', pk: 'id', since: 6, fks: [{ field: 'serverId', ref: 'servers' }], desc: 'Automod-Regeln' },
  bots:               { loc: 'tables', pk: 'id', since: 8, desc: 'Bot-Konten' },
  bot_commands:       { loc: 'tables', pk: 'id', since: 8, fks: [{ field: 'botId', ref: 'bots' }], desc: 'Registrierte Befehle' },
  bot_permissions:    { loc: 'tables', pk: 'id', since: 8, fks: [{ field: 'botId', ref: 'bots' }], desc: 'Bot-Rechte' },
  bot_installs:       { loc: 'tables', pk: 'id', since: 8, fks: [{ field: 'botId', ref: 'bots' }, { field: 'serverId', ref: 'servers' }], desc: 'Installationen pro Server' },
  user_themes:        { loc: 'tables', pk: 'id', since: 9, fks: [{ field: 'userId', ref: 'users' }], desc: 'Themes' },
  user_settings:      { loc: 'tables', pk: 'userId', since: 9, fks: [{ field: 'userId', ref: 'users' }], desc: 'Persönliche Einstellungen' },
  server_profiles:    { loc: 'tables', pk: 'id', since: 9, fks: [{ field: 'serverId', ref: 'servers' }, { field: 'userId', ref: 'users' }], desc: 'Serverspezifische Profile' }
};

// Im Plan genannte Tabellen, die bewusst NICHT als eigene Sammlung existieren (Begründung siehe DATABASE_SCHEMA.md).
const EMBEDDED = {
  roles: 'servers[].roles', role_permissions: 'servers[].roles[].perms', permissions: 'src/permissions/permissions.js (PERMS)',
  channel_overrides: 'rooms[].overrides und servers[].categoryOverrides', invites: 'db.invites (global) und servers[].invites',
  audit_logs: 'db.auditLog'
};
const SKIPPED = {
  dm_messages: 'Direktnachrichten bleiben Räume mit dm=[a,b]; Nachrichten liegen in db.messages (Plan: keine zweite Nachrichtendatenbank).',
  dm_conversations: 'Wird in Phase 4 als Raum-Erweiterung (Gruppen-DM) umgesetzt, nicht als zweites System.',
  dm_members: 'siehe dm_conversations'
};

function names(loc) { return Object.keys(COLLECTIONS).filter(n => COLLECTIONS[n].loc === loc); }
function getColl(db, name) {
  const c = COLLECTIONS[name]; if (!c) return undefined;
  return c.loc === 'tables' ? (db.tables || {})[name] : db[name];
}
module.exports = { COLLECTIONS, EMBEDDED, SKIPPED, names, getColl };
