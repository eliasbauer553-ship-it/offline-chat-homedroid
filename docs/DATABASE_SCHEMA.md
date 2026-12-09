# Datenbankschema (Schema-Version 5)

Die Datenhaltung bleibt eine JSON-Datei (`data/database.json`, im RAM, atomar gespeichert). Ein Wechsel zu SQLite wäre ein natives Modul und ist ohne Gerätetest laut Plan verboten. Die Registry `src/core/schema.js` ersetzt Tabellen, Indizes und Fremdschlüssel; `src/core/db-index.js` liefert die Indizes und die Verweisprüfung (`GET /api/admin/integrity`).

## Migrationen
`db.schemaVersion` (fehlend = 1, Stand v7.0). Beim Start laufen alle ausstehenden Schritte aus `src/core/migrations.js`. Vorher wird `database.json` nach `backups/pre-migration-vX-to-vY-<Zeit>.json` kopiert (die letzten 5 bleiben). Scheitert ein Schritt, startet der Server nicht und `database.json` bleibt unverändert. Jeder Schritt ist wiederholbar. Verwaiste Daten werden nach `db.quarantine` verschoben, nie gelöscht.

| Version | Name | Inhalt |
|---|---|---|
| 1 | Basis | Stand v7.0 (`normalizeDb`) |
| 2 | rollen-v2 | Alte Rechte `manage/moderate/invite` → neue Rechte, Rang pro Rolle, `everyone`, `categoryOverrides` |
| 3 | audit-hash-kette | `db.auditLog` mit HMAC-Kette; altes `db.audit` bleibt erhalten und wird übernommen |
| 4 | tabellen-geruest | Leere Sammlungen unter `db.tables` für spätere Phasen |
| 5 | verweise-pruefen | Verwaiste Raum-Verweise → Quarantäne, tote Mitglieder-/Rollenverweise bereinigt |

## Sammlungen
| Name | Ort | Primärschlüssel | Indizes | Verweise | Ab Phase | Beschreibung |
|---|---|---|---|---|---|---|
| users | db.users | id | username | – | bestehend | Konten |
| rooms | db.rooms | id | serverId | serverId→servers | bestehend | Kanäle und Direktnachrichten (dm = [userId, userId]) |
| messages | db.messages | id | roomId, userId | roomId→rooms, userId→users (weich) | bestehend | Alle Nachrichten (auch DMs) |
| files | db.files | id | roomId | roomId→rooms, userId→users (weich) | bestehend | Datei-Metadaten (Inhalt in data/uploads) |
| polls | db.polls | id | roomId | roomId→rooms | bestehend | Umfragen |
| subscriptions | db.subscriptions | id | userId | userId→users | bestehend | Web-Push-Abos |
| servers | db.servers | id | – | ownerId→users | bestehend | Server inkl. eingebetteter Rollen (roles), Mitglieder (members), Einladungen (invites), everyone, categoryOverrides |
| events | db.events | id | roomId | roomId→rooms, by→users (weich) | bestehend | Kalender-/Kanal-Events |
| auditLog | db.auditLog | seq | serverId | – | bestehend | Audit-Log mit HMAC-Hash-Kette (Plan: audit_logs) |
| voice_rooms | db.tables.voice_rooms | id | – | roomId→rooms | 7 | Sprachkanal-Einstellungen (Limits, Bitrate) |
| voice_sessions | db.tables.voice_sessions | id | – | roomId→rooms | 7 | Laufende/vergangene Sprachsitzungen |
| voice_participants | db.tables.voice_participants | id | – | sessionId→voice_sessions, userId→users | 7 | Teilnehmer je Sitzung |
| communities | db.tables.communities | id | – | serverId→servers | 3 | Community-Daten eines Servers (Banner, Level, Onboarding) |
| community_settings | db.tables.community_settings | serverId | – | serverId→servers | 3 | Community-/Moderationseinstellungen |
| forum_posts | db.tables.forum_posts | id | roomId | roomId→rooms, userId→users | 3 | Forenbeiträge |
| forum_tags | db.tables.forum_tags | id | – | roomId→rooms | 3 | Forum-Tags |
| forum_subscriptions | db.tables.forum_subscriptions | id | – | postId→forum_posts, userId→users | 3 | Beitrags-Abos |
| event_participants | db.tables.event_participants | id | – | eventId→events, userId→users | 3 | Zusagen zu Events |
| event_reminders | db.tables.event_reminders | id | – | eventId→events | 3 | Erinnerungen |
| friends | db.tables.friends | id | – | a→users, b→users | 4 | Freundschaften |
| friend_requests | db.tables.friend_requests | id | – | from→users, to→users | 4 | Freundschaftsanfragen |
| blocked_users | db.tables.blocked_users | id | – | userId→users, targetId→users | 4 | Blockiert/ignoriert |
| custom_emojis | db.tables.custom_emojis | id | – | serverId→servers | 5 | Eigene Emojis |
| stickers | db.tables.stickers | id | – | – | 5 | Sticker |
| sticker_packs | db.tables.sticker_packs | id | – | – | 5 | Sticker-Pakete |
| warnings | db.tables.warnings | id | – | serverId→servers, userId→users | 6 | Verwarnungen |
| bans | db.tables.bans | id | – | serverId→servers, userId→users | 6 | Sperren |
| timeouts | db.tables.timeouts | id | – | serverId→servers, userId→users | 6 | Zeitliche Sperren |
| reports | db.tables.reports | id | – | – | 6 | Meldungen von Nachrichten/Nutzern |
| automod_rules | db.tables.automod_rules | id | – | serverId→servers | 6 | Automod-Regeln |
| bots | db.tables.bots | id | – | – | 8 | Bot-Konten |
| bot_commands | db.tables.bot_commands | id | – | botId→bots | 8 | Registrierte Befehle |
| bot_permissions | db.tables.bot_permissions | id | – | botId→bots | 8 | Bot-Rechte |
| bot_installs | db.tables.bot_installs | id | – | botId→bots, serverId→servers | 8 | Installationen pro Server |
| user_themes | db.tables.user_themes | id | – | userId→users | 9 | Themes |
| user_settings | db.tables.user_settings | userId | – | userId→users | 9 | Persönliche Einstellungen |
| server_profiles | db.tables.server_profiles | id | – | serverId→servers, userId→users | 9 | Serverspezifische Profile |

