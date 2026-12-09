# Rechte (Permission Engine)

Eine Stelle berechnet Rechte: `src/permissions/permissions.js`, Funktion `effective()`. Geprüft wird nur im Backend.

## Berechnung
1. Besitzer des Servers und globale Administratoren: alle Rechte.
2. Nicht-Mitglieder: keine Rechte.
3. Basis = `@everyone`-Rechte des Servers + Rechte aller Rollen des Mitglieds.
4. Hat die Basis `ADMINISTRATOR`: alle Rechte.
5. Kategorie-Überschreibungen, dann Kanal-Überschreibungen. Je Ebene: `@everyone` → Rollen (Verweigern vor Erlauben) → Mitglied.
6. Kanal sichtbar: Mitglied des Servers, bei privatem Kanal auf der Liste oder `MANAGE_CHANNELS`, und `READ_MESSAGES`.

Überschreibungen dürfen nur kanalbezogene Rechte enthalten (Spalte „Kanal“). Ein Verweigern gilt auch für Kanalverwalter; nur Besitzer, globale Admins und `ADMINISTRATOR` umgehen es.

## Rollen-Hierarchie
Jede Rolle hat einen Rang 1..n (höher = mächtiger). Wer nicht Besitzer/Admin ist, darf nur Rollen und Mitglieder verwalten, die unter seiner höchsten Rolle stehen, nur Rechte vergeben, die er selbst hat, und sich selbst keine Rollen geben. Der Besitzer ist nie angreifbar. `ADMINISTRATOR` kann nicht für `@everyone` gelten.

## Rechte
| Schlüssel | Gruppe | Kanal | Beschreibung |
|---|---|---|---|
| ADMINISTRATOR | server | – | Administrator: Hat alle Rechte, umgeht Kanalregeln |
| MANAGE_SERVER | server | – | Server verwalten: Name, Farbe, Sichtbarkeit ändern |
| MANAGE_CHANNELS | server | – | Kanäle verwalten: Kanäle erstellen, ändern, löschen; private Kanäle sehen |
| MANAGE_ROLES | server | – | Rollen verwalten: Rollen und Kanalrechte bearbeiten, Rollen vergeben (nur unterhalb der eigenen Rolle) |
| MANAGE_EVENTS | server | – | Events verwalten: Events anderer bearbeiten und löschen |
| MANAGE_WEBHOOKS | server | – | Webhooks verwalten: Webhooks anlegen (ab Phase 8) |
| MANAGE_BOTS | server | – | Bots verwalten: Bots installieren und einstellen (ab Phase 8) |
| VIEW_AUDIT_LOG | server | – | Audit-Log einsehen: Protokoll der Verwaltungsaktionen lesen |
| CREATE_INVITE | server | – | Einladen: Einladungscodes erstellen, Nutzer hinzufügen |
| MANAGE_MEMBERS | members | – | Mitglieder verwalten: Mitglieder bearbeiten |
| KICK_MEMBERS | members | – | Mitglieder entfernen: Mitglieder vom Server werfen |
| BAN_MEMBERS | members | – | Mitglieder sperren: Sperren und Entsperren (ab Phase 6) |
| MODERATE_MEMBERS | members | – | Mitglieder moderieren: Timeouts und Verwarnungen (ab Phase 6) |
| READ_MESSAGES | text | ja | Kanal sehen und lesen: Kanal und Verlauf sehen |
| SEND_MESSAGES | text | ja | Nachrichten senden: In Kanälen schreiben |
| MANAGE_MESSAGES | text | ja | Nachrichten verwalten: Fremde Nachrichten löschen, anheften; Schreibschutz und Langsammodus umgehen |
| ATTACH_FILES | text | ja | Dateien anhängen: Dateien hochladen |
| EMBED_LINKS | text | ja | Links einbetten: Link-Vorschauen (ab Phase 5) |
| ADD_REACTIONS | text | ja | Reaktionen hinzufügen: Mit Emojis reagieren |
| USE_EXTERNAL_EMOJIS | text | ja | Emojis anderer Server nutzen: Ab Phase 5 |
| CONNECT_VOICE | voice | ja | Anrufen beitreten: Sprach-/Videoanruf betreten |
| SPEAK | voice | ja | Sprechen: Mikrofon im Anruf nutzen |
| STREAM | voice | ja | Bildschirm teilen / Go Live: Ab Phase 7 |
| USE_VIDEO | voice | ja | Kamera nutzen: Ab Phase 7 |
| MUTE_MEMBERS | voice | ja | Teilnehmer stummschalten: Andere im Anruf stummschalten |
| MOVE_MEMBERS | voice | ja | Teilnehmer verschieben: Andere in einen anderen Anruf verschieben |

`CREATE_INVITE` ist eine Ergänzung zu den 25 Rechten des Plans, weil das alte Recht `invite` sonst keine Entsprechung hätte.

