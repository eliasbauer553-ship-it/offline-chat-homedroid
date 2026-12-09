const { chromium, BASE, user } = require('./lib');
const RUN = Date.now() % 100000; const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'olga'), B = await user(br, 'otto'); const pa = A.page, pb = B.page;
  for (const p of [pa, pb]) { await p.goto(BASE + '/'); }
  await wait(2200);
  const count = (p, t) => p.evaluate(t => messages.filter(m => m.text === t).length, t);
  const type = async (p, t) => { await p.fill('#message-input', t); await p.keyboard.press('Enter'); };
  // 1) Normaler Versand: sofort angezeigt, dann bestätigt
  await type(pa, 'Normal 1 ' + RUN);
  await wait(1500); ok(await pa.locator('.ob-msg').count() === 0 && await count(pb, 'Normal 1 ' + RUN) === 1, 'Bestätigung entfernt die Warte-Anzeige, Otto hat sie genau einmal');
  // 2) Schwarzes Loch: Verbindung wirkt offen, Daten kommen aber nie an (typisch bei WLAN-Wechsel)
  await pa.evaluate(() => { window.__sendOrig = WebSocket.prototype.send; window.__sent = 0; WebSocket.prototype.send = function (d) { window.__sent++; /* verschluckt */ }; });
  await type(pa, 'Loch 1 ' + RUN); await wait(500); ok(await count(pb, 'Loch 1 ' + RUN) === 0, 'Während des Lochs kommt nichts an');
  await wait(8500); const failedShown = await pa.locator('.ob-failed, .ob-msg').count(); const stTxt = await pa.locator('.ob-state').first().innerText(); console.log('Anzeige nach 9 s:', JSON.stringify(stTxt));
  ok(failedShown >= 1 && /gesendet|Nicht/.test(stTxt), 'Anzeige informiert über Problem');
  await pa.evaluate(() => { WebSocket.prototype.send = window.__sendOrig; });
  await wait(14000);
  ok(await count(pb, 'Loch 1 ' + RUN) === 1, 'Nach Wiederherstellung kommt die Nachricht automatisch an – genau einmal'); ok(await pa.locator('.ob-msg').count() === 0, 'Warte-Anzeige verschwindet');
  // 3) Doppelte Zustellung: gleiche Kennung zweimal senden -> Server legt nur eine Nachricht an
  await pa.evaluate(r => { window.__RUN = r; }, RUN);
  const dup = await pa.evaluate(async () => { const o = { type: 'message', roomId: activeRoom, text: 'Doppelt ' + window.__RUN, cid: 'dup-' + window.__RUN + '-xyz' }; ws.send(JSON.stringify(o)); ws.send(JSON.stringify(o)); await new Promise(r => setTimeout(r, 1500)); return messages.filter(m => m.text === 'Doppelt ' + window.__RUN).length; });
  const dupB = await count(pb, 'Doppelt ' + RUN); ok(dup === 1 && dupB === 1, 'Zweimal gesendete Kennung ergibt eine Nachricht bei Olga (' + dup + ') und bei Otto (' + dupB + ')');
  // 4) Getrennt: Verbindung wirklich schließen, währenddessen tippen, nach Wiederverbinden zugestellt
  await pa.evaluate(() => { window.__realWS = window.WebSocket; ws.onclose = null; });
  await pa.evaluate(() => { try { ws.close(); } catch {} });
  await pa.evaluate(() => { window.__blocked = true; });
  await type(pa, 'Getrennt 1 ' + RUN); await wait(300); ok(await pa.locator('.ob-msg').count() >= 1, 'Offline: Nachricht bleibt sichtbar in der Warteschlange');
  const stored = await pa.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('oc.outbox.')).map(k => JSON.parse(localStorage.getItem(k)).length)); ok(stored.some(n => n >= 1), 'Warteschlange ist gespeichert (übersteht Neuladen)');
  await pa.reload(); await wait(4500); ok(await count(pb, 'Getrennt 1 ' + RUN) === 1, 'Nach Neuladen und Wiederverbinden zugestellt, genau einmal'); ok(await pa.locator('.ob-msg').count() === 0, 'Warteschlange ist danach leer');
  await pa.screenshot({ path: '/tmp/e2e/outbox.png' });
  console.log('Fehler', A.errs.filter(e => !/404|409|401/.test(e)), B.errs.filter(e => !/404|409|401/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
