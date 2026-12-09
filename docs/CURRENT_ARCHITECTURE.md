# Aktuelle Architektur (Stand: v7.0, Bestandsaufnahme Phase 1)

## Start und Laufzeit
- `index.js`: Einstiegspunkt für die App "Node JS Server" (Port 3000). Fängt Startfehler ab und zeigt sie als Textseite.
- `server.js` (631 Zeilen, sehr dicht geschrieben): HTTP + HTTPS auf **demselben Port**, REST unter `/api/*`, WebSocket über `ws` (`noServer`, `maxPayload` 64 KB), statische Auslieferung aus `public/`.
- Zusatzmodule (Factory-Funktionen, bekommen Hilfsfunktionen von server.js injiziert): `office.js`, `games.js`, `gamedata.js`, `docs.js`, `backup.js`, `cert.js`.

## Datenhaltung
- **Keine SQL-Datenbank.** Alles liegt als ein Objekt `db` im RAM und wird als `data/database.json` gespeichert (`saveDb`).
- Sitzungen: `data/sessions.json` (Map Token → {userId, expires}), Token 32 Byte zufällig.
- Weitere Daten unter `data/`: `uploads/`, `office/`, `gamedata/`, `hofkoenig/`, `tls/`, `vapid.json`, `backups/`.
- Datenordner-Wahl: `DATA_DIR` → `<Projekt>/data` → `~/offline-chat-data` → Temp.
- Tabellen-Äquivalente in `db`: users, rooms, messages, polls, files, invites, servers (mit roles, members, invites), reads, notes, scheduled, audit, prefs, boards, events, wb (Whiteboard), office.
- `normalizeDb()` ergänzt fehlende Felder beim Start (eine Art Mini-Migration, aber ohne Versionsnummer).

## Authentifizierung
- Registrierung/Login per Passwort, `crypto.scrypt` (Salt pro Nutzer). Erstes Konto = Admin. Max. 50 Nutzer.
- Session-Token wird nach Login ausgegeben; `/api/*` (außer Login/Registrierung/Health/Config) verlangt gültige Sitzung (Zeile 314).
- Einladungscodes global (`db.invites`) und pro Server (`sv.invites`).

## Rechte
- `can(uid, serverId, perm)`: Admin und Server-Besitzer dürfen alles; sonst Rollen des Mitglieds mit String-Rechten `manage`, `moderate`, `invite`. Standardrollen: Admin, Moderator.
- Sichtbarkeit von Räumen: `vis(uid)` (Mitgliedschaft im Server, private Räume, DMs). Zugriff: `canAccess(uid, roomId)`.
- Prüfung läuft im Backend. Es gibt noch **keine** Rechte-Engine mit den 25 Rechten aus dem Plan, keine Kanal-Overrides, keine Rollenhierarchie.

## Echtzeit (WebSocket)
Eingehende Typen: message, edit, reaction, pin, poll, vote, typing, read, history, schedule/unschedule, pref, ping, notes, board, event, wbadd/wbupd/wbdel/wbget/wbclear/wblive, call, game. Ausgehend u. a.: presence, rooms, servers, file, notice, call-Signale.
- Räume pro Socket (`s.rooms`) steuern, wer Broadcasts bekommt.
- Es gibt keinen zentralen Event-Bus; `broadcast`, `toUser`, `postSystem` werden direkt aufgerufen.

## Sprach/Video (bereits vorhanden)
- Mesh-WebRTC, Signalisierung über denselben WebSocket (`calls` Map, `CALL_MAX` = 8), Client in `public/voice.js`. Kein STUN/TURN. Braucht HTTPS (`/zertifikat`, `/ca.crt`).

## Dateien
- `POST /api/upload?room=&name=` streamt in `data/uploads/<uuid>.part`, dann Umbenennen. Limit 25 MB. Zugriff über `/api/files/<id>` mit Raumprüfung. Dateityp nur über `mimeFromName`.

## Frontend
- Vanilla JS ohne Build: `app.js` (755 Zeilen), `extras.js`, `voice.js`, `gameshub.js`, `office-ui.js`, `qr.js`, `sw.js` (Service Worker), `style.css`.
- `public/office/` (gebaut, Univer), `public/games/`, `public/apps/apps.json` (App-Registry).
- `public/` ist ca. 82 MB; Rest des Projekts unter 1 MB.

## Start in der Hosting-App
- ZIP-Import, `index.js` als Einstieg, Port 3000.

## Nachtrag ab v7.1 (Phase 2)
- Neue Module unter `src/`: core/event-bus.js, core/schema.js, core/db-index.js, core/migrations.js, permissions/permissions.js, audit/audit.js.
- server.js startet: Datenbank laden → normalizeDb → Migrationen → Server. Rechte laufen nur noch über PE (Permission Engine); can() bleibt als Kompatibilitätsfunktion.
- Siehe DATABASE_SCHEMA.md und PERMISSIONS.md.
