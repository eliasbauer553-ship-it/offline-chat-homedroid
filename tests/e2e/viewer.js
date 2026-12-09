const { chromium } = require('./lib');
const zlib = require('zlib'), fs = require('fs');
const BASE = 'http://127.0.0.1:3999', wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
function png(w, h, rgb) { const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; } const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); }; const rows = []; for (let y = 0; y < h; y++) { const r = Buffer.alloc(1 + w * 4); for (let x = 0; x < w; x++) { r[1 + x * 4] = rgb[0] * (x / w) | 0; r[2 + x * 4] = rgb[1] * (y / h) | 0; r[3 + x * 4] = rgb[2]; r[4 + x * 4] = 255; } rows.push(r); } const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(Buffer.concat(rows))), ch('IEND', Buffer.alloc(0))]); }
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  // PDF mit Gliederung per Chromium erzeugen
  const gp = await (await br.newContext()).newPage();
  await gp.setContent('<h1>Kapitel Eins</h1><p>Das ist der erste Absatz mit dem Suchwort Zebrastreifen.</p><div style="page-break-before:always"></div><h1>Kapitel Zwei</h1><p>Zweite Seite, Text über Katzen.</p><div style="page-break-before:always"></div><h2>Kapitel Drei</h2><p>Dritte Seite. Noch ein Zebrastreifen.</p><div style="page-break-before:always"></div><h1>Kapitel Vier</h1><p>Ende.</p>');
  const pdfBuf = await gp.pdf({ format: 'A4', outline: true, tagged: true }); fs.writeFileSync('/tmp/e2e/test.pdf', pdfBuf);
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } });
  let r = await ctx.request.post(BASE + '/api/login', { data: { username: 'anna', password: 'passwort12345' } }); ok(r.status() === 200, 'login');
  const me = await (await ctx.request.get(BASE + '/api/me')).json(); const room = (me.rooms || []).find(x => !x.dm) || me.rooms[0]; const rid = room.id;
  const up = async (name, buf) => { const x = await ctx.request.post(`${BASE}/api/upload?room=${encodeURIComponent(rid)}&name=${encodeURIComponent(name)}`, { data: buf, headers: { 'Content-Type': 'application/octet-stream' } }); if (x.status() !== 200) throw new Error('upload ' + x.status() + await x.text()); return (await x.json()).file; };
  const f1 = await up('rot.png', png(800, 500, [255, 80, 80])), f2 = await up('gruen.png', png(500, 800, [60, 200, 90])), f3 = await up('blau.png', png(1200, 300, [70, 90, 255])), fp = await up('Testdokument.pdf', pdfBuf);
  const gn = await up('Notizen.goodnotes', Buffer.from('FAKEGOODNOTES'));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(BASE + '/'); await wait(2000);
  await p.evaluate(rid => { const e = [...document.querySelectorAll('[data-room],[data-id]')].find(x => (x.dataset.room || x.dataset.id) === rid); e && e.click(); }, rid); await wait(1000);
  // ---- Foto ----
  const imgSel = '.attach-img'; ok(await p.locator(imgSel).count() >= 3, 'Bilder im Kanal: ' + await p.locator(imgSel).count());
  await p.locator(imgSel).first().click(); await wait(600); ok(await p.locator('.vw-img').count() === 1, 'Foto-Betrachter öffnet');
  const title = await p.locator('.vw-title b').innerText(); console.log('Titel:', title, '|', await p.locator('.vw-title small').innerText());
  const pct0 = await p.locator('.vw-pct').innerText(); const st = await p.locator('.vw-stage').boundingBox();
  await p.mouse.move(st.x + st.width / 2, st.y + st.height / 2); await p.mouse.wheel(0, -400); await wait(200); const pct1 = await p.locator('.vw-pct').innerText(); ok(parseInt(pct1) > parseInt(pct0), 'Mausrad zoomt: ' + pct0 + ' → ' + pct1);
  await p.mouse.dblclick(st.x + 300, st.y + 200); await wait(200); ok((await p.locator('.vw-pct').innerText()) === '100 %', 'Doppelklick setzt zurück');
  await p.mouse.dblclick(st.x + 300, st.y + 200); await wait(200); ok(parseInt(await p.locator('.vw-pct').innerText()) > 200, 'Doppelklick zoomt hinein: ' + await p.locator('.vw-pct').innerText());
  await p.keyboard.press('0'); await p.keyboard.press('ArrowRight'); await wait(300); const t2 = await p.locator('.vw-title b').innerText(); ok(t2 !== title, 'Pfeiltaste blättert: ' + title + ' → ' + t2);
  await p.locator('.vw-thumbs button').nth(2).click(); await wait(300); console.log('Miniatur →', await p.locator('.vw-title b').innerText());
  await p.keyboard.press('r'); await wait(200); ok((await p.locator('.vw-img').getAttribute('style')).includes('rotate(90deg)'), 'Drehen');
  await p.screenshot({ path: '/tmp/e2e/vimg.png' }); await p.keyboard.press('Escape'); await wait(200); ok(await p.locator('.vw').count() === 0, 'Esc schließt');
  // ---- PDF ----
  await p.locator('[data-prev="' + fp.id + '"]').first().click(); await wait(3500);
  const nPages = await p.locator('.vw-pgbox').count(); ok(nPages === 4, 'PDF-Seiten: ' + nPages);
  ok(await p.locator('.vw-pgbox canvas').first().evaluate(c => c.width > 100), 'Seite 1 ist gerendert'); ok((await p.locator('.vw-pgbox .textLayer').first().innerText()).includes('Kapitel Eins'), 'Textebene vorhanden (markierbar)');
  { const tops = await p.locator('.vw-pgbox').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top + document.querySelector('.vw-scroll').scrollTop))); ok(tops.every((t, i) => i === 0 || t > tops[i - 1] + 100), 'Seiten liegen untereinander: ' + tops.join(', ')); const t1 = await p.locator('.vw-pgbox').nth(1).locator('.textLayer').innerText(); ok(/Kapitel Zwei/.test(t1), 'Seite 2 zeigt ihren eigenen Text'); }
  await p.screenshot({ path: '/tmp/e2e/vpdf.png' });
  const z0 = await p.locator('.vw-pct').innerText(); await p.click('[data-a=in]'); await wait(800); const z1 = await p.locator('.vw-pct').innerText(); ok(parseInt(z1) > parseInt(z0), 'PDF-Zoom: ' + z0 + ' → ' + z1);
  await p.click('[data-a=fitp]'); await wait(800);
  await p.fill('.vw-pg', '3'); await p.keyboard.press('Enter'); await p.locator('.vw-pg').dispatchEvent('change'); await wait(1200); ok((await p.locator('.vw-pgs').innerText()).startsWith('3 '), 'Sprung zu Seite 3: ' + await p.locator('.vw-pgs').innerText());
  await p.click('[data-a=search]'); await p.fill('.vw-searchbar input', 'zebrastreifen'); await wait(1800); const sr = await p.locator('.vw-sres').innerText(); ok(/1 \/ 2/.test(sr), 'Suche findet 2 Treffer: ' + sr);
  await p.click('[data-a=snext]'); await wait(1200); ok(await p.locator('.textLayer .hit').count() >= 1, 'Treffer hervorgehoben');
  if (!(await p.locator('.vw-side').isVisible())) { await p.click('[data-a=side]'); } await wait(1200); ok(await p.locator('.vw-th').count() === 4, 'Seitenübersicht mit Miniaturen');
  await p.click('.vw-tabs [data-t=outline]'); await wait(800); const ol = await p.locator('.vw-ol').allInnerTexts(); console.log('Gliederung:', ol); ok(ol.length >= 3, 'Gliederung zeigt Kapitel');
  if (ol.length) { await p.locator('.vw-ol').nth(1).click(); await wait(1200); console.log('nach Klick auf Gliederung:', await p.locator('.vw-pgs').innerText()); }
  await p.screenshot({ path: '/tmp/e2e/vpdf2.png' }); await p.keyboard.press('Escape'); await wait(300);
  // ---- GoodNotes-Karte ----
  const card = await p.evaluate(() => document.body.innerText.includes('GoodNotes-Notizbuch')); ok(card, 'GoodNotes-Datei als Notizbuch erkannt');
  console.log('Fehler:', errs.filter(e => !/404/.test(e))); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
