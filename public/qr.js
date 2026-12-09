/* Kleiner QR-Code-Generator ohne Abhängigkeiten (Byte-Modus, Fehlerkorrektur M, Version 1–10 = bis ca. 213 Zeichen). */
(function (g) {
  'use strict';
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36 } return r };
  const dataCw = v => Math.floor(raw(v) / 8) - ECC[v - 1] * BLK[v - 1];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x } return z };
  function gen(deg) { const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1] } root = mul(root, 2) } return r }
  function rem(data, gp) { const r = gp.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); gp.forEach((c, i) => r[i] ^= mul(c, f)) } return r }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1;
    for (; v <= 10; v++) { const cc = v < 10 ? 8 : 16; if (4 + cc + 8 * bytes.length <= dataCw(v) * 8) break }
    if (v > 10) throw new Error('Text zu lang für QR-Code');
    const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1) };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const cap = dataCw(v) * 8; put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // Blöcke + Fehlerkorrektur
    const nb = BLK[v - 1], el = ECC[v - 1], rc = Math.floor(raw(v) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), gp = gen(el), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + sl - el + (i < ns ? 0 : 1)); k += d.length; const e = rem(d, gp); if (i < ns) d.push(0); blocks.push(d.concat(e)) }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== sl - el || j >= ns) out.push(b[i]) });
    return { v, out };
  }

  function make(text) {
    const { v, out } = encode(text), size = v * 4 + 17;
    const M = Array.from({ length: size }, () => new Array(size).fill(false)), F = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = (x, y, d) => { M[y][x] = d; F[y][x] = true };
    for (let i = 0; i < size; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0) }
    const finder = (x, y) => { for (let dy = -4; dy <= 4; dy++)for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < size && yy >= 0 && yy < size) fn(xx, yy, d !== 2 && d !== 4) } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    if (v > 1) {
      const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, pos = [6];
      for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
      pos.forEach((a, i) => pos.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++)for (let dx = -2; dx <= 2; dx++)fn(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1) }));
    }
    const fmt = mask => {
      const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) fn(8, i, bit(i)); fn(8, 7, bit(6)); fn(8, 8, bit(7)); fn(7, 8, bit(8));
      for (let i = 9; i < 15; i++) fn(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) fn(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) fn(8, size - 15 + i, bit(i));
      fn(8, size - 8, true);
    };
    fmt(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const bt = ((b >>> i) & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); fn(a, c, bt); fn(c, a, bt) } }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++)for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!F[y][x] && i < out.length * 8) { M[y][x] = ((out[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++ }
      }
    }
    const cond = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const applyMask = m => { for (let y = 0; y < size; y++)for (let x = 0; x < size; x++)if (!F[y][x] && cond[m](x, y)) M[y][x] = !M[y][x] };
    const penalty = () => {
      let p = 0;
      const line = a => { let run = 1; for (let k = 1; k < a.length; k++) { if (a[k] === a[k - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else run = 1 } const s = a.map(x => x ? 1 : 0).join(''); if (/10111010000|00001011101/.test(s)) p += 40 * (s.match(/10111010000|00001011101/g) || []).length };
      for (let y = 0; y < size; y++) line(M[y]);
      for (let x = 0; x < size; x++) line(M.map(r => r[x]));
      for (let y = 0; y < size - 1; y++)for (let x = 0; x < size - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3 }
      let dark = 0; M.forEach(r => r.forEach(c => { if (c) dark++ })); p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
      return p;
    };
    let best = 0, bp = Infinity;
    for (let m = 0; m < 8; m++) { applyMask(m); fmt(m); const p = penalty(); if (p < bp) { bp = p; best = m } applyMask(m) }
    applyMask(best); fmt(best);
    return M;
  }

  function svg(text, px) {
    const M = make(text), n = M.length, q = 4, t = n + q * 2;
    let d = ''; M.forEach((r, y) => { let x = 0; while (x < n) { if (r[x]) { let e = x; while (e < n && r[e]) e++; d += `M${x + q} ${y + q}h${e - x}v1h-${e - x}z`; x = e } else x++ } });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" width="${px || 240}" height="${px || 240}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  g.QR = { make, svg };
  if (typeof module !== 'undefined') module.exports = g.QR;
})(typeof window !== 'undefined' ? window : globalThis);
