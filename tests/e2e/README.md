# Browser-Tests (Beispiele, nicht Teil von `npm test`)

Diese Skripte steuern echte Browser (Playwright, Chromium) mit zwei oder mehr Teilnehmern gegen einen laufenden Server mit frischen Daten. Sie wurden in der Entwicklungsumgebung benutzt und haben feste Pfade (`/opt/npm-tools`, `/opt/pw-browsers`), die du anpassen musst.

Server starten: `DATA_DIR=/tmp/oc-e2e NO_TLS=1 PORT=3999 node index.js`

| Skript | Prüft |
|---|---|
| `full.js`, `t3.js`, `ui.js`, `xform.js`, `sync.js`, `touch.js` | Komuboard: Zeichnen, Formen, Verbinder, Sticker, Bilder, Export, Transformationen, gleichzeitiges Bearbeiten, Wiederverbinden, Touch |
| `sec.js` | Passwort ändern und angemeldete Geräte |
| `bk.js` | Backup prüfen (Datei, gespeicherte Sicherung, Probelauf) |
| `http2.js`, `http3.js` | Komuboard und Chat in einem **unsicheren** Kontext (Rechnername statt localhost), Zuhör-Modus, Ersatzwege |
| `cert.js` | Prüfseite für das Zertifikat |
| `viewer.js` | Foto-Betrachter (Zoom, Blättern, Drehen) und PDF-Betrachter (Seiten, Zoom, Suche, Gliederung, Seitenleiste), GoodNotes-Karte |
| `shell.js` | Kopfleiste mit Mehr-Menü, Plus-Menü, Apps-Starter, Schnellsuche, Einstellungs-Reiter, Touch-Ziele, 16-px-Felder, Systemdesign (iPad-Größen) |
| `tasks.js` | Aufgaben-Board: Anlegen, Ziehen, Kartenblatt, Zuweisen mit Benachrichtigung, Checkliste, Kommentare, Ansichten, Filter, Boards und Spalten, gleichzeitiges Arbeiten |
| `cal.js` | Kalender: Monat, Woche, Agenda, Termine anlegen, wiederholen, Zusagen, bearbeiten, löschen, fällige Aufgaben |
| `wbmig.js` | Altes Whiteboard ins Komuboard übernehmen |
| `outbox.js` | Sende-Warteschlange: sofortige Anzeige, „schwarzes Loch“, Doppelte, Offline, Neuladen |

Wichtig: `localhost` und `127.0.0.1` zählen für Browser als sicher. HTTP-Tests müssen einen anderen Rechnernamen verwenden (siehe `--host-resolver-rules` in `http3.js`).
