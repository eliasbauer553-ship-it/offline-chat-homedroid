const { chromium } = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
  for (const trust of [false, true]) {
    const ctx = await br.newContext({ ignoreHTTPSErrors: trust, viewport: { width: 820, height: 1000 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://127.0.0.1:3999/zertifikat'); await wait(2500);
    console.log(trust ? 'vertraut ->' : 'nicht vertraut ->', await p.locator('#chk-t').innerText(), '| QR:', await p.locator('#qr svg').count(), '| Fehler:', errs);
    if (trust) await p.screenshot({ path: '/tmp/e2e/cert.png' });
  }
  await br.close();
})();
