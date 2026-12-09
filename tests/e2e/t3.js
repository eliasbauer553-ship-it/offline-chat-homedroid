const { chromium, BASE, user } = require('./lib');
const fs = require('fs');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'dora'); const q = A.page; const errs = [];
  q.on('pageerror', e => errs.push(e.stack.split('\n').slice(0, 3).join(' | '))); q.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const nb = await (await A.ctx.request.post(BASE + '/api/komu/boards', { data: { name: 'T3 ' + Date.now() } })).json();
  await q.goto(BASE + '/apps/komuboard/?board=' + nb.board.id); await wait(1200);
  const objs = () => q.evaluate(() => Object.values(window.KOMU.K.objects));
  const scr = (wx, wy) => q.evaluate(([x, y]) => { const v = window.KOMU.K.view; return [(x - v.x) * v.z, (y - v.y) * v.z]; }, [wx, wy]);
  // Text-Werkzeug
  await q.keyboard.press('t'); await q.mouse.click(400, 200); await q.keyboard.type('Titel Text'); await q.keyboard.press('Escape'); await wait(200);
  ok((await objs()).some(o => o.type === 'text' && o.text === 'Titel Text'), 'Textfeld angelegt');
  // leeres Textfeld verschwindet
  await q.keyboard.press('t'); await q.mouse.click(700, 200); await q.keyboard.press('Escape'); await wait(200);
  ok((await objs()).filter(o => o.type === 'text').length === 1, 'Leeres Textfeld wird entfernt');
  // Textmarker + Strich + Radierer
  await q.keyboard.press('m'); await q.mouse.move(300, 400); await q.mouse.down(); await q.mouse.move(500, 410, { steps: 8 }); await q.mouse.up();
  await q.keyboard.press('p'); await q.mouse.move(300, 500); await q.mouse.down(); await q.mouse.move(500, 520, { steps: 8 }); await q.mouse.up(); await wait(200);
  ok((await objs()).filter(o => o.type === 'stroke').length === 2, 'Marker und Stift');
  await q.keyboard.press('e'); await q.mouse.move(400, 520); await q.mouse.down(); await q.mouse.move(402, 516, { steps: 3 }); await q.mouse.up(); await wait(200);
  ok((await objs()).filter(o => o.type === 'stroke').length === 1, 'Radierer entfernt Strich');
  await q.keyboard.press('Control+z'); await wait(200); ok((await objs()).filter(o => o.type === 'stroke').length === 2, 'Radieren rückgängig');
  // Bild hochladen
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');
    await q.setInputFiles('#file-img', '/tmp/e2e/t.png'); await wait(1200);
  const img = (await objs()).find(o => o.type === 'image'); ok(img && /^[a-f0-9]{64}$/.test(img.key), 'Bild hochgeladen und platziert');
  console.log('toasts:', await q.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent)));
  // SVG-Form importieren
  fs.writeFileSync('/tmp/e2e/f.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 90 L50 10 L90 90 Z M30 70 L70 70"/><script>alert(1)</script></svg>');
  await q.setInputFiles('#file-svg', '/tmp/e2e/f.svg'); await wait(300);
  ok(await q.evaluate(() => window.KOMU.K.opt.shape === 'custom' && !/script/.test(window.KOMU.K.opt.custom.svg)), 'SVG-Form importiert und bereinigt');
  await q.mouse.move(800, 300); await q.mouse.down(); await q.mouse.move(920, 420, { steps: 4 }); await q.mouse.up(); await q.keyboard.press('Escape'); await wait(200);
  ok((await objs()).some(o => o.type === 'shape' && o.shape === 'custom'), 'Eigene Form platziert');
  // Kopieren/Einfügen
  await q.keyboard.press('Control+a'); await q.keyboard.press('Control+c'); await q.keyboard.press('Control+v'); await wait(300);
  const total = (await objs()).length; ok(total >= 12, 'Alles kopiert/eingefügt (' + total + ' Objekte)');
  // Mehrfachauswahl drehen
  const sg = await q.evaluate(() => { const K = window.KOMU.K; return { n: K.sel.size }; });
  ok(sg.n >= 6, 'Eingefügte Objekte sind ausgewählt: ' + sg.n);
  // Export
  await q.keyboard.press('Escape'); await q.click('#btn-export'); await wait(200);
  await q.selectOption('#ex-fmt', 'png');
  const [dl] = await Promise.all([q.waitForEvent('download'), q.click('#ex-dl')]);
  const pth = await dl.path(); const buf = fs.readFileSync(pth); ok(buf.slice(1, 4).toString() === 'PNG' && buf.length > 2000, 'PNG-Export (' + buf.length + ' Byte, ' + dl.suggestedFilename() + ')');
  await q.click('#btn-export'); await wait(200); await q.selectOption('#ex-fmt', 'pdf');
  const [d2] = await Promise.all([q.waitForEvent('download'), q.click('#ex-dl')]);
  const pdf = fs.readFileSync(await d2.path()); ok(pdf.slice(0, 5).toString() === '%PDF-' && pdf.includes(Buffer.from('%%EOF')), 'PDF-Export (' + pdf.length + ' Byte)');
  fs.writeFileSync('/tmp/e2e/out.pdf', pdf);
  // Boards-Panel
  await q.click('#btn-boards'); await wait(300); ok(await q.locator('.brow').count() >= 2, 'Boards-Liste: ' + await q.locator('.brow').count());
  await q.fill('#nb-name', 'Zweites Board'); await q.click('#nb-add'); await wait(1200);
  ok(await q.evaluate(() => window.KOMU.K.board.name) === 'Zweites Board' && (await objs()).length === 0, 'Neues Board angelegt und gewechselt');
  await q.screenshot({ path: '/tmp/e2e/t3b.png' });
  // Teilen
  await q.click('#btn-share'); await wait(200); ok((await q.inputValue('#sh-link')).includes('board='), 'Teilen-Link: ' + await q.inputValue('#sh-link'));
  console.log('Fehler', errs); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
