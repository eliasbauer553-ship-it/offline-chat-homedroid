const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), q = A.page;
  const nb = await (await A.ctx.request.post(BASE + '/api/komu/boards', { data: { name: 'X ' + Date.now() } })).json();
  await q.goto(BASE + '/apps/komuboard/?board=' + nb.board.id); await wait(1200);
  const mk = (o) => q.evaluate(o => import('/apps/komuboard/core.js').then(c => c.create(o)), o);
  const a = await mk({ type: 'sticky', x: 100, y: 300, w: 200, h: 200, text: 'A' }); const b = await mk({ type: 'shape', shape: 'rectangle', x: 400, y: 300, w: 200, h: 120, text: 'B' });
  await q.evaluate(() => { window.KOMU.K.view = { x: 0, y: 0, z: 1 }; window.KOMU.K.dirty = true; }); await wait(100);
  const get = id => q.evaluate(id => { const o = window.KOMU.K.objects[id]; return { x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot || 0, locked: o.locked }; }, id);
  // Einzel-Drehen: Griff liegt 30px über der oberen Mitte
  await q.evaluate(id => import('/apps/komuboard/core.js').then(c => c.select([id])), a); await wait(100);
  await q.mouse.move(200, 270); await q.mouse.down(); await q.mouse.move(400, 400, { steps: 6 }); await q.mouse.up(); await wait(200);
  const ra = await get(a); ok(Math.abs(ra.rot - 90) < 4, 'Drehen per Griff ≈ 90°: ' + ra.rot.toFixed(1));
  // Mehrfach: beide auswählen, skalieren per Eckgriff
  await q.evaluate(ids => import('/apps/komuboard/core.js').then(c => c.select(ids)), [a, b]); await wait(100);
  const before = [await get(a), await get(b)];
  const bb = await q.evaluate(() => { const K = window.KOMU.K; const E = null; return null; });
  // untere rechte Ecke der Gesamtauswahl (Weltkoordinaten): über Engine ermitteln
  const br2 = await q.evaluate(() => import('/apps/komuboard/engine.js').then(e => { const K = window.KOMU.K; const u = e.unionBounds([...K.sel].map(i => K.objects[i]), K.objects); return [u.x1, u.y1, u.x0, u.y0]; }));
  await q.mouse.move(br2[0], br2[1]); await q.mouse.down(); await q.mouse.move(br2[0] + (br2[0] - br2[2]), br2[1] + (br2[1] - br2[3]), { steps: 6 }); await q.mouse.up(); await wait(200);
  const after = [await get(a), await get(b)];
  ok(after[1].w > before[1].w * 1.6 && after[0].w > before[0].w * 1.6, 'Mehrfachauswahl skaliert: ' + before[1].w + ' → ' + after[1].w.toFixed(0));
  // Sperren verhindert Bewegen und Löschen
  await q.evaluate(id => import('/apps/komuboard/core.js').then(c => { c.select([id]); c.lockSel(true); }), b); await wait(100);
  const lb = await get(b); await q.evaluate(id => import('/apps/komuboard/core.js').then(c => { c.select([id]); c.deleteSel(); c.nudge(50, 50); }), b); await wait(150);
  const lb2 = await get(b); ok(lb2.x === lb.x && lb2.y === lb.y && lb2.locked, 'Gesperrtes Objekt bleibt unverändert');
  // Leistung: 1500 Striche
  await q.evaluate(async () => { const c = await import('/apps/komuboard/core.js'); const ops = []; for (let i = 0; i < 1500; i++) { const pts = []; for (let k = 0; k < 20; k++) pts.push(k / 19, Math.sin(k / 3 + i) * .5 + .5); ops.push({ t: 'put', o: { id: 'perf' + String(i).padStart(5, '0'), type: 'stroke', x: (i % 50) * 60, y: Math.floor(i / 50) * 40, w: 50, h: 30, rot: 0, pts, color: '#222222', width: 3 } }); } c.emit({ t: 'batch', ops }); });
  await wait(500);
  const t = await q.evaluate(async () => { const K = window.KOMU.K; K.view = { x: 0, y: 0, z: 0.5 }; const t0 = performance.now(); for (let i = 0; i < 20; i++) { K.view.x += 3; K.dirty = true; await new Promise(r => requestAnimationFrame(r)); } return (performance.now() - t0) / 20; });
  ok(t < 60, 'Bildaufbau mit 1500 Strichen: ' + t.toFixed(1) + ' ms pro Bild');
  console.log('Fehler', A.errs.filter(e => !/404/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
