const { chromium } = require('/opt/npm-tools/node_modules/playwright-core');
const BASE = 'http://chat.test:3999';
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
async function mk(br, name) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); const errs = [];
  page.on('console', m => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await page.goto(BASE + '/');
  const r = await page.evaluate(async n => { let r = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, displayName: n, password: 'passwort12345' }) }); if (!r.ok) r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, password: 'passwort12345' }) }); return r.status; }, name);
  if (r !== 200) throw new Error('login ' + r);
  return { page, errs };
}
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--host-resolver-rules=MAP chat.test 127.0.0.1'] });
  const A = await mk(br, 'anna'), B = await mk(br, 'ben'); const pa = A.page, pb = B.page;
  const nb = await pa.evaluate(async () => (await (await fetch('/api/komu/boards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'HTTP ' + Date.now() }) })).json()));
  for (const p of [pa, pb]) await p.goto(BASE + '/apps/komuboard/?board=' + nb.board.id);
  await wait(1500);
  ok(await pa.evaluate(() => window.isSecureContext) === false, 'Kontext ist unsicher (reines HTTP über Netzwerk-Adresse)');
  ok(await pa.evaluate(() => window.KOMU.K.status) === 'online', 'Komuboard verbindet über ws:// ohne TLS');
  await pa.keyboard.press('n'); await pa.mouse.click(500, 350); await pa.keyboard.type('per HTTP'); await pa.keyboard.press('Escape'); await wait(400);
  ok(await pb.evaluate(() => Object.values(window.KOMU.K.objects).some(o => o.text === 'per HTTP')), 'Echtzeit-Zusammenarbeit über HTTP');
  await pa.keyboard.press('p'); await pa.mouse.move(300, 500); await pa.mouse.down(); await pa.mouse.move(420, 520, { steps: 6 }); await pa.mouse.up(); await wait(300);
  ok(await pb.evaluate(() => Object.values(window.KOMU.K.objects).some(o => o.type === 'stroke')), 'Zeichnen live über HTTP');
  await pa.click('#btn-share'); await pa.click('#sh-copy'); await wait(200);
  ok((await pa.locator('.toast').allTextContents()).some(t => /Link kopiert/.test(t)), 'Link kopieren ohne Zwischenablage-Schnittstelle (Rückfall)');
  await pa.keyboard.press('Escape'); await pa.click('#btn-export'); const [dl] = await Promise.all([pa.waitForEvent('download'), pa.click('#ex-dl')]);
  ok((await dl.path()).length > 0, 'Export-Download über HTTP');
  await pa.goto(BASE + '/'); await wait(1800);
  console.log('Chat: sicher=', await pa.evaluate(() => window.isSecureContext), 'mediaDevices=', await pa.evaluate(() => !!navigator.mediaDevices), 'serviceWorker=', await pa.evaluate(() => 'serviceWorker' in navigator), 'Notification=', await pa.evaluate(() => typeof Notification));
  console.log('Fehler Anna', A.errs.filter(e => !/404/.test(e)), 'Ben', B.errs.filter(e => !/404/.test(e)));
  console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
