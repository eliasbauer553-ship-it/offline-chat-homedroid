const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const pub = path.join(__dirname, '..', 'public');
const dir = path.join(pub, 'emoji', 'v1');

test('Emoji-Karte ist konsistent', () => {
  const map = JSON.parse(fs.readFileSync(path.join(dir, 'map.json'), 'utf8'));
  const seen = new Set();
  let n = 0;
  for (const g of map.g) for (const [glyph, key] of g.e) {
    assert.ok(!seen.has(key), 'doppelt: ' + key); seen.add(key); n++;
    assert.ok(glyph.length <= 16, 'Glyphe zu lang: ' + key);
    const f = path.join(dir, key + '.webp');
    assert.ok(fs.existsSync(f), 'Datei fehlt: ' + key);
    const head = fs.readFileSync(f).subarray(0, 12);
    assert.strictEqual(head.toString('latin1', 0, 4) + head.toString('latin1', 8, 12), 'RIFFWEBP', 'kein WebP: ' + key);
  }
  assert.ok(n >= 500, 'zu wenige Emojis: ' + n);
});

test('Skripte sind eingebunden und gecacht', () => {
  const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  assert.ok(html.includes('/animoji.js') && html.includes('/animoji.css'));
  assert.ok(fs.readFileSync(path.join(pub, 'app.js'), 'utf8').includes('Animoji.picker'));
  const sw = fs.readFileSync(path.join(pub, 'sw.js'), 'utf8');
  assert.ok(sw.includes('/compose-assist.js') && html.includes('/compose-assist.js'));
  assert.ok(sw.includes('/animoji.js') && sw.includes('/emoji/v1/map.json'));
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.ok(srv.includes("'.webp':'image/webp'"));
});
