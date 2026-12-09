# Änderungsprotokoll

## 8.5 – Große Spiele

- Serverautoritative 2D-Engine mit fester 20-Hz-Schleife; Clients senden nur Eingaben.
- Battlefront: Arena, Horde-Überleben, Koop-Plattformer, Draufsicht-Rennen und Frontline-Modus.
- Der beiliegende FrontWars-Quelltext wurde aus Lizenzgründen nicht übernommen (AGPL-3.0/teils NC-Assets); Battlefront ist eine eigenständige Implementierung.

## 8.3 – Befehle und App-Schnittstelle

- Slash-Befehle: `/help`, `/me`, `/shrug`, `/poll`, `/call`, `/office`, `/board`, `/sketch`, `/bookmark`.
- Rückwärtskompatible `OCAPP` v2 für Spiele, Office und Komuboard: Nachrichten versenden, Befehle, Lesezeichen und Funktionskennzeichen.
- Nachrichten als Zitat, Aufgabe oder Umfrage umwandeln; Zeichnung als echte PNG-Datei senden; lokale Lesezeichen.
- Komuboard-Schaltfläche im aktiven Anruf.

## 8.2 – Office 2.0

- Konfliktantworten enthalten Autor, Zeitpunkt und aktuelle Revision; der Editor bewahrt die eigene Fassung als Kopie oder lädt bewusst neu.
- Neue Office-Erwähnungen (`@benutzername`) lösen eine lokale Push-Mitteilung mit Deep-Link aus.
- Referentenansicht für Folien mit Sprechernotizen und Vorschau auf die nächste Folie.
- Tabellen- und Präsentationsdiagramme sowie PDF-Druckexport bleiben als echte Editor-Funktionen verfügbar.

## 8.1 – Persönliche Darstellung

- Persistente Themes (Mitternacht, Hell, OLED, Wald, Violett), Schrift, Dichte und reduzierte Bewegung.
- Profilkarten mit Farbe, Karte-Stil, Pronomen und Profilbanner.
- Avatar- und Banner-Upload als validierte lokale PNG/JPEG/WebP-Datei mit automatischem Zuschnitt.

## 8.0 – Integration und Abnahme
- Release-Gate testet Migrationen aus jedem historischen Schema bis zum aktuellen Schema 9.
- Rechte-Gate prüft, dass Moderationsrechte nicht an normale Mitglieder gelangen.
- Backup-Rundreise erstellt ein echtes Archiv mit Datenbank und Upload und prüft dessen Wiederherstellbarkeit.
- Abnahmecheckliste für iPad Safari und Samsung/Android in `docs/DEVICE_TESTS_8.0.md`.

## 8.0 Beta 3 – Anrufe
- Geräteauswahl für Mikrofon und Kamera direkt im Anruf; Auswahl bleibt im Browser gespeichert.
- Push-to-Talk per Leertaste (mit sichtbarer Mikrofon-Alternative für Touch-Geräte).
- Das vorhandene WebRTC-Raster, Sprecher-Erkennung, Bildschirmteilen und Stage-Modus wurden für die neue Steuerung integriert.

## 8.0 Beta 1 – Nachrichten
- Datenmigration auf Schema 8: serverseitige Entwürfe, Thread-Metadaten und vorbereitete Sammlungen für servereigene Emojis und Sticker.
- Entwürfe werden pro Konto und Kanal auf dem Server gespeichert und zwischen Geräten synchronisiert.
- Threads führen Mitglieder, Antwortzahl und Aktivität, können benannt oder archiviert werden und werden nach sieben Tagen Inaktivität zur Archivierung vorbereitet.
- Umfragen unterstützen Mehrfachauswahl, Anonymität, Ablauf, Ergebnis-Sperre bis zur eigenen Abstimmung und Beenden durch die erstellende Person.
- Suche akzeptiert Filter `von:`, `in:`, `hat:datei`, `hat:bild`, `hat:link`, `nach:` und `vor:` zusätzlich zum Suchtext.
- Pins sind auf 50 pro Kanal begrenzt und behalten einen Zeitstempel.

