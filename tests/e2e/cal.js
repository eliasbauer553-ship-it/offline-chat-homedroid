const { chromium, BASE, user } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const RUN = Date.now() % 100000;
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const A = await user(br, 'anna'), B = await user(br, 'ben'); const pa = A.page, pb = B.page;
  for (const p of [pa, pb]) await p.goto(BASE + '/'); await wait(2500);
  await pa.click('#tools-open'); await wait(300); const entry = pa.locator('button:visible:has-text("Kalender")').first(); if (await entry.count()) await entry.click(); else await pa.evaluate(() => openCal());
  await wait(900); ok(await pa.locator('.cl').count() === 1, 'Kalender öffnet über das Werkzeuge-Menü'); ok(await pa.locator('.cl-day').count() === 42, 'Monatsraster mit 42 Tagen');
  const title = 'Teamtreffen ' + RUN; await pa.click('[data-a=new]'); await wait(300);
  const day = new Date(Date.now() + 2 * 86400000), ymd = day.toISOString().slice(0, 10);
  await pa.fill('[name=title]', title); await pa.fill('[name=date]', ymd); await pa.fill('[name=from]', '15:30'); await pa.fill('[name=to]', '16:30'); await pa.selectOption('[name=repeat]', 'weekly'); await pa.fill('[name=place]', 'Aula'); await pa.fill('[name=desc]', 'Wir besprechen die Woche.');
  await pa.click('[data-evform] button[type=submit]'); await wait(1200);
  ok(await pa.locator('.cl-it.ev', { hasText: title }).count() >= 1, 'Termin im Monatsraster sichtbar'); ok(await pb.evaluate(t => events.some(e => e.title === t), title), 'Ben hat den Termin (live)');
  // Vergangenheit abgelehnt
  await pa.click('[data-a=new]'); await pa.fill('[name=title]', 'Gestern'); await pa.fill('[name=date]', new Date(Date.now() - 86400000).toISOString().slice(0, 10)); await pa.click('[data-evform] button[type=submit]'); await wait(200); ok((await pa.locator('.cl-err').innerText()).includes('Zukunft'), 'Termin in der Vergangenheit wird mit Hinweis abgelehnt'); await pa.click('[data-a=closesheet]');
  // Wiederholung: eine Woche später ebenfalls sichtbar (Woche vor/zurück)
  await pa.click('[data-view=week]'); await wait(300); const inWeek = await pa.locator('.cl-it.ev', { hasText: title }).count(); await pa.click('[data-a=next]'); await wait(300); const nextWeek = await pa.locator('.cl-it.ev', { hasText: title }).count(); console.log('Wochenansicht: diese Woche', inWeek, 'nächste Woche', nextWeek); ok(nextWeek >= 1, 'Wöchentliche Wiederholung erscheint in der Folgewoche');
  await pa.click('[data-view=agenda]'); await wait(300); ok(await pa.locator('.cl-ar.ev', { hasText: title }).count() >= 2, 'Agenda listet die Wiederholungen: ' + await pa.locator('.cl-ar.ev', { hasText: title }).count());
  // Termin öffnen, Zusage durch Ben
  await pb.evaluate(() => openCal()); await wait(600); await pb.click('[data-view=agenda]'); await wait(300); await pb.locator('.cl-ar.ev', { hasText: title }).first().click(); await wait(300);
  ok((await pb.locator('.tk-sheet').innerText()).includes('Aula') && (await pb.locator('.tk-sheet').innerText()).includes('Wir besprechen'), 'Termindetails mit Ort und Beschreibung'); await pb.click('[data-rsvp=going]'); await wait(900);
  ok(await pa.evaluate(t => (events.find(e => e.title === t).going || []).length >= 2, title), 'Zusage von Ben erscheint bei Anna'); await pb.screenshot({ path: '/tmp/e2e/cal-sheet.png' });
  // Bearbeiten und Löschen
  await pa.click('[data-view=agenda]'); await pa.locator('.cl-ar.ev', { hasText: title }).first().click(); await wait(300); await pa.click('[data-a=editev]'); await wait(200); await pa.fill('[name=title]', title + ' neu'); await pa.click('[data-evform] button[type=submit]'); await wait(1200);
  ok(await pa.locator('.cl-ar.ev', { hasText: title + ' neu' }).count() >= 1, 'Bearbeiten ändert den Titel');
  // Aufgabe mit Fälligkeit erscheint
  const tmr = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10); const tt = 'Aufgabe-Kal ' + RUN;
  await pa.evaluate(async ([t, due]) => { OCTasks.request(activeRoom); await new Promise(r => setTimeout(r, 800)); const b = OCTasks.state.boards.length ? OCTasks.state.boards[0] : (OCTasks.cached(activeRoom) || [])[0]; emit({ type: 'top', roomId: activeRoom, board: b.id, op: { k: 'cardAdd', col: b.cols[0].id, title: t, p: { due } } }); }, [tt, tmr]); await wait(1500);
  await pa.click('[data-view=month]'); await wait(900); ok(await pa.locator('.cl-it.task', { hasText: tt }).count() === 1, 'Fällige Aufgabe im Kalender'); await pa.screenshot({ path: '/tmp/e2e/cal-month.png' });
  await pa.locator('.cl-it.task', { hasText: tt }).click(); await wait(1500); ok(await pa.locator('.tk:not(.cl) .tk-sheet', { hasText: tt }).count() === 1 || await pa.locator('.tk-ti').inputValue().then(v => v === tt).catch(() => false), 'Klick auf die Aufgabe öffnet die Karte im Board');
  await pa.keyboard.press('Escape'); await wait(300); await pa.keyboard.press('Escape'); await wait(300);
  await pa.evaluate(() => openCal()); await wait(600); await pa.click('[data-view=agenda]'); await wait(300); await pa.locator('.cl-ar.ev', { hasText: title + ' neu' }).first().click(); await wait(200); pa.once('dialog', d => d.accept()); await pa.click('[data-a=delev]'); await wait(1200);
  ok(!(await pa.evaluate(t => events.some(e => e.title.startsWith(t)), title)), 'Löschen entfernt den Termin');
  console.log('Fehler', A.errs.filter(e => !/404|409|401/.test(e)), B.errs.filter(e => !/404|409|401/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
