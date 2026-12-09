const { chromium, BASE } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.request.post(BASE + '/api/login', { data: { username: 'anna', password: 'passwort12345' } });
  const q = await ctx.newPage(); const errs = []; q.on('pageerror', e => errs.push(e.message));
  const nb = await (await ctx.request.post(BASE + '/api/komu/boards', { data: { name: 'Touch ' + Date.now() } })).json();
  await q.goto(BASE + '/apps/komuboard/?board=' + nb.board.id); await wait(1200);
  const cdp = await ctx.newCDPSession(q);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 })) });
  const K = f => q.evaluate(f);
  // Ein Finger zeichnet
  await q.tap('[data-tool=pen]'); await wait(100);
  await touch('touchStart', [[300, 300]]); for (let i = 1; i <= 12; i++) await touch('touchMove', [[300 + i * 15, 300 + (i % 3) * 8]]); await touch('touchEnd', []); await wait(300);
  ok(await K(() => Object.values(window.KOMU.K.objects).filter(o => o.type === 'stroke').length) === 1, 'Ein Finger zeichnet Strich');
  // Zwei Finger zoomen, kein Strich entsteht
  const z0 = await K(() => window.KOMU.K.view.z);
  await touch('touchStart', [[400, 400], [500, 400]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[400 - i * 10, 400], [500 + i * 10, 400]]);
  await touch('touchEnd', []); await wait(300);
  const z1 = await K(() => window.KOMU.K.view.z);
  ok(z1 > z0 * 1.5, 'Zwei-Finger-Zoom: ' + z0.toFixed(2) + ' → ' + z1.toFixed(2));
  ok(await K(() => Object.values(window.KOMU.K.objects).filter(o => o.type === 'stroke').length) === 1, 'Zwei Finger hinterlassen keinen Strich');
  // Zwei Finger verschieben
  const v0 = await K(() => ({ ...window.KOMU.K.view }));
  await touch('touchStart', [[400, 400], [500, 400]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[400 + i * 10, 400 + i * 5], [500 + i * 10, 400 + i * 5]]); await touch('touchEnd', []); await wait(200);
  const v1 = await K(() => ({ ...window.KOMU.K.view }));
  ok(v1.x < v0.x - 20 && v1.y < v0.y - 10, 'Zwei-Finger-Verschieben');
  // Notiz per Tippen, Tastatur-Fokus
  await q.tap('[data-tool=sticky]'); await touch('touchStart', [[600, 500]]); await touch('touchEnd', []); await wait(300);
  ok(await K(() => document.activeElement && document.activeElement.id) === 'editor', 'Editor bekommt sofort Fokus (iPad-Tastatur)');
  await q.screenshot({ path: '/tmp/e2e/ipad.png' });
  console.log('Fehler', errs); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
