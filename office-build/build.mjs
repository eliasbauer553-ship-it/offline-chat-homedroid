// Bündelt die Office-Oberfläche nach <Projekt>/public/office/ (Code-Splitting, vorab komprimierte .gz-Dateien).
// Aufruf:  npm install && npm run build [Pfad-zu-offline-chat]   (Standard: ../public/office)
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { gzipSync, constants } from 'node:zlib';
import path from 'node:path';
const base = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve('..');
const target = path.join(base, 'public', 'office');
rmSync(target, { recursive: true, force: true }); mkdirSync(target, { recursive: true });
await build({
  entryPoints: { editor: 'src/editor.js', sheet: 'src/sheet.js', doc: 'src/doc.js', slides: 'src/slides.js', convert: 'src/convert.js' },
  outdir: target, bundle: true, minify: true, splitting: true, format: 'esm', target: ['es2020', 'safari15'],
  chunkNames: 'chunks/[name]-[hash]', entryNames: '[name]', legalComments: 'none',
  loader: { '.css': 'css', '.ttf': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'info',
});
for (const f of ['editor.html', 'editor.css']) cpSync(path.join('src', f), path.join(target, f));
const lic = path.resolve('node_modules/@univerjs/core/LICENSE'); if (existsSync(lic)) copyFileSync(lic, path.join(target, 'LICENSE-univer.txt'));
writeFileSync(path.join(target, 'THIRD-PARTY.txt'), 'Univer (Apache-2.0), ExcelJS (MIT), docx (MIT), mammoth (BSD-2-Clause), PptxGenJS (MIT), Chart.js (MIT).\nLizenztexte: siehe jeweilige Pakete auf npm.\n');
let total = 0, gz = 0;
(function walk(d) { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|css|html)$/.test(n)) { const b = readFileSync(p); const z = gzipSync(b, { level: constants.Z_BEST_COMPRESSION }); writeFileSync(p + '.gz', z); total += b.length; gz += z.length; } } })(target);
console.log(`Fertig -> ${target}\n  Gesamt ${(total / 1048576).toFixed(1)} MB, komprimiert ${(gz / 1048576).toFixed(1)} MB`);
