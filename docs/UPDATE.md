# Update und Rückweg (ab 7.6)

## So spielst du eine neue Version ein
1. Server beenden.
2. Die neue ZIP-Datei in einen **neuen Ordner** entpacken (nicht über den alten).
3. Den Ordner `data` aus dem alten Programmordner in den neuen kopieren. (Wenn du die Version aus dem Chat-Ordner `offline-chat-data` startest, entfällt das.)
4. Server starten.

## Was automatisch passiert
- **Startcheck:** Vor jedem Start prüft `startcheck.js` Programmdateien, Bausteine (`node_modules`), Datenordner, Speicherplatz, Datenbank-Datei und Port. Fehlt etwas, startet der Server **nicht halb**, sondern zeigt unter der Server-Adresse (Port 3000 bzw. dein Port) eine Seite mit Ursache und Lösung. Sie ändert keine Daten.
- **Absturz beim Start:** Auch ein Fehler während des Starts landet auf dieser Seite, mit technischen Einzelheiten zum Weitergeben.
- **Sicherung vor dem Update:** Beim ersten Start einer neuen Version legt der Server eine Sicherung `vor-update-<alt>-auf-<neu>-<Datum>.tar.gz` in `data/backups` an (die letzten drei bleiben).
- **Datenbank-Migrationen** laufen wie bisher mit eigener Sicherung vor dem Umbau.

## Rückweg, wenn etwas schiefgeht
1. **Programm:** Den **alten Programmordner** wieder starten. Er bleibt unverändert, solange du ihn nicht löschst. Behalte ihn bis die neue Version sicher läuft.
2. **Daten:** Haben sich die Daten durch die neue Version verändert, spielst du die Sicherung `vor-update-…` ein: Einstellungen → Datensicherung → „Backup einspielen“ (oder die Datei im Ordner `data` entpacken).
3. Prüfe eine Sicherung vorher: Einstellungen → Datensicherung → bei der Sicherung „prüfen“, oder „Backup-Datei prüfen …“, oder „Aktuellen Stand testen“ (Probelauf ohne zu speichern).

## Wichtig
- Den Ordner `data` nie löschen oder überschreiben.
- Ohne Internet lassen sich fehlende Bausteine nicht nachladen. Darum immer die **vollständige** ZIP-Datei entpacken (mit `node_modules`, `src`, `public`).
