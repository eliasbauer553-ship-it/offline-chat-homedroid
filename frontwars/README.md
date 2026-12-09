# FrontWars im lokalen Netzwerk

Diese Integration nutzt den aktiven OpenFrontIO-Quellstand unverändert als
eigenen lokalen Mehrspieler-Dienst. Der Offline-Chat öffnet ihn bewusst in
einem neuen Tab: OpenFrontIO verwendet eigene WebSocket-Endpunkte und WebGL;
das vermeidet iPad-Safari-Iframe- sowie HTTP/HTTPS-Mixed-Content-Probleme.

## Einmalig installieren

OpenFrontIO verlangt Node.js **24.15 bis <25** und npm **12.1 bis <13**.

```bash
cd frontwars/OpenFrontIO
npm ci --ignore-scripts
```

## Starten

`npm start` im Projekt-Hauptordner startet FrontWars automatisch mit. Alternativ:

```bash
bash frontwars/start-openfront-lan.sh
```

Danach FrontWars in der Offline-Chat-Spieleleiste auswählen oder auf einem
LAN-Gerät `http://<IP-des-Servers>:9000` öffnen. Alle Geräte müssen dasselbe
WLAN/LAN erreichen können; die Ports 9000 sowie 3100–3102 dürfen nicht durch
eine lokale Firewall blockiert werden.

Für die Fehlersuche kann der automatische Start mit
`OPENFRONT_AUTOSTART=0 npm start` abgeschaltet werden. Falls Node 24 nicht
automatisch gefunden wird, den vollständigen Pfad mit `OPENFRONT_NODE_BIN`
setzen.

## Lizenz und Quellcode

OpenFrontIO steht unter **AGPL-3.0-or-later**. Der vollständige Upstream samt
Lizenz und Copyright-Hinweisen liegt in `frontwars/OpenFrontIO/`; Änderungen
an diesem Dienst müssen unter dieser Lizenz als Quellcode verfügbar bleiben.
Upstream: https://github.com/openfrontio/OpenFrontIO