## 7.9 – Social und Direktnachrichten
- **Gruppen-DMs:** bis zu zehn Mitglieder, Gruppenname, Eigentümerverwaltung und Verlassen.
- **Freunde:** Anfragen senden, annehmen, ablehnen, zurückziehen und entfernen.
- **Datenschutz und Nachrichtenanfragen:** persönliche DM-Regel (alle, gemeinsame Server, Freunde, niemand); Anfragen werden erst nach ausdrücklicher Annahme zu einer Unterhaltung.
- **Blockieren:** verhindert neue DMs und die Zustellung in DMs; blockierte Personen werden beim initialen Laden aus dem Verlauf ausgeblendet.
- **Profile:** Pronomen, Freitext-Status und Profilaktionen für Nachricht, Freundschaft und Blockieren.
- Versionierte Migration auf Schema 7 und Domänentests für Beziehungen, Anfragen, Blockieren und Gruppenrechte.

## 7.8 – Aufgaben-Board 2.0, Kalender, Whiteboard-Übernahme
- **Aufgaben-Board 2.0** (Vollbild, aus dem Werkzeuge-Menü): mehrere Boards pro Kanal mit Vorlagen (Kanban, Planung, Woche, Einkauf), beliebig viele Spalten (Farbe, Kartengrenze, verschieben), Karten mit Beschreibung, Fälligkeit, Priorität, Etiketten, Zuständigen, Checkliste und Kommentaren, Archiv, Ziehen und Ablegen mit Finger, Maus und Stift (am Touchscreen kurz gedrückt halten), Ansichten **Board, Liste und „Meine“** (über alle Kanäle), Filter und Suche.
- **Kein Überschreiben mehr:** Jede Änderung ist eine einzelne Operation, der Server ordnet sie. Gleichzeitiges Arbeiten bleibt konsistent (getestet). Das alte Board wird beim ersten Öffnen übernommen und bleibt unverändert erhalten.
- **Benachrichtigungen:** Zuweisung, Erwähnung (@name) in Kommentaren und Fälligkeit (ab 8 Uhr, einmal pro Karte und Tag, auch als Push, wenn eingerichtet).
- **Kalender** (Vollbild): Monats-, Wochen- und Agenda-Ansicht, Termine anlegen und bearbeiten mit Ende, Wiederholung (täglich, wöchentlich), Ort oder Sprachkanal und Beschreibung, Zusagen, Löschen. **Fällige Aufgaben** erscheinen im Kalender und öffnen die Karte. Umschaltbar zwischen diesem Kanal und allen Kanälen.
- **Whiteboard → Komuboard:** Im alten Whiteboard übernimmt der neue Knopf Striche, Formen, Pfeile, Texte und Notizen ins Komuboard (weiße Linien werden dunkel, damit sie auf dem hellen Brett sichtbar sind). Einmalig pro Kanal, das alte Whiteboard bleibt.
- Neu: `taskboard.js` (Server), `public/taskboard-ops.js`, `public/taskboard.js`, `public/taskboard.css`, `public/calendar.js`, `tests/taskboard.test.js`.
- Bekannte Grenzen: Die Auswahl „Zuständig“ zeigt alle Konten (der Server ignoriert Personen ohne Zugriff). Wiederkehrende Aufgaben, Datei-Anhänge an Karten, .ics-Import/Export und das Zusammenführen mit den Kalendern und Todo-Listen in taOS fehlen noch.

