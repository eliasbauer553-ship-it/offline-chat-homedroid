# Abhängigkeiten

| Paket | Version | Art | Hinweis |
|---|---|---|---|
| ws | ^8.18.0 | reines JS | Sollte unter nodejs-mobile laufen (optionale native Beschleuniger sind optional). |
| web-push | ^3.6.7 | reines JS | Nutzt Node-Crypto; Zustellung braucht Internet (nur für iPad-Push, optional). |
| pdf.js (pdfjs-dist) | 6.2.108 (Legacy-Build) | Browser, mitgeliefert in `public/vendor/pdfjs/` | Apache-2.0. Für den PDF-Betrachter, komplett offline. Braucht Module-Worker (iPadOS 15 oder neuer). Etwa 5,8 MB. |
| Komuboard-Teile | 7.5 | Browser, mitgeliefert | Formenkatalog, Sticker, Emoji-Daten, Icons aus dem Open-Source-Komuboard (Lizenz in `public/apps/komuboard/LICENSE-komuboard.txt`). |

## Wichtige Funde
1. **Im ZIP fehlt `node_modules/`.** `server.js` lädt `ws` und `web-push` beim Start. Ob die Hosting-App diese Pakete selbst bündelt, ist nicht bestätigt. Ohne sie zeigt `index.js` die Fehlerseite. Bitte auf dem Gerät prüfen; falls nötig muss `node_modules` mit ins ZIP (Internet nur zum Packen, nicht zur Laufzeit).
2. Univer (Office) ist bereits gebaut in `public/office/`; `office-build/` ist nur für Neubau.
3. Keine nativen Module im Einsatz. Das soll so bleiben (kein better-sqlite3, kein mediasoup ohne Android-Nachweis).
4. Eingebaute Node-Module genutzt: http, https, fs, path, crypto, net, url, os.

## Kompatibilität (Plan Abschnitt 26)
Alles hier nur aus Code gelesen, **nicht auf dem Gerät getestet**. Offene Prüfpunkte: `node:sqlite` (vermutlich nicht verfügbar), `worker_threads`/`child_process` für Bot-Isolation, Speicherlimit der Runtime.

## Neu hochgeladene Asset-Pakete (für Emojis/Sticker, noch nicht eingebaut)
- fluentui-emoji-main: 266 MB entpackt, ca. 1352 SVG + 676 PNG, viele Hautton-Varianten. Zu groß, braucht eine gezielte Auswahl.
- fluentui-emoji-animated-main: ca. 7800 Dateien, enthält u. a. animierte PNG/Metadaten.
- telemoji-main: 1181 `.tgs` (Telegram-Lottie, gzip-JSON) plus 1181 `.webp`. `.tgs` braucht einen Lottie-Player, den es lokal nicht gibt. In der hochgeladenen Fassung sind die `.webp` nur Git-LFS-Platzhalter (132 Byte), die `.json` in `lottie/` sind echt. Daraus werden die animierten Emojis mit `tools/build-animoji.py` gebaut (`pip install rlottie-python pillow`). fluentui-emoji-animated: die `.png` sind ebenfalls LFS-Platzhalter und damit unbrauchbar; nur die `metadata.json` sind echt. Lizenz der Telegram-Emojis vor einer Weitergabe prüfen.
- Lizenzen jeweils vor dem Einbau prüfen.
