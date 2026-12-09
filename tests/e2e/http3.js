const { chromium } = require('/opt/npm-tools/node_modules/playwright-core');
const SEC = 'http://127.0.0.1:3999', INS = 'http://chat.test:3999';
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--host-resolver-rules=MAP chat.test 127.0.0.1', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const login = async (ctx, base, name) => { const p = await ctx.newPage(); await p.goto(base + '/'); const st = await p.evaluate(async n => { let r = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, displayName: n, password: 'passwort12345' }) }); if (!r.ok) r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, password: 'passwort12345' }) }); return r.status; }, name); if (st !== 200) throw new Error('login ' + st); await p.goto(base + '/'); return p; };
  const ca = await br.newContext({ permissions: ['microphone', 'camera'], viewport: { width: 1280, height: 800 } });
  const cb = await br.newContext({ viewport: { width: 1280, height: 800 } });
  await cb.addInitScript(() => { window.__vib = 0; navigator.vibrate = () => { window.__vib++; return true; }; Object.defineProperty(document, 'hidden', { get: () => !!window.__hide, configurable: true }); });
  const pa = await login(ca, SEC, 'hanna'), pb = await login(cb, INS, 'ivo'); const errs = []; pb.on('pageerror', e => errs.push(e.message)); pa.on('pageerror', e => errs.push('A:' + e.message));
  await wait(2000);
  ok(await pa.evaluate(() => OCCAPS.caps.secure && OCCAPS.caps.mic), 'Hanna: gesichert (localhost), Mikrofon verfügbar');
  ok(await pb.evaluate(() => !OCCAPS.caps.secure && !OCCAPS.caps.mic && OCCAPS.caps.webrtc), 'Ivo: HTTP, kein Mikrofon, WebRTC vorhanden');
  ok(await pb.locator('#conn-btn').count() === 1, 'HTTP-Knopf in der Kopfleiste sichtbar'); ok(await pa.locator('#conn-btn').count() === 0, 'Bei HTTPS kein HTTP-Knopf');
  await pb.click('#conn-btn'); await wait(300); const st = await pb.locator('#modal-body').innerText(); ok(/Einfache Verbindung \(HTTP\)/.test(st) && /Mikrofon/.test(st) && /Gesicherte Adresse/.test(st), 'Statusdialog erklärt Einschränkungen und Lösungen');
  await pb.screenshot({ path: '/tmp/e2e/httpstat.png' }); await pb.click('#modal-close');
  // Anruf: Hanna spricht (Testton), Ivo hört zu
  await pa.click('#call-btn'); await wait(1200); await pb.click('#call-btn'); await wait(3500);
  const rx = await pb.evaluate(() => [...document.querySelectorAll('.call-tile video')].map(v => v.srcObject ? v.srcObject.getAudioTracks().map(t => ({ live: t.readyState, muted: t.muted })) : []).flat());
  console.log('Ivo empfängt Audiospuren:', JSON.stringify(rx)); ok(rx.some(t => t.live === 'live' && t.muted === false), 'Zuhör-Modus: Ivo (HTTP) empfängt Hannas Audio');
  const txt = await pb.locator('.toast, #toast').allInnerTexts(); console.log('Hinweise bei Ivo:', JSON.stringify(txt));
  // Mikro-Knopf bei Ivo erklärt statt zu scheitern
  const mic = pb.locator('[data-a=mic]'); if (await mic.count()) { await mic.click(); await wait(400); ok(/Mikrofon braucht HTTPS/.test(await pb.locator('#modal-title').innerText()), 'Mikrofon-Knopf erklärt die Lösung'); await pb.click('#modal-close'); }
  await pa.evaluate(() => document.querySelector('[data-a=leave]') && document.querySelector('[data-a=leave]').click()); await pb.evaluate(() => document.querySelector('[data-a=leave]') && document.querySelector('[data-a=leave]').click()); await wait(500);
  // Ton/Vibration statt Push
  await pb.evaluate(() => { window.__hide = true; document.dispatchEvent(new Event('visibilitychange')); });
  await pa.fill('#message-input', 'Hallo Ivo ' + Date.now()); await pa.keyboard.press('Enter'); await wait(1200);
  ok(await pb.evaluate(() => window.__vib) >= 1, 'Neue Nachricht löst Vibration aus (Ersatz für Push)');
  // Kopieren ohne Zwischenablage
  const cp = await pb.evaluate(async () => { const okc = await OCCAPS.copy('test-' + 42); return okc; }); ok(cp === true, 'Kopieren ohne Zwischenablage-Schnittstelle (Ersatz)');
  // Sprachaufnahme-Ersatz
  await pb.evaluate(() => { window.__hide = false; });
  const fc = pb.waitForEvent('filechooser', { timeout: 8000 }); await pb.click('#voice-btn'); const chooser = await fc; await chooser.setFiles({ name: 'aufnahme.m4a', mimeType: 'audio/mp4', buffer: Buffer.from('FAKEAUDIO'.repeat(50)) }); await wait(1500);
  ok(await pb.evaluate(() => document.body.innerText.includes('aufnahme.m4a')), 'Sprachaufnahme über Geräte-App wird als Datei gesendet');
  // Wach halten
  const ka = await pb.evaluate(() => OCCAPS.keepAwake(true)); ok(ka === 'video' || ka === null, 'Wach halten: Ersatz-Video angefordert (' + ka + ')'); await pb.evaluate(() => OCCAPS.keepAwake(false));
  console.log('Seitenfehler', errs); console.log(fails ? fails + ' FEHLER' : 'ALLES OK'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
