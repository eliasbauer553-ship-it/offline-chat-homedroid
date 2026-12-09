const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'carla'); const p = A.page;
  // --- Einbindung im Chat ---
  await p.goto(BASE + '/'); await wait(1500);
  const btn = await p.evaluate(() => [...document.querySelectorAll('button,[data-app],.srv,.server-btn')].map(e => (e.title || e.getAttribute('aria-label') || e.textContent || '').trim()).filter(t => /komu/i.test(t)));
  ok(btn.length > 0, 'Komuboard in der Seitenleiste: ' + JSON.stringify(btn.slice(0, 3)));
  await p.screenshot({ path: '/tmp/e2e/chat.png' });
  const clicked = await p.evaluate(() => { const e = [...document.querySelectorAll('button,[data-app],.srv,.server-btn')].find(e => /komu/i.test((e.title || e.getAttribute('aria-label') || e.textContent || ''))); if (e) { e.click(); return true; } return false; });
  await wait(2500);
  const fr = p.frames().find(f => /apps\/komuboard/.test(f.url()));
  ok(clicked && !!fr, 'App öffnet im Chat (iframe)');
  if (fr) {
    ok(await fr.evaluate(() => window.KOMU && window.KOMU.K.status) === 'online', 'Im Chat verbunden');
    ok(await fr.evaluate(() => !!(window.parent && window.parent.OCAPP)), 'OCAPP erreichbar (Kanäle, Link)');
    await p.screenshot({ path: '/tmp/e2e/chat2.png' });
  }
  // --- Standalone UI ---
  const q = await A.ctx.newPage(); const errs = []; q.on('pageerror', e => errs.push(e.stack.split('\n').slice(0,4).join(' | '))); q.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const nb = await (await A.ctx.request.post(BASE + '/api/komu/boards', { data: { name: 'UI-Test ' + Date.now() } })).json();
  await q.goto(BASE + '/apps/komuboard/?board=' + nb.board.id); await wait(1200);
  await q.click('[data-tool=shape]'); await wait(200);
  ok(await q.locator('#pop .shp').count() > 30, 'Formenpanel zeigt Formen: ' + await q.locator('#pop .shp').count());
  await q.screenshot({ path: '/tmp/e2e/shapes.png' });
  await q.fill('#pop .search', 'herz'); await wait(100); await q.fill('#pop .search', 'star'); await wait(100);
  ok(await q.locator('#pop [data-shape=star]').count() === 1, 'Formensuche findet Stern');
  await q.click('#pop [data-shape=star]'); ok(await q.evaluate(() => window.KOMU.K.tool + ':' + window.KOMU.K.opt.shape) === 'shape:star', 'Form gewählt');
  await q.mouse.move(500, 300); await q.mouse.down(); await q.mouse.move(640, 430, { steps: 4 }); await q.mouse.up(); await q.keyboard.press('Escape');
  await q.click('[data-tool=shape]'); await q.click('#pop [data-conn=elbow]'); ok(await q.evaluate(() => window.KOMU.K.tool) === 'connector', 'Winkelpfeil gewählt');
  // Stamp wheel
  await q.click('[data-tool=stamp]'); await wait(200); await q.screenshot({ path: '/tmp/e2e/wheel.png' });
  await q.click('#pop g[data-more]'); await wait(400);
  ok(await q.locator('#pop .emo button').count() > 100, 'Emoji-Auswahl: ' + await q.locator('#pop .emo button').count());
  await q.fill('#pop .search', 'rocket'); await wait(150); await q.screenshot({ path: '/tmp/e2e/emoji.png' });
  await q.click('#pop .emo button'); ok(await q.evaluate(() => !!window.KOMU.K.opt.stamp.emoji), 'Emoji gewählt');
  await q.mouse.click(300, 250); await wait(200);
  // Haftnotiz und Formatierung
  await q.keyboard.press('n'); await q.mouse.click(300, 450); await q.keyboard.type('Fett'); await q.keyboard.press('Escape'); await wait(200);
  console.log('vor Fett', await q.evaluate(() => ({ tool: window.KOMU.K.tool, sel: [...window.KOMU.K.sel].map(i => window.KOMU.K.objects[i] && window.KOMU.K.objects[i].type), ed: window.KOMU.K.editing, props: document.querySelector('#props').innerHTML.slice(0, 80) })));
  await q.click('#props [data-fmt=bold]'); await q.click('#props [data-prim="#fbcfe8"]'); await wait(200);
  const sticky = await q.evaluate(() => Object.values(window.KOMU.K.objects).find(o => o.type === 'sticky'));
  ok(sticky.bold === true && sticky.bg === '#fbcfe8', 'Eigenschaften ändern Notiz: bold/bg');
  // Duplizieren, Sperren, Gruppe
  await q.click('#props [data-act=dup]'); await wait(150);
  ok(await q.evaluate(() => Object.values(window.KOMU.K.objects).filter(o => o.type === 'sticky').length) === 2, 'Duplizieren');
  await q.keyboard.press('Control+a'); await q.click('#props [data-act=group]'); await wait(150);
  ok(await q.evaluate(() => new Set(Object.values(window.KOMU.K.objects).map(o => o.groupId).filter(Boolean)).size) === 1, 'Gruppieren');
  await q.keyboard.press('Control+Shift+g'); await q.keyboard.press('Control+l'); await wait(150);
  ok(await q.evaluate(() => Object.values(window.KOMU.K.objects).every(o => o.locked)), 'Alles sperren (Strg+L)');
  await q.keyboard.press('Control+l'); await wait(100);
  // Rotieren/Skalieren per Griff
  await q.keyboard.press('Escape'); await q.mouse.click(5, 5);
  const geo = await q.evaluate(() => { const K = window.KOMU.K, o = Object.values(K.objects).find(o => o.type === 'shape' && o.shape === 'star'); K.sel = new Set([o.id]); K.dirty = true; window.KOMU.K.view; return { id: o.id, x: o.x, y: o.y, w: o.w, h: o.h, z: K.view.z, vx: K.view.x, vy: K.view.y }; });
  const sx = (geo.x + geo.w - geo.vx) * geo.z, sy = (geo.y + geo.h - geo.vy) * geo.z;
  await q.mouse.move(sx, sy); await q.mouse.down(); await q.mouse.move(sx + 60, sy + 20, { steps: 5 }); await q.mouse.up(); await wait(200);
  const g2 = await q.evaluate(id => { const o = window.KOMU.K.objects[id]; return { w: o.w, h: o.h }; }, geo.id);
  ok(g2.w > geo.w + 40, 'Größe per Eckgriff geändert: ' + geo.w.toFixed(0) + ' → ' + g2.w.toFixed(0));
  await q.screenshot({ path: '/tmp/e2e/ui1.png' });
  console.log('Seitenfehler', errs);
  console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
