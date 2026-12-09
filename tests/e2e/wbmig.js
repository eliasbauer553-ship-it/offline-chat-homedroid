const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), p = A.page; await p.goto(BASE + '/'); await wait(2500);
  // Altes Whiteboard füllen
  await p.evaluate(() => { const room = activeRoom; const o = (t, x) => ({ type: 'wbadd', roomId: room, o: { id: 'wbm' + Math.random().toString(36).slice(2, 10), t, ...x } }); emit(o('rect', { c: '#ffffff', w: 3, x: 100, y: 100, x2: 300, y2: 200, fill: '' })); emit(o('text', { c: '#ffffff', x: 120, y: 130, text: 'Altes Brett', fs: 28 })); emit(o('pen', { c: '#ff8800', w: 5, p: [50, 50, 80, 90, 130, 70, 160, 120] })); });
  await wait(800);
  await p.click('#tools-open'); await p.locator('button:visible:has-text("Whiteboard")').first().click(); await wait(1200);
  ok(await p.locator('#wb-komu').count() === 1, 'Whiteboard hat den Knopf „Ins Komuboard übernehmen“');
  await p.click('#wb-komu'); await wait(3500);
  const fr = p.frames().find(f => /apps\/komuboard/.test(f.url())); ok(!!fr, 'Komuboard öffnet nach der Übernahme');
  if (fr) { await wait(1200); const n = await fr.evaluate(() => Object.keys(window.KOMU.K.objects).length); const types = await fr.evaluate(() => Object.values(window.KOMU.K.objects).map(o => o.type).sort().join(',')); console.log('Objekte im Komuboard:', n, types); ok(n >= 3, 'Alte Striche, Form und Text sind im Komuboard'); await p.screenshot({ path: '/tmp/e2e/wbmig.png' }); }
  console.log('Fehler', A.errs.filter(e => !/404|409|401/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