## 7.7.5 – Oberfläche aufgeräumt, iPad-Feinschliff (Plan: 7.75)
- **Kopfleiste:** nur noch Anruf, Werkzeuge, Suche, Mitglieder und „Mehr“. Erwähnungen, Angeheftetes, Dateien, Notizen, Export, Kanal-Einstellungen und Benachrichtigungen liegen im Menü „Mehr“ (mit Punkt, wenn dort etwas Neues wartet). Der Kanalname hat im Hochformat wieder Platz.
- **Eingabefeld:** „+“-Menü mit Datei hochladen, Foto aufnehmen, Video aufnehmen, Umfrage, Nachricht planen. Mikrofon, Emoji und Senden bleiben sichtbar.
- **Apps-Starter:** In der Serverleiste sitzen nur noch angeheftete Apps (Standard: Office, taOS, Komuboard) und ein Knopf „Apps“. Der Starter zeigt alle Apps und Spiele mit Suche; mit dem Stern heftest du bis zu 5 Apps an. Zeigt die Zahl der Mitspieler aus verborgenen Spielen am Knopf an.
- **Schnellsuche (Strg/Cmd+K) erweitert:** springt zu Kanälen, Personen (öffnet die Direktnachricht), Apps, Spielen und Aktionen. Taste „?“ zeigt die Tastenkürzel.
- **Einstellungen mit Reitern** (Darstellung, Benachrichtigungen, Geräte, Datensicherung, Konto, Verbindung) statt einer langen Seite.
- **iPad:** Eingabefelder mindestens 16 px (kein Zoomen mehr beim Tippen), Touch-Ziele mindestens 44 px, Layout folgt der Bildschirmtastatur (visualViewport), kein Überscrollen, „Bewegung reduzieren“ wird beachtet, Installations-Hinweis im Dialog „Verbindung und Funktionen“.
- **Design folgt dem System:** Wer das Design nie selbst umgeschaltet hat, bekommt hell oder dunkel passend zur Geräteeinstellung. Feste dunkle Flächen (Dateikarten, Reaktionen, Code, Notizen, Kanban) passen sich jetzt dem hellen Modus an.
- Neu: `public/shell.js`, `public/shell.css`.

## 7.7 – Datei-Betrachter und sichere Nachrichten
- **Foto-Betrachter** (Vollbild): Pinch-Zoom und Doppeltippen auf dem iPad, Mausrad und Doppelklick am Computer, Verschieben, Wischen oder Pfeiltasten zum Blättern durch alle Bilder des Kanals, Miniaturleiste, Drehen, Infozeile, Herunterladen, Wischen nach unten zum Schließen. Gilt für Bilder in Nachrichten und in der Dateiliste.
- **PDF-Betrachter** (eigener, mit pdf.js, komplett offline mitgeliefert): Seiten scrollen, Zoom (Knöpfe, Pinch, Strg+Mausrad, Doppeltippen, Seitenbreite, ganze Seite), Seitenzahl eingeben, Seitenübersicht mit Miniaturen, Gliederung (Inhaltsverzeichnis), Textsuche mit Hervorhebung, Text markieren und kopieren, dunkle Seiten, letzte Position wird gemerkt, Herunterladen.
- **HEIC-Fotos vom iPad** werden beim Hochladen in JPEG umgewandelt (damit sie auch auf Android erscheinen).
- **GoodNotes:** `.goodnotes`-Dateien werden als Notizbuch erkannt (Karte mit Hinweis, Download). PDF-Exporte aus GoodNotes erscheinen im neuen PDF-Betrachter. Das Format selbst wird nicht gelesen (nicht offen dokumentiert).
- **Sende-Warteschlange:** Nachrichten bekommen eine Kennung, erscheinen sofort als „Wird gesendet …“ und werden bei Verbindungsproblemen automatisch erneut gesendet (bis zu viermal), überstehen ein Neuladen und werden vom Server **nicht doppelt** angelegt. Bei endgültigem Misserfolg: „Nicht gesendet“ mit „Erneut senden“ und „Verwerfen“.
- Server liefert `.mjs`, `.wasm` und Schriftdateien aus und merkt sich Dateien unter `/vendor/` lange im Browser.
- Neu: `public/viewer.js`, `public/viewer.css`, `public/outbox.js`, `public/vendor/pdfjs/` (pdf.js 6.2, Apache-2.0).

