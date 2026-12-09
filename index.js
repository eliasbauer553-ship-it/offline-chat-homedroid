// Einstiegspunkt für die "Node JS Server"-App (erwartet Port 3000).
// 7.6: Vor dem Start prüft startcheck.js alle Dateien, Bausteine, Datenordner, Speicher und Port.
// Bei einem Problem (oder einem Absturz beim Start) zeigt der Notfall-Modus unter http://<Adresse>:3000
// eine verständliche Seite mit Ursache und Lösung, ohne Daten zu verändern.
process.env.PORT = process.env.PORT || '3000';
const PORT = Number(process.env.PORT);
let sc = null; try { sc = require('./startcheck.js'); } catch (e) { console.error('startcheck.js fehlt oder ist defekt:', e.message); }
let emergency = null;
function fallbackPage(err) {
  const http = require('node:http');
  const text = 'Offline Chat konnte nicht starten:\n\n' + (err && err.stack || err);
  console.error(text);
  try { http.createServer((req, res) => { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); }).listen(PORT, '0.0.0.0'); } catch (e) { console.error(e); }
}
function showCrash(err) {
  if (emergency || global.__chatUp) return;
  console.error('Fehler beim Start:', err && err.stack || err);
  if (!sc) return fallbackPage(err);
  sc.run({ port: PORT, skipPort: true }).then(r => { emergency = sc.startEmergency(r, PORT, err); }).catch(() => fallbackPage(err));
}
process.on('uncaughtException', err => { console.error('Fehler:', err && err.stack || err); if (!global.__chatUp) showCrash(err); });
process.on('unhandledRejection', err => console.error('Unhandled:', err && err.stack || err));
(async () => {
  if (sc) {
    try {
      const report = await sc.run({ port: PORT });
      sc.printReport(report);
      if (!report.ok) { emergency = sc.startEmergency(report, PORT); return; }
    } catch (e) { console.error('Startcheck selbst fehlgeschlagen (wird übersprungen):', e.message); }
  }
  try {
    require('./server.js');
    const frontwars = require('./frontwars/autostart.js').start();
    if (frontwars.started) console.log(`FrontWars startet automatisch: ${frontwars.url} (interne Spielports ${frontwars.ports})`);
    else console.warn(`FrontWars wurde nicht gestartet: ${frontwars.reason}`);
    setTimeout(() => { global.__chatUp = true; }, 3000);
  } catch (err) { showCrash(err); }
})();