## Tabellen aus dem Plan ohne eigene Sammlung
- **roles**: servers[].roles
- **role_permissions**: servers[].roles[].perms
- **permissions**: src/permissions/permissions.js (PERMS)
- **channel_overrides**: rooms[].overrides und servers[].categoryOverrides
- **invites**: db.invites (global) und servers[].invites
- **audit_logs**: db.auditLog

## Bewusst nicht angelegt
- **dm_messages**: Direktnachrichten bleiben Räume mit dm=[a,b]; Nachrichten liegen in db.messages (Plan: keine zweite Nachrichtendatenbank).
- **dm_conversations**: Wird in Phase 4 als Raum-Erweiterung (Gruppen-DM) umgesetzt, nicht als zweites System.
- **dm_members**: siehe dm_conversations

## Index-Gültigkeit
Index-Maps prüfen Array-Referenz, Länge, erstes und letztes Element. Wer ein Element in place austauscht (gleiche Länge), muss `invalidate(name)` aufrufen.


## Migration 6 – community-grundlagen (Phase 3)
- `rooms.type` (`text|announcement|forum|media|voice|stage`), `rooms.position`, `rooms.userLimit` (Sprache/Stage), `rooms.forum {requireTag, guidelines, sort}`, `rooms.followers [{roomId, by, at}]` (Ankündigungen).
- `servers.categoryOrder []`, `servers.members[uid].joinedAt|rulesAcceptedAt|onboardedAt`.
- **communities** (eine Zeile je Server): `enabled, icon, banner, iconV, bannerV, description, tags, rules, welcome {title,text,channels}, onboarding {enabled, questions[{id,title,multi,options[{id,label,roleIds}]}]}, boosts [{userId, at}]`.
- **community_settings**: `systemChannelId, joinMessages, requireRules, boostMessages`.
- **forum_posts**: `roomId, userId, title, tagIds, messageId (Startnachricht in messages), createdAt, lastActivityAt, replyCount, lastReplyBy, pinned, locked, resolved, participants`. Antworten sind Nachrichten mit `parentId = messageId`. `userId` ist ein weicher Verweis, damit Beiträge gelöschter Nutzer bleiben.
- **forum_tags**: `roomId, name, color`. **forum_subscriptions**: `postId, userId`.
- **events** (bestehend) erweitert: `description, endAt, location {type:'voice'|'text'}, repeat`. **event_participants**: `eventId, userId, status (going|interested)`. **event_reminders**: `eventId, userId, offsetMin, sent`.
- Bilder (Symbol, Banner) liegen als verkleinerte Daten-URL in `communities`; ausgeliefert werden sie über `/api/community/image` mit Versionsnummer und Cache.
