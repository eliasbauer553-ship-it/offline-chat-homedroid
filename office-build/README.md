# Office-Build (Offline Chat 7.0)

Bündelt die Office-Editoren (Univer Sheets/Docs, eigener Folien-Editor, Konverter) nach `<Projekt>/public/office/`.

```
npm install
npm run build -- /pfad/zu/offline-chat      # schreibt /pfad/zu/offline-chat/public/office/
```

- Braucht Node ≥ 20 und Internet **nur beim Bauen** (nicht auf dem Handy). Das Ergebnis ist rein statisch und läuft offline.
- Versionen sind exakt gepinnt (Univer 1.6.0). Beim Update alle `@univerjs/*`-Pakete gemeinsam anheben und die Tests wiederholen.
- Der Build legt zu jeder `.js/.css/.html` eine `.gz`-Datei an; `office.js` liefert sie aus (Ladegröße ca. 3,7 MB statt 15 MB).
- `src/editor.js` Seite/Speichern/Menü · `src/sheet.js`, `src/doc.js` Univer · `src/slides.js` Folien · `src/convert.js` Import/Export.
- `tests/api-test.mjs`: Server-Test (25 Prüfungen) gegen einen frisch gestarteten Server.

- `src/icons.js`: gemeinsame SVG-Icons für Editor und Folien. Keine Emojis oder Symbolzeichen als Icons verwenden.
