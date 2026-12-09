const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), B = await user(br, 'ben');
  const nb = await (await A.ctx.request.post(BASE + '/api/komu/boards', { data: { name: 'Sync ' + Date.now() } })).json();
  for (const u of [A, B]) await u.page.goto(BASE + '/apps/komuboard/?board=' + nb.board.id);
  await wait(1300); const pa = A.page, pb = B.page;
  const state = p => p.evaluate(() => JSON.stringify(window.KOMU.K.order.map(id => { const o = window.KOMU.K.objects[id]; return [id, o.x, o.y, o.w, o.h, o.text, o.bg]; })));
  // Gleichzeitige Änderungen am selben Objekt
  await pa.evaluate(() => { const K = window.KOMU.K; K.tool = 'sticky'; });
  await pa.mouse.click(500, 300); await pa.keyboard.press('Escape'); await wait(400);
  const id = await pa.evaluate(() => window.KOMU.K.order[0]);
  for (let r = 0; r < 25; r++) {
    await Promise.all([
      pa.evaluate(([id, r]) => { const K = window.KOMU.K; K.sel = new Set([id]); window.KOMUTEST = 1; }, [id, r]),
      pb.evaluate(([id, r]) => { const K = window.KOMU.K; K.sel = new Set([id]); }, [id, r]),
    ]);
    await Promise.all([
      pa.evaluate(([id, r]) => { import('/apps/komuboard/core.js').then(c => c.emit({ t: 'upd', id, p: { x: 1000 + r, bg: '#bfdbfe' } })); }, [id, r]),
      pb.evaluate(([id, r]) => { import('/apps/komuboard/core.js').then(c => c.emit({ t: 'upd', id, p: { x: 2000 + r, bg: '#bbf7d0', y: 77 } })); }, [id, r]),
    ]);
    await wait(120);
    const [sa, sb] = [await state(pa), await state(pb)];
    if (sa !== sb) { ok(false, 'Divergenz in Runde ' + r + '\n A=' + sa + '\n B=' + sb); break; }
    if (r === 24) ok(true, '25 Runden gleichzeitiger Änderungen: beide Seiten identisch');
  }
  // Verbindungsabbruch: Änderungen offline werden nachgereicht
  await pb.evaluate(() => window.KOMU.net.drop());
  await pb.evaluate(() => import('/apps/komuboard/core.js').then(c => c.emit({ t: 'put', o: { id: 'offline-note-1', type: 'sticky', x: 5, y: 5, w: 100, h: 100, text: 'offline entstanden' } })));
  await wait(2500);
  const hasA = await pa.evaluate(() => !!window.KOMU.K.objects['offline-note-1']);
  ok(hasA, 'Offline erstellte Notiz erscheint nach Wiederverbindung bei Anna');
  ok(await pb.evaluate(() => window.KOMU.K.status) === 'online', 'Ben wieder online');
  // Anna bricht mitten im Strich ab -> Strich wird fertig gemacht
  await pa.keyboard.press('p'); await pa.mouse.move(300, 600); await pa.mouse.down(); await pa.mouse.move(380, 620, { steps: 5 }); await wait(150);
  await pa.close(); await wait(500);
  const strokes = await pb.evaluate(() => Object.values(window.KOMU.K.objects).filter(o => o.type === 'stroke').map(o => ({ live: !!o.live, w: o.w })));
  ok(strokes.length === 1 && !strokes[0].live && strokes[0].w > 50, 'Abgebrochener Strich wird abgeschlossen: ' + JSON.stringify(strokes));
  console.log('Fehler', B.errs); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
