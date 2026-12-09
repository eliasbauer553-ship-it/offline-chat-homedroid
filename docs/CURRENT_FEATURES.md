# Aktueller Funktionsumfang (v7.0)

Chat: Mehrere Server und Textkanäle, Echtzeit, Antworten/Threads, Reaktionen, Bearbeiten (mit Verlauf), Löschen, Anheften, Umfragen, Suche, Weiterleiten, Erwähnungen, geplante Nachrichten, Gelesen-Status, Kanal-Stummschaltung, Direktnachrichten (1:1), Sprachnachrichten.
Nutzer: Registrierung/Login, Profil (Name, Info, Farbe, Avatar), Status, Mitgliederliste, Rollen (Admin/Moderator/eigene Serverrollen), Einladungscodes, Admin-Dashboard, Audit-Liste (`db.audit`, nicht manipulationsgeschützt).
Dateien: Upload bis 25 MB, Dateiübersicht, Bildergalerie, Vorschau PDF/Text.
Werkzeuge: Notizen (versioniert, Zeilen-Merge), Aufgaben-Board, Kalender mit Erinnerungen, Whiteboard, Office-Suite (Tabellen, Dokumente, Präsentationen).
Spiele: GH Arcade, Geometry Dash, Hofkönig; Autosave pro Konto, Mitspieleranzeige.
Anrufe: Sprache/Video/Bildschirm, bis 8 Personen, Mesh-WebRTC.
Betrieb: Web-Push (VAPID), Service Worker, Auto-HTTPS-Zertifikat, QR-Code, Ein-Klick-Backup/Restore, Auto-Backup vor Update.

## Noch offen (Stand 7.6, Plan siehe OfflineChat_v8_Funktionsplan.md)
Gruppen-DMs, Freundesliste/Blockieren/Nachrichtenanfragen, Sticker/Server-Emojis/GIF-Bibliothek, Embeds/Link-Vorschau, Syntaxhervorhebung, Bots/Slash-Commands/Webhooks, Automod/Reports/Verwarnungen/Bans mit Dauer, Profilbanner/Abzeichen und weitere Themes (Akzentfarbe und kompakter Modus gibt es schon), Push-to-Talk/Geräteauswahl (zu prüfen in `voice.js`), Stage-Sprechersperre wirkt nur im Browser (Mesh-WebRTC). Erledigt und früher als Lücke geführt: Rechte-Engine, Event-Bus, Forum/Stage/Medien/Ankündigungskanäle, Discovery/Boost/Onboarding, manipulationssicheres Audit-Log, Spoiler.


## Neu in 7.2 (Phase 3)
Kanaltypen Ankündigungen, Forum, Medien, Sprachkanal, Stage · Kanalbaum mit Reihenfolge und einklappbaren Kategorien · Community: Server-Symbol, Beschreibung, Tags, Entdecken, Willkommen, Regeln, Onboarding mit Rollen, Beitrittsnachrichten, Boost mit Stufen · Termine mit Zusagen, persönlichen Erinnerungen und Wiederholung. Details: CHANGELOG.md.

**Animierte Emojis (7.3):** Emoji-Picker mit Kategorien/Suche/Zuletzt benutzt, animierte Emojis in Nachrichten und Reaktionen, große Darstellung bei reinen Emoji-Nachrichten (580 Emojis, Rest als Systememoji).

**Aufgaben und Kalender (7.8):** Aufgaben-Board 2.0 mit Boards, Karten, Ziehen, Meine Aufgaben, Erinnerungen; Kalender mit Monat, Woche, Agenda; Whiteboard-Übernahme.

**Oberfläche (7.7.5):** Menü „Mehr“, „+“-Menü, Apps-Starter mit Anheften, Schnellsuche (Kanäle, Personen, Apps, Aktionen), Einstellungen mit Reitern, iPad-Feinschliff.

**Dateien und Nachrichten (7.7):** Foto- und PDF-Betrachter, HEIC-Umwandlung, GoodNotes-Karte, Sende-Warteschlange.

**Sicherheit und Betrieb (7.6):** Passwort ändern, angemeldete Geräte verwalten, Backup prüfen, Startcheck mit Notfall-Seite, HTTP-Betrieb mit Ersatzwegen (siehe CHANGELOG, UPDATE.md).

**Komuboard (7.5):** Whiteboard-App mit Echtzeit-Zusammenarbeit, Stift/Marker/Radierer, Notizen, Formen, Verbinder, Sticker, Bilder, Export (siehe KOMUBOARD.md).

**Schreib-Hilfen (7.4):** Vorschlagsliste für @Person, #Kanal und :emoji, anklickbare #Kanäle, Pfeil hoch = letzte Nachricht bearbeiten, Strg/Cmd+K Schnellwechsler.


**taOS Desktop (7.3):** taOS als Offline-App im Chat (ohne zweites Login) mit Dateien, Notizen, Todo, Kalender, Kontakten, Rechner, Timer, Zeichenbrett, Karteikarten und 13 Spielen. Siehe docs/TAOS.md.
