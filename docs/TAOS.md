# taOS Desktop im Offline Chat

Der Chat enthält die Desktop-Oberfläche des Open-Source-Projekts **taOS** als App („taOS Desktop“ in der linken Leiste). Sie läuft **komplett offline**: nichts wird aus dem Internet nachgeladen, und es gibt **kein zweites Login**, weil die Chat-Anmeldung gilt. Jede Person hat ihren eigenen Arbeitsbereich.

## Wie es funktioniert
- Die fertig gebaute Oberfläche liegt in `taos/desktop` und `taos/static` und wird unter `/taos/` ausgeliefert (`src/taos/taos.js`).
- Das Original braucht einen Python-Server (KI-Agenten, Modelle, Container). Der läuft nicht in der Node.js-App auf dem Handy. Statt dessen beantwortet `src/taos/api.js` die Aufrufe der Oberfläche selbst und speichert unter `data/taos/users/<Konto>/`.
- Ein kleines Vorlauf-Skript (`/taos/_prelude.js`) biegt die absoluten Pfade des Desktops (`/api/…`) nach `/taos/…` um, damit sie nicht mit den Chat-Schnittstellen kollidieren, und schaltet Dinge ab, die im Chat nichts zu suchen haben (eigener Service Worker, Websockets, Startbildschirm „Launch taOS“).
- Anmeldung: `/taos/api/…` verlangt eine gültige Chat-Sitzung, verändernde Aufrufe prüfen zusätzlich den Origin.

## Was funktioniert (ohne Internet)
| Bereich | Apps |
|---|---|
| Produktivität | Dateien (mit Papierkorb, Upload, Ordner, Verschieben/Kopieren), Notizen (mit Versionsverlauf), Todo-Listen, Kalender, Kontakte, Rechner, Text-Editor, Bildbetrachter, Medienplayer, Benachrichtigungen, Aktivität, Einstellungen |
| Eigene Apps (neu) | **Timer** (Timer, Stoppuhr, Pomodoro), **Zeichenbrett** (Finger/Apple Pencil, Speichern als PNG in Dateien › Apps), **Karteikarten** (Leitner-System, Import „Frage;Antwort“) |
| Spiele | Schach, Wordle, Kreuzworträtsel, 2048, Minensucher, Breakout, Neon Snake, Endless Runner, Sky Tapper, Asteroid Miner, Orbit Shooter (3D), Platformer (3D), Gem Collector. Die Spiele ohne Touch-Steuerung haben jetzt Bildschirmtasten bzw. Wischen. |

## Was bewusst ausgeblendet ist
Nachrichten/Mail, Projekte, Agenten, Modelle, Store, Cluster, Secrets, Routinen, Bibliothek, Studios (Design, Musik, Code …), Wetter (braucht Internet), Browser (braucht Internet), Terminal (braucht eine Shell auf dem Gerät), taOS-Agent. Diese Funktionen setzen den Python-Server, KI-Modelle oder Internet voraus und würden nur Fehlermeldungen zeigen. Die Liste steht in `HIDDEN` in `src/taos/taos.js`.

## Eigene Offline-Apps hinzufügen
1. Ordner `taos/apps/<id>/` mit einer `index.html` (und beliebigen weiteren Dateien) anlegen.
2. In `taos/apps/apps.json` eintragen: `{ "id": "…", "name": "…", "version": "1.0.0", "desc": "…" }`.
3. Server neu starten. Die App erscheint in der Startübersicht des Desktops.
Die App läuft in einer abgesicherten Box (`sandbox="allow-scripts"`): kein `localStorage`, kein `alert/confirm/prompt`, kein Netz. Speichern geht über das mitgelieferte `taos-app-sdk.js` (`taos.kv.get/set`, Benachrichtigungen, Dateien). Beispiele: `taos/apps/timer`, `draw`, `cards`.

## Grenzen
- Die KI-Funktionen von taOS sind nicht enthalten.
- Platz pro Konto im Arbeitsbereich: 300 MB. Einzel-Upload höchstens 40 MB.
- Der Desktop-Code ist ein gebautes Paket von taOS (Lizenz AGPL-3.0, siehe `taos/LICENSE-taOS-AGPL-3.0.txt`). Die Quellen des Projekts sind öffentlich; wer den Chat weitergibt, sollte die Lizenzdatei mitliefern.
- Getestet mit Chromium (Desktop, iPad- und Handy-Ansicht) und dem Node-Server aus diesem Paket. Gerätetest auf dem echten iPad und dem Handy-Server steht aus.