## Alte Rechte
| Alt | Neu |
|---|---|
| manage | MANAGE_SERVER, MANAGE_CHANNELS, MANAGE_ROLES, MANAGE_MEMBERS, KICK_MEMBERS |
| moderate | MANAGE_MESSAGES, MODERATE_MEMBERS, MUTE_MEMBERS, MANAGE_EVENTS |
| invite | CREATE_INVITE |

Alte `can(uid, serverId, 'manage'|'moderate'|'invite')`-Aufrufe (z. B. `office.js`) prüfen stellvertretend `MANAGE_SERVER`, `MANAGE_MESSAGES`, `CREATE_INVITE`.

Standard für `@everyone`: READ_MESSAGES, SEND_MESSAGES, ATTACH_FILES, EMBED_LINKS, ADD_REACTIONS, USE_EXTERNAL_EMOJIS, CONNECT_VOICE, SPEAK, STREAM, USE_VIDEO.

## Wo geprüft wird (Phase 2)
- Senden (`SEND_MESSAGES`, Schreibschutz), Reaktionen (`ADD_REACTIONS`), Upload (`ATTACH_FILES` + Senden), Anruf beitreten (`CONNECT_VOICE`), Nachrichten löschen/anheften (`MANAGE_MESSAGES`), Events (`MANAGE_EVENTS`), Kanäle (`MANAGE_CHANNELS`), Server (`MANAGE_SERVER`), Rollen/Mitglieder (`MANAGE_ROLES`, `KICK_MEMBERS`, Rang), Audit-Log (`VIEW_AUDIT_LOG`).
- Noch nicht durchgesetzt, weil die Funktion fehlt: `BAN_MEMBERS`, `MODERATE_MEMBERS` (Phase 6), `SPEAK`, `STREAM`, `USE_VIDEO`, `MUTE_MEMBERS`, `MOVE_MEMBERS` (Phase 7), `EMBED_LINKS`, `USE_EXTERNAL_EMOJIS` (Phase 5), `MANAGE_WEBHOOKS`, `MANAGE_BOTS` (Phase 8).

## Neue Endpunkte
| Methode | Pfad | Zweck |
|---|---|---|
| GET | /api/permissions/meta | Liste der Rechte, Gruppen, kanalbezogene Rechte |
| GET | /api/permissions/me?server=&room= | Eigene wirksame Rechte |
| POST | /api/servers/role | action: save (Standard), delete, move (dir up/down), everyone |
| POST | /api/rooms/overrides | `{roomId, overrides:[{type:role/member,id,allow,deny}]}` (MANAGE_ROLES + MANAGE_CHANNELS) |
| POST | /api/servers/category-overrides | wie oben, `{serverId, category, overrides}` |
| GET | /api/audit?server= | Audit-Einträge eines Servers (VIEW_AUDIT_LOG); ohne Parameter nur Admin |
| GET | /api/audit/verify | Prüft die Hash-Kette (Admin) |
| GET | /api/admin/integrity | Schema, Migrationen, Verweisprobleme (Admin) |

## Event-Bus
`src/core/event-bus.js`: `on/once/off/emit`, Muster `message.*` und `*`. Ausgelöst werden in Phase 2: message.created/deleted, member.joined/left, role.created/updated/deleted/assigned, channel.updated/deleted/overrides.updated, server.created/updated/deleted, voice.joined, event.created, audit.appended, schema.migrated.

## Audit-Log
HMAC-SHA256-Kette, Schlüssel in `data/audit.key`. Erkennt Änderung, Löschung und Einfügen; verhindert sie nicht. Wer Datenbank und Schlüssel besitzt, kann die Kette neu berechnen. Bei verlorenem Schlüssel meldet `verify` „key-mismatch“. Bis 5000 Einträge, ältere werden ausgelagert, die Kette läuft über `auditBase` weiter.


## Phase 3: Wo welches Recht greift
| Aktion | Recht |
|---|---|
| Kanal erstellen, ordnen, Kategorie umbenennen, Forum-Tags, Ankündigungen folgen (Zielkanal) | Kanäle verwalten |
| Community-Profil, Willkommen, Regeln, Systemkanal, Banner | Server verwalten (Banner zusätzlich Boost-Stufe 1) |
| Onboarding-Fragen ändern | Server verwalten **und** Rollen verwalten |
| In Ankündigungskanälen schreiben, Ankündigung veröffentlichen | Nachrichten verwalten |
| Forenbeitrag anheften/sperren/fremden löschen | Nachrichten verwalten (Autor darf eigenen bearbeiten, erledigen, löschen) |
| In gesperrtem Forenbeitrag antworten | Nachrichten verwalten |
| Stage: Sprecher einladen/zurückstufen | Mitglieder stummschalten |
| Fremde Termine ändern/löschen | Events verwalten |
| Boost, Willkommen abschließen | Mitglied des Servers |
Zusätzlich: Wer die Regeln noch nicht akzeptiert hat (wenn der Server das verlangt), darf lesen, aber nicht schreiben, hochladen, reagieren, Umfragen erstellen oder Anrufen beitreten. Server-Besitzer und Admins sind ausgenommen.