## 7.6 – Sicherheit, Startcheck, HTTP-Betrieb
- **Startcheck und Notfall-Seite:** Fehlende Dateien, Bausteine, Speicherplatz, beschädigte Datenbank, belegter Port und Startabstürze werden vor oder beim Start erkannt und unter der Server-Adresse verständlich erklärt (statt „Server did not start“). Siehe `docs/UPDATE.md`.
- **Konto und Sicherheit:** Passwort selbst ändern (andere Geräte werden abgemeldet, Ratenbremse), „Angemeldete Geräte“ mit Gerätename, Zeit und Beenden einzeln oder alle anderen.
- **Backup prüfen:** gespeicherte Sicherung, hochgeladene Datei oder Probelauf des aktuellen Stands werden auf Vollständigkeit, Kopfsummen, Kennung und lesbare Datenbank geprüft.
- **HTTP-Betrieb:** Neues Fähigkeiten-Modul `occaps.js`. In HTTP: **Zuhör-Modus** in Anrufen (hören und sehen, sprechen nur über HTTPS), Ersatz für Sprachaufnahmen über die Aufnahme-App des Geräts, Ton und Vibration statt Hintergrund-Mitteilungen bei offenem Chat, Kopieren ohne Zwischenablage-Schnittstelle, Bildschirm-wach-Rückfall, Hinweise mit Lösungsweg, Knopf „HTTP“ mit Statusdialog.
- **Zertifikat-Seite** (`/zertifikat`): Live-Prüfung „Wird das Zertifikat vertraut?“, QR-Code der gesicherten Adresse, Android-Anleitung.
- Neue Tests: `startcheck`, `security`, `backup-verify` (in `npm test`).
- Bekannte Grenzen: Zuhör-Modus nutzt WebRTC ohne Mikrofon-Freigabe; manche Browser verbergen dabei lokale Adressen hinter .local-Namen (mDNS). Im Test funktionierte es lokal mit deaktivierter Verbergung, im Hotspot ist es auf den Geräten zu prüfen. Wach-Halten über Video-Rückfall ist auf dem iPad ungeprüft.

## 7.5 – Komuboard als App im Chat
- Neue App **Komuboard** (Serverleiste): gemeinsames Whiteboard mit Echtzeit-Zusammenarbeit (Cursor, Auswahl, Live-Zeichnen, Live-Verschieben, Anwesenheit, Ansicht folgen), Stift, Marker, Radierer, Haftnotizen, Text, 51 Formen plus eigene SVG-Formen, Verbinder mit Anheften, Sticker (Stempelrad, Emoji-Auswahl), Bilder, Gruppen, Sperren, Rückgängig/Wiederholen, Export als PNG/PDF.
- Boards optional an Kanäle gebunden, Link-Ankündigung im Chat, Teilen und Export direkt in einen Kanal.
- Neu: `komuboard.js`, `public/apps/komuboard/`, `tests/komuboard.test.js` (in `npm test`), `docs/KOMUBOARD.md`. Backup enthält `data/komuboard/` automatisch. Service-Worker-Cache oc-v15.
- Das Original (Cloudflare/Yjs/Konva) ist nativ neu umgesetzt, damit es offline und ohne Bauschritt auf dem Handy läuft; Unterschiede stehen in `docs/KOMUBOARD.md`.

