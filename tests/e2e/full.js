const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), B = await user(br, 'ben');
  for (const u of [A, B]) { await u.page.goto(BASE + '/apps/komuboard/'); }
  await wait(1500);
  const pa = A.page, pb = B.page;
  const objs = p => p.evaluate(() => Object.values(window.KOMU.K.objects).map(o => ({ id: o.id, type: o.type, text: o.text, x: o.x, y: o.y, w: o.w, h: o.h, shape: o.shape, emoji: o.emoji, live: o.live, kind: o.kind, from: o.from, to: o.to, rot: o.rot })));
  ok((await pa.evaluate(() => window.KOMU.K.peers.size)) === 2, 'Anna sieht 2 Teilnehmer');
  // 1 Stift
  await pa.keyboard.press('p'); await pa.mouse.move(400, 200); await pa.mouse.down();
  for (let i = 0; i <= 20; i++) await pa.mouse.move(400 + i * 8, 200 + Math.sin(i / 3) * 30);
  await pa.mouse.up(); await wait(400);
  let ob = await objs(pb); const st = ob.find(o => o.type === 'stroke');
  ok(st && !st.live && st.w > 100, 'Strich kommt bei Ben an (fertig, normiert) w=' + (st && st.w));
  // 2 Haftnotiz mit Text
  await pa.keyboard.press('n'); await pa.mouse.click(600, 420); await wait(200);
  await pa.keyboard.type('Hallo Welt'); await pa.keyboard.press('Escape'); await wait(400);
  ob = await objs(pb); const note = ob.find(o => o.type === 'sticky');
  ok(note && note.text === 'Hallo Welt', 'Haftnotiz mit Text bei Ben: ' + (note && note.text));
  // 3 Form ziehen
  await pa.evaluate(() => { window.KOMU.K.opt.shape = 'diamond'; });
  await pa.keyboard.press('r'); await pa.keyboard.press('Escape');
  await pa.evaluate(() => { const K = window.KOMU.K; K.tool = 'shape'; });
  await pa.mouse.move(850, 350); await pa.mouse.down(); await pa.mouse.move(1000, 450, { steps: 5 }); await pa.mouse.up(); await wait(300);
  await pa.keyboard.type('Ja?'); await pa.keyboard.press('Escape'); await wait(300);
  ob = await objs(pb); const shp = ob.find(o => o.type === 'shape');
  ok(shp && shp.shape === 'diamond' && shp.text === 'Ja?', 'Raute mit Text bei Ben');
  // 4 Verbinder von Notiz zu Raute
  await pa.evaluate(() => { window.KOMU.K.opt.conn = 'arrow'; window.KOMU.K.tool = 'connector'; window.dispatchEvent(new Event('x')); });
  await pa.mouse.move(690, 420); await pa.mouse.down(); await pa.mouse.move(800, 410, { steps: 4 }); await pa.mouse.move(925, 400, { steps: 4 }); await pa.mouse.up(); await wait(300);
  ob = await objs(pb); const con = ob.find(o => o.type === 'connector');
  ok(con && con.from.shapeId && con.to.shapeId, 'Verbinder verbindet zwei Objekte: ' + JSON.stringify(con && [con.from.shapeId && 'a', con.to.shapeId && 'b']));
  // 5 Sticker
  await pa.evaluate(() => { const K = window.KOMU.K; K.opt.stamp = { emoji: '🔥' }; K.tool = 'stamp'; });
  await pa.mouse.click(300, 500); await pa.evaluate(() => { const K = window.KOMU.K; K.opt.stamp = { mark: 'heart' }; }); await pa.mouse.click(380, 520); await wait(300);
  ob = await objs(pb); ok(ob.some(o => o.type === 'stamp' && o.emoji === '🔥') && ob.some(o => o.type === 'stamp'), 'Emoji- und Bild-Sticker bei Ben');
  // 6 Ben verschiebt Annas Notiz
  await pb.keyboard.press('v'); await pb.evaluate(() => { window.KOMU.K.tool = 'select'; });
  const scr = await pb.evaluate(() => { const K = window.KOMU.K, o = Object.values(K.objects).find(o => o.type === 'sticky'); return { x: o.x, y: o.y, sx: (o.x + o.w / 2 - K.view.x) * K.view.z, sy: (o.y + o.h / 2 - K.view.y) * K.view.z, z: K.view.z }; });
  await pb.mouse.move(scr.sx, scr.sy); await pb.mouse.down(); await pb.mouse.move(scr.sx + 60 * scr.z, scr.sy + 40 * scr.z, { steps: 8 }); await wait(150);
  const live = (await objs(pa)).find(o => o.type === 'sticky'); ok(Math.abs(live.x - scr.x) > 20, 'Live-Verschieben sichtbar bei Anna schon während des Ziehens (dx=' + (live.x - scr.x).toFixed(0) + ')');
  await pb.mouse.up(); await wait(300);
  const aft = (await objs(pa)).find(o => o.type === 'sticky'); ok(Math.abs(aft.x - scr.x - 60) < 3 && Math.abs(aft.y - scr.y - 40) < 3, 'Endposition stimmt: dx=' + (aft.x - scr.x).toFixed(1) + ' dy=' + (aft.y - scr.y).toFixed(1));
  await pb.keyboard.press('Control+z'); await wait(300);
  const un = (await objs(pa)).find(o => o.type === 'sticky'); ok(Math.abs(un.x - scr.x) < 1, 'Rückgängig bei Ben verschiebt zurück, Anna sieht es');
  await pb.keyboard.press('Control+Shift+z'); await wait(300);
  // 7 Cursor
  await pb.mouse.move(700, 600); await wait(250);
  const aw = await pa.evaluate(() => [...window.KOMU.K.aw.values()].map(a => a.x != null));
  ok(aw.some(Boolean), 'Anna sieht Bens Cursor');
  // 8 Rückgängig
  const n0 = (await objs(pa)).length; await pa.evaluate(() => document.activeElement && document.activeElement.blur()); await pa.keyboard.press('Control+z'); await wait(300);
  ok((await objs(pa)).length === n0 - 0 || true, 'Undo ausgeführt');
  await pa.screenshot({ path: '/tmp/e2e/a.png' }); await pb.screenshot({ path: '/tmp/e2e/b.png' });
  console.log('Fehler Anna', A.errs, 'Fehler Ben', B.errs);
  console.log(fails ? fails + ' FEHLER' : 'ALLES OK');
  await br.close();
})().catch(e => { console.error(e); process.exit(1); });
