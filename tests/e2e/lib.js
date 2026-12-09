const { chromium } = require('/opt/npm-tools/node_modules/playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:3999';
async function user(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  let r = await ctx.request.post(BASE + '/api/register', { data: { username: name, displayName: name, password: 'passwort12345' } });
  if (r.status() !== 200) r = await ctx.request.post(BASE + '/api/login', { data: { username: name, password: 'passwort12345' } });
  if (r.status() !== 200) throw new Error('login ' + r.status() + await r.text());
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  return { ctx, page, errs };
}
module.exports = { chromium, BASE, user };