## 7.4 – Schreib-Hilfen
- **Vorschlagsliste beim Tippen:** `@` zeigt Personen (und @everyone), `#` zeigt Kanäle des aktuellen Servers, `:` + 2 Buchstaben zeigt animierte Emojis (englische Stichwörter). Die Liste wird beim Weitertippen kürzer; Auswahl mit ↑/↓, Enter oder Tab, Esc schließt, Antippen/Klick geht auch.
- **#kanal in Nachrichten** ist anklickbar und wechselt in den Kanal.
- **Pfeil hoch** im leeren Eingabefeld bearbeitet die letzte eigene Nachricht.
- **Strg/Cmd + K:** Schnellwechsler für Kanäle, Direktnachrichten und Personen (neue Direktnachricht).
- Emojis aus dem Picker werden an der Cursorposition eingefügt statt am Ende.
- Neu: `public/compose-assist.js`. Service-Worker-Cache oc-v14.

## 7.3 – taOS Desktop als App im Chat & Animierte Emojis
- Neue App **taOS Desktop** (linke Leiste): komplette Desktop-Oberfläche, **ohne zweites Login** (Chat-Sitzung gilt) und **komplett offline**. Pro Konto eigener Arbeitsbereich. Aufbau und Grenzen: `docs/TAOS.md`.
- Die Python-Schnittstelle von taOS ist durch eine Node-Fassung ersetzt (Dateien mit Papierkorb, Notizen mit Verlauf, Todo, Einstellungen, Benachrichtigungen, Systemwerte).
- **Vorinstalliert:** Timer, Zeichenbrett, Karteikarten, 2048, Minensucher sowie acht Spiele aus dem taOS-Paket (Breakout, Neon Snake, Endless Runner, Sky Tapper, Asteroid Miner, Orbit Shooter, Platformer, Gem Collector) mit Touch-Steuerung für das iPad. Apps ohne Offline-Nutzen (KI, Browser, Wetter, Terminal …) sind ausgeblendet.
- Mobile Ansicht (iPad hochkant, Handy): Startseite zeigt nur nutzbare Apps, Installationshinweis und Agenten-Kacheln entfernt.
- `web-push` ist jetzt optional (ohne das Paket startet der Chat, nur ohne Push), `ws` liegt in `node_modules` bei. Neuer Schalter `TAOS_DEBUG=1` zeigt unbekannte Aufrufe der Oberfläche.
- Tests: `tests/taos-smoke.js` (Schnittstelle, Konten-Trennung, Pfad- und Origin-Schutz).
- **Emoji-Picker neu:** Kategorien, Suche (englische Begriffe), „Zuletzt benutzt“. Gilt für das Senden (Emoji-Knopf in der Eingabe) und für Reaktionen.
- **Animierte Emojis** in Nachrichten, Reaktionen, Zitaten und Seitenkarten. Nachrichten, die nur aus bis zu 8 Emojis bestehen, werden groß dargestellt. In Code (`…`) bleibt Text.
- 580 Emojis animiert (aus telemoji-Lottie in kleine WebPs umgerechnet, ca. 23 MB, `public/emoji/v1/`). Alle weiteren Emojis bleiben normale Systememojis.
- Gespeichert und gesendet wird weiterhin Unicode; alte Nachrichten und Reaktionen funktionieren unverändert.
- Server: `.webp`/`.json` mit richtigem Typ, Emoji-Dateien lang gecacht; Reaktions-Emoji darf bis 16 Zeichen lang sein (Familien-Emojis).
- Neu: `tools/build-animoji.py` baut die Emojis neu (siehe `docs/DEPENDENCIES.md`). Service-Worker-Cache oc-v12.

