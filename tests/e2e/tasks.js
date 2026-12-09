const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const RUN = Date.now() % 100000;
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), B = await user(br, 'ben'); const pa = A.page, pb = B.page;
  for (const p of [pa, pb]) await p.goto(BASE + '/'); await wait(2500);
  // Öffnen über das Werkzeuge-Menü
  await pa.click('#tools-open'); await wait(300); const items = await pa.locator('.tools-menu button, .tools-menu .tool-item, #tools-menu button').allInnerTexts().catch(() => []); console.log('Werkzeuge:', JSON.stringify(items.map(t => t.replace(/\n/g, ' ')).slice(0, 8)));
  const entry = pa.locator('button:visible:has-text("Aufgaben")').first(); if (await entry.count()) await entry.click(); else await pa.evaluate(() => OCTasks.open());
  await wait(1200); ok(await pa.locator('.tk').count() === 1, 'Aufgaben-Fenster öffnet'); await pb.evaluate(() => OCTasks.open()); await wait(1200);
  ok(await pa.locator('.tk-col').count() >= 3, 'Standard-Board mit Spalten: ' + await pa.locator('.tk-col').count());
  // Karte anlegen, live bei Ben
  const t1 = 'Einkaufen ' + RUN; await pa.fill('[data-add] input >> nth=0', t1); await pa.keyboard.press('Enter'); await wait(700);
  ok(await pa.locator('.tk-card', { hasText: t1 }).count() === 1, 'Karte erscheint bei Anna'); ok(await pb.locator('.tk-card', { hasText: t1 }).count() === 1, 'Karte erscheint live bei Ben');
  // Ziehen mit der Maus in die zweite Spalte
  const card = pa.locator('.tk-card', { hasText: t1 }).first(), col2 = pa.locator('.tk-list').nth(1); const cb = await card.boundingBox(), lb = await col2.boundingBox();
  await pa.mouse.move(cb.x + 30, cb.y + 20); await pa.mouse.down(); await pa.mouse.move(cb.x + 60, cb.y + 40, { steps: 4 }); await pa.mouse.move(lb.x + 60, lb.y + 30, { steps: 8 }); await pa.screenshot({ path: '/tmp/e2e/tk-drag.png' }); await pa.mouse.up(); await wait(700);
  const where = async p => p.evaluate(t => { const c = [...document.querySelectorAll('.tk-card')].find(x => x.textContent.includes(t)); return c ? c.closest('.tk-col').querySelector('.tk-ct').value : null; }, t1);
  ok(await where(pa) === 'In Arbeit', 'Ziehen verschiebt die Karte in „In Arbeit“: ' + await where(pa)); ok(await where(pb) === 'In Arbeit', 'Ben sieht die verschobene Karte live');
  // Details: Fälligkeit, Priorität, Zuweisen, Checkliste, Kommentar
  await pa.locator('.tk-card', { hasText: t1 }).click(); await wait(400); ok(await pa.locator('.tk-sheet').count() === 1, 'Kartenblatt öffnet');
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10); await pa.fill('.tk-sheet [data-fld=due]', day); await pa.locator('.tk-sheet [data-fld=due]').dispatchEvent('change'); await wait(400);
  await pa.selectOption('.tk-sheet [data-fld=prio]', '3'); await wait(300);
  await pa.fill('.tk-sheet [data-fld=desc]', 'Milch, Brot, Käse'); await pa.locator('.tk-sheet [data-fld=desc]').dispatchEvent('change'); await wait(300);
  const benBtn = pa.locator('.tk-chip', { hasText: 'ben' }).first(); await benBtn.click(); await wait(800);
  const toasts = await pb.locator('.toast').allInnerTexts(); console.log('Ben sieht:', JSON.stringify(toasts)); ok(toasts.some(t => /hat dir die Aufgabe/.test(t)), 'Ben bekommt die Benachrichtigung bei Zuweisung');
  await pa.fill('.tk-sheet [data-cladd] input', 'Milch'); await pa.keyboard.press('Enter'); await wait(300); await pa.fill('.tk-sheet [data-cladd] input', 'Brot'); await pa.keyboard.press('Enter'); await wait(400);
  await pa.locator('.tk-sheet [data-cl]').first().check(); await wait(400); ok((await pa.locator('.tk-sheet .tk-pg + small').innerText()) === '1/2', 'Checkliste zeigt Fortschritt 1/2');
  await pa.fill('.tk-sheet [data-cmadd] input', 'Bitte bis morgen @ben'); await pa.keyboard.press('Enter'); await wait(600); ok(await pa.locator('.tk-sheet .tk-cmi').count() === 1, 'Kommentar angelegt');
  await pa.screenshot({ path: '/tmp/e2e/tk-sheet.png' });
  const tile = await pb.locator('.tk-card', { hasText: t1 }).innerText(); console.log('Karte bei Ben:', JSON.stringify(tile.replace(/\n/g, ' | '))); ok(/1\/2/.test(tile) && /\d\d\.\d\d\./.test(tile), 'Ben sieht Fälligkeit und Fortschritt auf der Karte');
  await pa.click('[data-act=closecard]'); await wait(200);
  // Ansichten
  await pb.click('[data-view=mine]'); await wait(800); ok(await pb.locator('.tk-tr.mine', { hasText: t1 }).count() === 1, '„Meine“ zeigt Bens Aufgabe'); await pb.screenshot({ path: '/tmp/e2e/tk-mine.png' });
  await pa.click('[data-view=list]'); await wait(400); ok(await pa.locator('.tk-tr[data-card]', { hasText: t1 }).count() === 1, 'Listenansicht zeigt die Karte'); await pa.click('[data-view=board]'); await wait(300);
  await pa.selectOption('[data-f=user]', 'me'); await wait(300); ok(await pa.locator('.tk-card', { hasText: t1 }).count() === 0, 'Filter „Meine“ blendet Karten ohne Zuweisung an Anna aus'); await pa.click('[data-act=clearf]'); await wait(300);
  await pa.fill('.tk-q', 'zzz-nichts'); await wait(500); ok(await pa.locator('.tk-card').count() === 0, 'Suche ohne Treffer'); await pa.fill('.tk-q', ''); await wait(500);
  await pb.click('[data-view=board]'); await wait(500);
  // Spalten und Boards
  const nc0 = await pa.locator('.tk-col:not(.tk-newcol)').count(); await pa.fill('[data-newcol] input', 'Warten ' + RUN); await pa.keyboard.press('Enter'); await wait(500); ok(await pa.locator('.tk-col:not(.tk-newcol)').count() === nc0 + 1 && await pb.locator('.tk-col:not(.tk-newcol)').count() === nc0 + 1, 'Neue Spalte bei beiden (' + (nc0 + 1) + ' Spalten)');
  await pa.click('[data-act=bmenu]'); await pa.click('[data-bm=new]'); await pa.fill('.tk-lbl-card [name=n]', 'Planung ' + RUN); await pa.selectOption('.tk-lbl-card [name=t]', 'planung'); await pa.click('.tk-lbl-card button[type=submit]'); await wait(800);
  ok(await pa.locator('.tk-col:not(.tk-newcol)').count() === 5, 'Neues Board mit Vorlage „Planung“ (5 Spalten)'); ok((await pa.locator('[data-bsel] option').count()) >= 2, 'Board-Auswahl zeigt mehrere Boards');
  // Gleichzeitiges Arbeiten: beide legen zugleich Karten an und verschieben
  await pa.selectOption('[data-bsel]', { index: 0 }); await pb.selectOption('[data-bsel]', { index: 0 }); await wait(400);
  await Promise.all([pa.evaluate(r => { for (let i = 0; i < 5; i++) emit({ type: 'top', roomId: OCTasks.state.roomId, board: OCTasks.state.boards[0].id, op: { k: 'cardAdd', col: OCTasks.state.boards[0].cols[0].id, title: 'A' + i + '-' + r } }); }, RUN), pb.evaluate(r => { for (let i = 0; i < 5; i++) emit({ type: 'top', roomId: OCTasks.state.roomId, board: OCTasks.state.boards[0].id, op: { k: 'cardAdd', col: OCTasks.state.boards[0].cols[0].id, title: 'B' + i + '-' + r } }); }, RUN)]); await wait(1500);
  const snap = p => p.evaluate(() => JSON.stringify(OCTasks.state.boards[0].cols.map(c => Object.values(OCTasks.state.boards[0].cards).filter(k => k.col === c.id).sort((x, y) => x.pos - y.pos).map(k => k.title))));
  const [sa, sb] = [await snap(pa), await snap(pb)]; ok(sa === sb, 'Beide Seiten haben nach gleichzeitigem Anlegen exakt denselben Stand'); ok((sa.match(/-\d+"/g) || []).length >= 10, 'Alle 10 gleichzeitig angelegten Karten sind vorhanden');
  // Neuladen: Stand kommt vom Server
  await pb.reload(); await wait(2500); await pb.evaluate(() => OCTasks.open()); await wait(1200); ok(await pb.locator('.tk-card', { hasText: t1 }).count() === 1, 'Nach Neuladen ist alles noch da');
  await pa.screenshot({ path: '/tmp/e2e/tk-board.png' });
  console.log('Fehler', A.errs.filter(e => !/404|409|401/.test(e)), B.errs.filter(e => !/404|409|401/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
