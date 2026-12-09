const { chromium, BASE } = require('./lib');
const fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const ctx = await br.newContext(); const q = ctx.request;
  const r0 = await q.post(BASE + '/api/login', { data: { username: 'anna', password: 'passwort12345' } }); ok(r0.status() === 200, 'Admin angemeldet');
  let r = await q.get(BASE + '/api/backup/verify-live', { timeout: 120000 }); let d = await r.json(); console.log(JSON.stringify(d).slice(0, 400));
  ok(r.status() === 200 && d.ok && d.files > 3 && d.db && d.db.users > 0, 'Probelauf: aktueller Stand ist sicher- und prüfbar');
  const dl = await q.get(BASE + '/api/backup/download', { timeout: 120000 }); const buf = await dl.body(); ok(buf.length > 1000, 'Backup geladen (' + buf.length + ' Byte)');
  r = await q.post(BASE + '/api/backup/verify', { data: buf, headers: { 'Content-Type': 'application/gzip' }, timeout: 120000 }); d = await r.json(); ok(r.status() === 200 && d.ok && d.version === '7.5', 'Gutes Backup besteht: ' + d.files + ' Dateien, v' + d.version);
  r = await q.post(BASE + '/api/backup/verify', { data: buf.subarray(0, Math.floor(buf.length * 0.6)), headers: { 'Content-Type': 'application/gzip' } }); d = await r.json(); ok(!d.ok && d.problems.length > 0, 'Abgeschnittenes Backup wird erkannt: ' + (d.problems || [])[0]);
  const bad = Buffer.from(buf); bad[Math.floor(bad.length / 2)] ^= 0xff; r = await q.post(BASE + '/api/backup/verify', { data: bad, headers: { 'Content-Type': 'application/gzip' } }); d = await r.json(); ok(!d.ok, 'Beschädigtes Backup wird erkannt: ' + (d.problems || [])[0]);
  r = await q.post(BASE + '/api/backup/verify', { data: Buffer.from('das ist kein backup'), headers: { 'Content-Type': 'application/gzip' } }); d = await r.json(); ok(!d.ok, 'Keine gz-Datei wird erkannt: ' + (d.problems || [])[0]);
  fs.mkdirSync('/tmp/ocdata/backups', { recursive: true }); fs.writeFileSync('/tmp/ocdata/backups/test-pruefung.tar.gz', buf);
  r = await q.get(BASE + '/api/backup/verify-file/test-pruefung.tar.gz'); d = await r.json(); ok(r.status() === 200 && d.ok && d.name, 'Gespeicherte Sicherung prüfen');
  r = await q.get(BASE + '/api/backup/verify-file/..%2Fdatabase.json'); ok(r.status() === 404, 'Pfad-Trick wird abgewiesen');
  const user = await br.newContext(); await user.request.post(BASE + '/api/register', { data: { username: 'normalo' + Date.now() % 1000, displayName: 'N', password: 'passwort12345' } });
  ok((await user.request.get(BASE + '/api/backup/verify-live')).status() === 403, 'Nicht-Admin darf nicht prüfen');
  // Oberfläche
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await new Promise(r => setTimeout(r, 1500)); await p.click('#prefs-btn'); await new Promise(r => setTimeout(r, 600));
  ok(await p.locator('#bk-live').count() === 1 && await p.locator('#bk-verify').count() === 1, 'Schaltflächen im Dialog vorhanden');
  await p.click('#bk-live'); await p.waitForFunction(() => /In Ordnung|Problem/.test(document.querySelector('#modal-body').innerText), null, { timeout: 60000 });
  console.log((await p.locator('#modal-body').innerText()).replace(/\n+/g, ' | ')); await p.screenshot({ path: '/tmp/e2e/bk1.png' });
  console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