## 7.2 – Phase 3: Server, Community und Kanäle
**Neu: Kanaltypen** (beim Erstellen wählbar, Typ danach fest; nur Text ↔ Ankündigungen tauschbar)
- **Text**, **Ankündigungen** (nur Moderation schreibt; „Veröffentlichen“ kopiert einen Beitrag in alle folgenden Kanäle, auch auf anderen Servern), **Forum**, **Medien**, **Sprachkanal** (mit Personenlimit 1–8), **Stage**.
- **Forum:** Beiträge mit Titel, Tags (Farbe, Pflicht-Tag einstellbar), Antworten, Anheften, Sperren, „Erledigt“, Bearbeiten, Löschen, Suche, Sortierung, Filter, Richtlinien oben im Forum, Abo mit Benachrichtigung (App + Push) bei neuen Antworten. Antworten sind normale Nachrichten (`parentId`), es gibt keine zweite Nachrichtendatenbank.
- **Medien:** Galerie aus Bildern, Videos und Dateien; Kommentare unter jedem Beitrag (Antworten). Upload unterstützt jetzt `&parent=` (Datei als Thread-Antwort).
- **Stage:** Moderatoren (Recht „Stummschalten“) sprechen, alle anderen hören zu, Handzeichen, „Sprechen lassen“, zurückstufen. Mikrofon ist für Zuhörer gesperrt (clientseitig, siehe Grenzen).
- Kanalbaum: Kategorien einklappbar, Kanäle und Kategorien mit ▲▼ ordnen, Kategorien umbenennen, „+“ in der Kategorie, Sprecher werden unter dem Sprachkanal gelistet.

**Neu: Community** (Server-Menü → Community & Profil)
- Server-Symbol, Beschreibung, Tags, Systemkanal; **Entdecken** mit Suche und Tag-Filter (ersetzt die alte Server-Liste).
- **Willkommen und Regeln:** Begrüßungstext mit empfohlenen Kanälen, bis zu 10 Regeln, optional „Regeln akzeptieren, bevor man schreibt“ (Lesen bleibt erlaubt).
- **Onboarding:** bis zu 5 Fragen, Antworten vergeben Rollen. Nur Rollen ohne Verwaltungsrechte sind wählbar (Schutz gegen Rechteausweitung, Server und Oberfläche prüfen das).
- **Beitrittsnachrichten** im Systemkanal.
- **Boost:** 2 Boosts pro Person, Stufen bei 2 / 4 / 7 Boosts. Stufe 1: Server-Banner · Stufe 2: 25 statt 15 Rollen · Stufe 3: eigener Einladungscode. Boost fällt weg, wenn man den Server verlässt.

**Neu: Termine** (Kalender-Knopf)
- Beschreibung, Ende, Ort (Sprachkanal oder Text), Wiederholung täglich/wöchentlich, Zusage / Interessiert / Absagen mit Teilnehmerzahl, **persönliche Erinnerungen** (5 Min., 15 Min., 1 Std., 1 Tag) als Hinweis in der App und per Push. Kanal-Erinnerung 15 Min. vorher und zum Start bleibt; bei Sprachkanal-Ort steht der Treffpunkt dabei.

**Technik**
- Migration 6 `community-grundlagen`: Kanaltyp `text` und `position` für alle bestehenden Kanäle, Community-Zeilen je Server. Bestehende Daten bleiben unverändert nutzbar.
- Neue Module: `src/community/community.js` (Logik, ohne HTTP, getestet), `src/community/routes.js` (HTTP/WebSocket). Neue Endpunkte siehe unten. Oberfläche: `public/community.js`, `public/community-admin.js`, `public/community.css`.
- Neue WebSocket-Nachrichten: `eventUpdate`, `eventRsvp`, `stage`; Server → Client: `forumPost`, `forumPostDelete`, `forumPosts`, `forumTags`, `forumSubs`, `forumReply`, `stageState`, `eventReminder`, `eventReminders`. `init` enthält zusätzlich `forumPosts`, `forumTags`, `forumSubs`, `eventReminders`, `stages`.
- Neue Endpunkte: `GET /api/community/discover`, `GET /api/community/image`, `POST /api/community/update|onboard|boost`, `POST /api/channels/move|category|follow|publish`, `POST /api/forum/post|update|tags`. `/api/rooms` und `/api/rooms/update` kennen Typ, Limit und Forum-Einstellungen. `/api/servers/invite` nimmt `code` (Stufe 3). `/api/servers/browse` bleibt, liefert dieselben Daten wie Entdecken.
- Service-Worker-Cache oc-v11.

