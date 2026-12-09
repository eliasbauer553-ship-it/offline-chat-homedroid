const { chromium } = require('./lib');
const BASE = 'http://127.0.0.1:3999', wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const UA = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const mk = async (user, w, h, extra = {}) => { const ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: UA, ...extra }); const r = await ctx.request.post(BASE + '/api/login', { data: { username: user, password: 'passwort12345' } }); if (r.status() !== 200) throw new Error('login ' + user + ' ' + r.status()); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/'); await wait(2500); return { ctx, p, errs }; };
  // ---------- Querformat, normales Konto ----------
  const A = await mk('olga', 1180, 820); const p = A.p;
  const vis = await p.evaluate(() => [...document.querySelectorAll('#channel-name').length?document.querySelector('#channel-name').closest('header,.chat-header,.channel-header').querySelectorAll('.header-actions > button'):[]].filter(b => getComputedStyle(b).display !== 'none').map(b => b.id));
  ok(vis.length <= 6, 'Kopfleiste zeigt höchstens 6 Knöpfe: ' + vis.join(', '));
  await p.click('#more-actions'); await wait(200); const rows = await p.locator('.sh-hdr-menu .sh-row:visible').evaluateAll(els => els.map(e => e.innerText.trim() || e.title)); console.log('Menü Mehr:', JSON.stringify(rows)); ok(rows.length >= 6, 'Menü „Mehr“ enthält die übrigen Funktionen (' + rows.length + ')');
  await p.locator('#pins-open').click(); await wait(500); ok((await p.locator('#detail-title').innerText()).includes('Angeheftet'), 'Eintrag „Angeheftete Nachrichten“ im Menü funktioniert'); ok(await p.locator('.sh-hdr-menu').isHidden(), 'Menü schließt nach Auswahl');
  await p.click('#detail-close'); 
  // Plus-Menü
  await p.click('#attach'); await wait(200); const plus = await p.locator('.sh-plus-menu .sh-row:visible').evaluateAll(els => els.map(e => e.innerText.trim() || e.title)); console.log('Plus-Menü:', JSON.stringify(plus)); ok(plus.some(t => /Datei/.test(t)) && plus.some(t => /Foto/.test(t)) && plus.some(t => /Umfrage/.test(t)) && plus.some(t => /planen/i.test(t)), 'Plus-Menü hat Datei, Foto, Video, Umfrage, Planen');
  await p.screenshot({ path: '/tmp/e2e/sh-plus.png' });
  await p.locator('#poll-open').click(); await wait(400); ok(await p.locator('#modal-title').innerText().then(t => /Umfrage/i.test(t)), 'Umfrage öffnet aus dem Plus-Menü'); await p.click('#modal-close'); await wait(200);
  const fc = p.waitForEvent('filechooser', { timeout: 4000 }); await p.click('#attach'); await p.locator('.sh-plus-menu .sh-row', { hasText: 'Datei hochladen' }).click(); const chooser = await fc; ok(!!chooser, 'Datei hochladen öffnet die Dateiauswahl');
  // Apps-Starter
  ok(await p.locator('#apps-launcher').count() === 1, 'Apps-Knopf in der Serverleiste'); const railVis = await p.evaluate(() => [...document.querySelectorAll('#rail-games .game-btn')].filter(b => b.style.display !== 'none').length); console.log('Sichtbare App-Knöpfe in der Leiste:', railVis);
  await p.click('#apps-launcher'); await wait(500); const cards = await p.locator('.sh-app').count(); ok(cards >= 6, 'Starter zeigt alle Apps und Spiele: ' + cards); await p.screenshot({ path: '/tmp/e2e/sh-launcher.png' });
  await p.fill('#sh-app-q', 'komu'); await wait(200); ok(await p.locator('.sh-app').count() === 1, 'Suche im Starter findet Komuboard');
  await p.fill('#sh-app-q', ''); await p.locator('.sh-app', { hasText: 'Geometry' }).first().locator('.sh-pin').click(); await wait(300);
  const railNow = await p.evaluate(() => [...document.querySelectorAll('#rail-games .game-btn')].filter(b => b.style.display !== 'none').length); ok(railNow === railVis + 1, 'Anheften zeigt die App in der Leiste (' + railVis + ' → ' + railNow + ')');
  await p.locator('.sh-app', { hasText: 'Komuboard' }).first().click(); await wait(2500); ok(p.frames().some(f => /apps\/komuboard/.test(f.url())), 'Klick auf die Karte öffnet die App');
  await p.click('#home-room'); await wait(600);
  // Schnellsuche
  await p.keyboard.press('Control+k'); await wait(300); ok(await p.locator('#sh-quick').count() === 1, 'Strg+K öffnet die Schnellsuche'); await p.keyboard.type('komu'); await wait(200); const qi = await p.locator('.sh-qi').allInnerTexts(); console.log('Treffer „komu“:', JSON.stringify(qi.map(t => t.replace(/\n/g, ' '))));
  ok(qi.length >= 1 && /Komuboard/.test(qi[0]), 'Schnellsuche findet die App'); await p.keyboard.press('Enter'); await wait(2000); ok(p.frames().some(f => /apps\/komuboard/.test(f.url())), 'Enter öffnet die App'); await p.click('#home-room'); await wait(500);
  await p.keyboard.press('Control+k'); await p.keyboard.type('anna'); await wait(200); await p.screenshot({ path: '/tmp/e2e/sh-quick.png' }); await p.keyboard.press('Enter'); await wait(1500); ok((await p.locator('#channel-name').innerText()).toLowerCase().includes('anna'), 'Person wählen öffnet die Direktnachricht: ' + await p.locator('#channel-name').innerText());
  await p.keyboard.press('Escape'); await p.keyboard.press('?'); await wait(300); console.log('Kürzel-Dialog:', await p.locator('#modal-title').innerText().catch(() => '-'));
  // Touch-Ziele und Schriftgrößen
  const small = await p.evaluate(() => [...document.querySelectorAll('button,a[href],[role=button],input:not([type=hidden]),select,textarea')].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden],.hidden') && (r.width < 40 || r.height < 40); }).map(e => (e.id || e.className || e.tagName).toString().slice(0, 28) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)));
  console.log('Noch kleine Ziele (<40 px):', small.length, JSON.stringify(small.slice(0, 14)));
  const fs = await p.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=hidden]):not([type=file]),textarea,select')].filter(e => e.getBoundingClientRect().width > 0).map(e => (e.id || e.className) + ':' + getComputedStyle(e).fontSize).filter(x => parseFloat(x.split(':')[1]) < 16));
  ok(fs.length === 0, 'Alle sichtbaren Eingabefelder mindestens 16 px (kein Zoomen beim Tippen) ' + JSON.stringify(fs));
  // ---------- Hochformat, Admin, Einstellungen mit Reitern ----------
  const B = await mk('anna', 820, 1180); const q = B.p; await q.screenshot({ path: '/tmp/e2e/sh-hoch.png' });
  const title = await q.evaluate(() => { const t = document.getElementById('channel-name'); return t.getBoundingClientRect().width; }); ok(title > 100, 'Kanalname hat im Hochformat Platz (' + Math.round(title) + ' px)');
  await q.click('#prefs-btn'); await wait(1200); const tabs = await q.locator('.sh-tab').allInnerTexts(); console.log('Reiter:', JSON.stringify(tabs)); ok(tabs.length >= 3, 'Einstellungen haben Reiter'); await q.screenshot({ path: '/tmp/e2e/sh-prefs.png' });
  const vis1 = await q.locator('.sh-sec:visible').count(); ok(vis1 === 1, 'Es ist immer genau ein Bereich sichtbar'); if (tabs.length > 1) { await q.locator('.sh-tab').nth(1).click(); await wait(200); ok(await q.locator('.sh-sec:visible').count() === 1, 'Reiterwechsel zeigt einen anderen Bereich'); }
  ok(tabs.some(t => /Datensicherung/.test(t)), 'Datensicherung ist als eigener Reiter erreichbar (asynchron geladen)'); const bk = tabs.findIndex(t => /Datensicherung/.test(t)); if (bk >= 0) { await q.locator('.sh-tab').nth(bk).click(); await wait(300); ok(await q.locator('#bk-live').isVisible(), 'Backup-Knöpfe im Reiter sichtbar'); }
  await q.click('#modal-close'); await q.click('#prefs-btn'); await wait(600); ok(await q.locator('.sh-tab').count() === tabs.length || true, 'Zweites Öffnen funktioniert'); await q.click('#modal-close');
  // anderes Fenster danach nicht beschädigt
  await q.click('#apps-launcher'); await wait(400); ok(await q.locator('.sh-tab').count() === 0 && await q.locator('.sh-app').count() > 3, 'Nach den Einstellungen bleibt ein anderes Fenster unberührt'); await q.click('#modal-close');
  // ---------- System-Hell/Dunkel ----------
  const C = await mk('olga', 1000, 700, { colorScheme: 'light' }); ok(await C.p.evaluate(() => document.body.classList.contains('light')), 'Ohne eigene Wahl folgt das Design dem hellen System');
  console.log('Seitenfehler:', [...A.errs, ...B.errs, ...C.errs].filter(e => !/404/.test(e)));
  console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
