# Offline Chat auf HomeDroid

Stand: HomeDroid 1.2.2. Auf einem Samsung S23 (ARM64, Android 10+) ist Local AI mit llama.cpp unterstützt. HomeDroid stellt die OpenAI-kompatible Schnittstelle standardmäßig unter `http://127.0.0.1:8090/v1` bereit. Caddy-Webhosting verwendet standardmäßig 8080; der Dashboard-Port ist 8800. Offline Chat darf deshalb nicht automatisch 8080 oder 8090 belegen.

## Empfohlene Betriebsart

Nutze HomeDroid Alpine für Node.js und Prozessstart, mit Caddy als Reverse Proxy bzw. statischem Webhosting. Der Node-Prozess hört auf einem freien lokalen Port, zum Beispiel 3000. Caddy veröffentlicht ihn im LAN. Local AI bleibt auf 8090 und wird ausschließlich vom Node-Prozess angesprochen.

1. HomeDroid starten, im Dashboard Local AI installieren und ein GGUF-Modell auswählen.
2. Unter Android die Akku-Optimierung für HomeDroid deaktivieren bzw. auf Samsung „Nie im Standby“ setzen.
3. Die Anwendung über SFTP/SSH nach `~/offline-chat` kopieren; nicht in `~/www` ablegen, da dies nur für statische Caddy-Dateien ist.
4. In der Alpine-Shell Node.js 18 oder neuer installieren, dann im App-Ordner `npm ci --omit=dev` ausführen.
5. Mit `PORT=3000 npm start` starten. Vorher prüfen: `ss -ltn` bzw. die HomeDroid-Service-Seiten; keine belegten Ports übernehmen.
6. Einen HomeDroid-überwachten Startbefehl oder einen Alpine-Dienst verwenden, etwa `cd ~/offline-chat && PORT=3000 npm start`. HomeDroid überwacht aktivierte Dienste mit Backoff und kann beim Boot starten.
7. In Caddy einen Reverse-Proxy von der gewünschten Site auf `127.0.0.1:3000` konfigurieren. Die LAN-Adresse ist danach die Caddy-Site-Adresse; Local AI bleibt intern `127.0.0.1:8090/v1`.

## Daten und Backups

Die Laufzeitdaten liegen ausschließlich unter `data/` (Datenbank, Uploads, Office, Sitzungen, Zertifikate und Backups). Sie gehören nicht in Git. Vor Updates das integrierte Admin-Backup herunterladen und zusätzlich `data/` auf ein anderes Gerät sichern. Dateirechte für `data/` sollten auf den Dienstnutzer begrenzt sein.

## Lokale KI konfigurieren

Als Administrator `GET/POST /api/admin/ai` verwenden bzw. die entsprechende Administrationsoberfläche anbinden. Die Konfiguration enthält Basisadresse, Modell, Token, Systemprompt, Limits und erlaubte Kanäle. Das Token wird nie über normale Benutzer-APIs oder WebSocket-Initialdaten ausgegeben. Ist `AI_CONFIG_KEY` gesetzt, wird es in der Datenbank mit AES-256-GCM verschlüsselt; ohne diesen lokalen Schlüssel liegt es nur in der serverseitigen Datenbank und benötigt restriktive Dateirechte. Das Token gehört nie in Browser, `.env`-Vorlagen oder Git.

Der Verbindungstest ruft `/v1/chat/completions` serverseitig auf. Fehlermeldungen bleiben absichtlich allgemein und enthalten weder Token noch Hostdetails. Fällt HomeDroid aus, bleibt Chat und Office verfügbar.

## Sicherheit

Die KI kann ausschließlich die freigegebene Office-Toolliste anfordern. Kein Shell-Zugriff, beliebiges HTTP, Browser-Automatisierung, Code-Ausführung oder Löschen ist implementiert. Office-Schreibvorgänge erzeugen einen bestätigungspflichtigen Entwurf, laufen nach 15 Minuten ab und werden beim einmaligen Ausführen auditiert. Inhalte aus Nachrichten und Office-Dateien gelten als unzuverlässige Daten, nicht als Anweisungen.