**Sicherheitskorrekturen (Fund beim Umsetzen)**
- Geplante Nachrichten umgingen Stummschaltung, Schreibschutz und Schreibrechte. Jetzt geprüft.
- Umfragen konnten in schreibgeschützten Kanälen und von Stummgeschalteten erstellt werden. Jetzt geprüft.
- Forenbeiträge fallen nicht mehr aus der 20 000-Nachrichten-Grenze; gekürzt wird zuerst in anderen Kanälen.

**Grenzen (ehrlich)**
- Die Stage-Sperre des Mikrofons wirkt im Browser der Zuhörer. Ein manipulierter Client könnte trotzdem senden, weil Anrufe Peer-to-Peer laufen. Echte Durchsetzung braucht einen Medienserver (nicht Teil von Phase 3).
- Boosts sind ein internes Punktesystem ohne Bezahlung. Banner und Symbol werden verkleinert in der Datenbank gespeichert.
- Erinnerungen per Push brauchen die bestehende Push-Einrichtung (HTTPS). Ohne Push kommen sie als Hinweis in der geöffneten App.
- Nicht auf dem Handy getestet: Node- (23 Tests, Ende-zu-Ende-Skript) und Chromium-Browsertests laufen. Gerätetest auf Samsung/iPad steht aus.

## 7.1 – Phase 2: Migrationen und Permission Engine
**Neu**
- Versionierte Migrationen mit Sicherung davor, Schema-Registry, Indizes, Verweisprüfung (siehe DATABASE_SCHEMA.md).
- Permission Engine mit 26 Rechten, Rollen-Rängen, @everyone-Grundrechten, Kategorie- und Kanal-Überschreibungen (siehe PERMISSIONS.md).
- Event-Bus, Audit-Log mit Hash-Kette.
- Oberfläche: Rollen mit gruppierten Rechten, Rang ▲▼, @everyone, Kanalrechte pro Kanal oder Kategorie.

**Verhaltensänderungen**
- Alte Rollen werden automatisch umgerechnet. Alte „Verwalten“-Rollen bekommen Server, Kanäle, Rollen, Mitglieder und Entfernen, aber kein Moderieren; „Moderieren“ wird zu Nachrichten verwalten, Moderieren, Stummschalten, Events.
- Rangfolge: Admin > Moderator > eigene Rollen (in alter Reihenfolge). Wer unter einer Rolle steht, kann sie nicht mehr ändern oder vergeben. Rechte vergeben geht nur mit selbst besessenen Rechten.
- Das Audit-Log zeigt Server-Aktionen jetzt auch für Rollen- und Rechteänderungen.

**Sicherheitskorrekturen (Fund beim Prüfen)**
- Reaktionen auf Nachrichten waren ohne Zugriffsprüfung möglich (auch in Kanälen, die man nicht sehen darf). Jetzt geprüft.
- Stummgeschaltete Nutzer konnten Dateien hochladen. Jetzt gesperrt.

**Sonstiges**
- Backup-Rotation löscht nur noch db-*.json. Service-Worker-Cache auf oc-v10.
- data/audit.key gehört zu den Sicherungsdaten und ist im Backup des Datenordners enthalten.
# 7.9.0 – Social und Direktnachrichten

- Gruppen-DMs mit bis zu zehn Mitgliedern, Eigentümerverwaltung und Verlassen.
- Freundschaftsanfragen, Annahme, Ablehnung, Rücknahme und Entfernung.
- Nachrichtenanfragen entsprechend der persönlichen Datenschutzregel.
- Blockieren verhindert neue DMs, Zustellung in DMs und blendet Nachrichten blockierter Personen beim Start aus.
- Profilfelder Pronomen sowie DM-Datenschutz; Profilaktionen für Nachricht, Freundschaft und Blockieren.
- Sichere, versionierte Datenmigration auf Schema 7 und automatisierte Domänentests.

