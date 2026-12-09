# Komuboard (ab 7.5)

Gemeinsames, unendliches Whiteboard als App in der Serverleiste. Läuft komplett offline im lokalen Netz; alle Änderungen erscheinen sofort bei allen, die dasselbe Board geöffnet haben.

## Herkunft und Aufbau
Das ursprüngliche Komuboard (Open Source, Lizenz in `public/apps/komuboard/LICENSE-komuboard.txt`) läuft mit Cloudflare Workern, Yjs und Konva und braucht zum Bauen Internet. Hier ist es **nativ neu umgesetzt** (Funktionsumfang nach dem Original, ohne diese Bibliotheken), damit es auf dem Handy-Server mit reinem Node.js und ohne Bauschritt läuft. Übernommen wurden Formenkatalog, Sticker (SVG-Stempel), Emoji-Daten, Icons und deutsche Bezeichnungen.

| Datei | Aufgabe |
|---|---|
| `komuboard.js` | Server: Boards, WebSocket `/komu-ws`, Bilder, Rechte, Speicherung unter `data/komuboard/` |
| `public/apps/komuboard/ops.js` | Gemeinsamer Kern: Prüfung und Anwenden aller Änderungen (Server **und** Browser) |
| `net.js`, `core.js` | Verbindung mit Wiederverbinden, Zustand, Rückgängig/Wiederholen, Aktionen |
| `engine.js`, `canvas.js` | Zeichnen aller Objekttypen, Treffertest, Griffe, Zeiger-/Touch-Bedienung, Textbearbeitung |
| `ui.js`, `style.css`, `app.js` | Oberfläche, Formen-/Sticker-Auswahl, Boards, Teilen, Export |

## Funktionen
- **Werkzeuge:** Auswählen, Hand, Stift, Textmarker, Radierer (Striche), Haftnotiz, Text, Formen (51 Formen plus eigene SVG-Formen), Linien/Pfeile/Winkelpfeile/Blockpfeile mit Anheften an Formen, Sticker (Stempelrad mit 8 Stempeln, zuletzt benutzte Emojis, Emoji-Auswahl mit Suche), Bilder (Datei, Einfügen per Strg+V, Ziehen und Ablegen).
- **Bearbeiten:** Mehrfachauswahl (Rahmen, Umschalt), Verschieben (Alt = kopieren, Umschalt = Achse), Größe, Drehen (Einrasten bei 15°), Gruppieren, Sperren, Reihenfolge, Duplizieren, Kopieren/Einfügen, Pfeiltasten, Rückgängig/Wiederholen (200 Schritte).
- **Eigenschaften:** Farben, Rand, Linienstärke, gestrichelt, Deckkraft, Schriftgröße, fett/kursiv/unterstrichen/durchgestrichen, Ausrichtung, Marker, Pfeilspitzen.
- **Zusammenarbeit:** Cursor mit Namen, Auswahl der anderen, „schreibt …“-Anzeige, Live-Verschieben und Live-Zeichnen, Anwesenheitsleiste mit Profilbildern, Klick auf Avatar = Ansicht folgen, Cursor-Nachricht mit `/`, Hinweis bei Betreten/Verlassen. Gleichzeitige Änderungen am selben Objekt konvergieren (letzte Änderung je Feld gewinnt, Reihenfolge bestimmt der Server).
- **Verbindungsabbruch:** Banner, automatisches Wiederverbinden, offline entstandene Änderungen werden nachgereicht. Ein beim Abbruch unfertiger Strich wird vom Server abgeschlossen.
- **Boards:** Mehrere Boards, optional **an einen Kanal gebunden** (nur Mitglieder sehen es). Beim Anlegen im Kanal erscheint ein Link im Chat; „Teilen“ postet den Link in einen Kanal. Löschen dürfen Ersteller, Moderatoren und Admins.
- **Export:** PNG (Raster/weiß/transparent) und PDF, gesamtes Board oder Auswahl; Download oder direkt als Datei in einen Kanal.
- **iPad:** Ein Finger zeichnet/wählt, zwei Finger verschieben und zoomen, Stift wird erkannt.

## Daten und Sicherheit
- Boards: `data/komuboard/boards/<id>.json` (Speichern 0,8 s nach der letzten Änderung und beim Beenden); Bilder: `data/komuboard/img/<sha256>.<ext>` (nur PNG/JPEG/GIF/WebP, nach Inhalt geprüft, max. 6 MB, Auslieferung nur an Angemeldete). Alles ist im **Ein-Klick-Backup** enthalten.
- Der Server prüft jede Änderung (Feldtypen, Wertebereiche, Farben, SVG ohne Skripte, max. 6000 Objekte je Board, Nachrichtenrate) und leitet nur Bereinigtes weiter. Gesperrte Objekte lassen sich auch von manipulierten Clients nicht ändern.
- Nicht mehr verwendete Bilder (älter als 7 Tage) werden täglich aufgeräumt.

## Grenzen (ehrlich)
- Kein VR-Modus und keine Rich-Text-Teilformatierung: Textformat gilt für das ganze Feld (nicht für einzelne Wörter). Keine Links in Texten.
- Der Radierer entfernt nur Stift- und Markerstriche (Absicht: nichts Wichtiges versehentlich löschen).
- Emoji-Sticker nutzen die Emoji-Schrift des jeweiligen Geräts (Aussehen daher je Gerät leicht verschieden); Emoji-Suchbegriffe sind englisch.
- Getestet mit Node-Tests (6 neue) und Chromium-Browsertests mit zwei Teilnehmern, Touch-Simulation und Chat-Einbindung. Gerätetest auf Samsung/iPad steht aus.
