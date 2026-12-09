'use strict';
// Backup-Prüfung: gutes Backup besteht, abgeschnittene/beschädigte/fremde Dateien werden erkannt.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { Readable } = require('node:stream');
const backup = require('../backup');
function makeData() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bkv-'));
  fs.writeFileSync(path.join(d, 'database.json'), JSON.stringify({ users: [{ id: 'a' }, { id: 'b' }], rooms: [{ id: 'r' }], servers: [{ id: 's' }], messages: [{ id: 1 }] }));
  fs.mkdirSync(path.join(d, 'uploads')); fs.writeFileSync(path.join(d, 'uploads', 'bild.png'), Buffer.alloc(3000, 7));
  fs.mkdirSync(path.join(d, 'komuboard', 'boards'), { recursive: true }); fs.writeFileSync(path.join(d, 'komuboard', 'boards', 'x.json'), '{}');
  return d;
}
async function archive(d) { const chunks = []; for await (const c of Readable.from(backup.tarStream(d, { format: backup.FORMAT, createdAt: Date.now(), version: '7.6', users: 2 })).pipe(zlib.createGzip())) chunks.push(c); return Buffer.concat(chunks); }
const check = buf => backup.verifyStream(Readable.from([buf]));

test('gutes Backup besteht und liefert Zusammenfassung', async () => {
  const d = makeData(), r = await check(await archive(d));
  assert.equal(r.ok, true, JSON.stringify(r.problems)); assert.equal(r.db.users, 2); assert.equal(r.db.rooms, 1); assert.equal(r.version, '7.6'); assert.ok(r.counts.uploads === 1 && r.counts.komuboard === 1);
  fs.rmSync(d, { recursive: true, force: true });
});
test('abgeschnittenes Backup wird erkannt', async () => {
  const d = makeData(), buf = await archive(d), r = await check(buf.subarray(0, Math.floor(buf.length * 0.6)));
  assert.equal(r.ok, false); assert.ok(r.problems.length); fs.rmSync(d, { recursive: true, force: true });
});
test('beschädigtes Backup wird erkannt', async () => {
  const d = makeData(), buf = Buffer.from(await archive(d)); buf[Math.floor(buf.length / 2)] ^= 0xff; const r = await check(buf);
  assert.equal(r.ok, false); fs.rmSync(d, { recursive: true, force: true });
});
test('keine Backup-Datei wird erkannt', async () => {
  assert.equal((await check(Buffer.from('hallo'))).ok, false);
  assert.equal((await check(zlib.gzipSync(Buffer.from('kein tar, aber gzip')))).ok, false);
});
test('Backup ohne Datenbank fällt auf', async () => {
  const d = makeData(); fs.rmSync(path.join(d, 'database.json')); const r = await check(await archive(d));
  assert.equal(r.ok, false); assert.ok(r.problems.some(p => /Datenbank/.test(p))); fs.rmSync(d, { recursive: true, force: true });
});
