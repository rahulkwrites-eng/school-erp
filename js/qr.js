/* qr.js - draws a QR code for a UPI payment link, inside the page: byte mode, medium error
   correction, versions 1 to 20. Nothing is sent anywhere. */
(function (g) {
  'use strict';
  /* for each version: error-correction bytes in a block, and the number of blocks */
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];

  /* Reed-Solomon error correction, in the field of 256 elements */
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; };
  function divisor(degree) {
    const out = new Array(degree).fill(0);
    out[degree - 1] = 1;
    for (let i = 0, root = 1; i < degree; i++, root = mul(root, 2)) {
      for (let j = 0; j < degree; j++) { out[j] = mul(out[j], root); if (j + 1 < degree) out[j] ^= out[j + 1]; }
    }
    return out;
  }
  function remainder(data, div) {
    const out = div.map(() => 0);
    for (const b of data) {
      const f = b ^ out.shift();
      out.push(0);
      div.forEach((c, i) => { out[i] ^= mul(c, f); });
    }
    return out;
  }
  /* modules left for data once the fixed patterns are drawn */
  function room(v) {
    let n = (16 * v + 128) * v + 64;
    if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
    return Math.floor(n / 8);
  }

  /* the text as bytes, padded and followed by its error correction, in the order it is drawn */
  function codewords(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1, size = 0;
    for (; v <= 20; v++) {
      size = room(v) - ECC[v - 1] * BLOCKS[v - 1];
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= size * 8) break;
    }
    if (v > 20) throw new Error('too_long');
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4);
    push(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(b => push(b, 8));
    push(0, Math.min(4, size * 8 - bits.length));
    push(0, (8 - bits.length % 8) % 8);
    for (let pad = 0xEC; bits.length < size * 8; pad ^= 0xEC ^ 0x11) push(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    const num = BLOCKS[v - 1], div = divisor(ECC[v - 1]), blocks = [];
    for (let i = 0, at = 0; i < num; i++) {
      const len = Math.floor(size / num) + (i < num - size % num ? 0 : 1);
      const d = data.slice(at, at + len);
      at += len;
      blocks.push({ d, e: remainder(d, div) });
    }
    const out = [];
    for (let i = 0; i < Math.ceil(size / num); i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ECC[v - 1]; i++) blocks.forEach(b => out.push(b.e[i]));
    return { v, out };
  }

  /* rows of true (dark) and false */
  function matrix(text) {
    const { v, out } = codewords(text);
    const size = v * 4 + 17;
    const m = Array.from({ length: size }, () => new Array(size).fill(false));
    const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { m[y][x] = dark; fixed[y][x] = true; };

    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    /* the three big squares in the corners */
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
    /* the small squares */
    const at = [];
    if (v > 1) {
      const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
      for (let p = size - 7; at.length < n - 1; p -= step) at.unshift(p);
      at.unshift(6);
    }
    at.forEach((cy, i) => at.forEach((cx, j) => {
      const last = at.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    /* which mask was used (level M is written as 00) */
    const format = mask => {
      let r = mask;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const f = ((mask << 10) | r) ^ 0x5412, bit = i => ((f >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, true);
    };
    format(0);
    if (v >= 7) {
      let r = v;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const f = (v << 12) | r;
      for (let i = 0; i < 18; i++) {
        const dark = ((f >>> i) & 1) === 1, a = size - 11 + i % 3, b = Math.floor(i / 3);
        set(a, b, dark); set(b, a, dark);
      }
    }
    /* the data winds up and down in pairs of columns, from the bottom right */
    for (let right = size - 1, k = 0; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (!fixed[y][x] && k < out.length * 8) { m[y][x] = ((out[k >>> 3] >>> (7 - (k & 7))) & 1) === 1; k++; }
      }
    }
    /* of the eight masks, the one that leaves the fewest confusing shapes */
    const flip = mask => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      const line = cells => {
        for (let i = 1, run = 1; i <= size; i++) {
          if (i < size && cells[i] === cells[i - 1]) run++;
          else { if (run >= 5) p += run - 2; run = 1; }
        }
        p += 40 * (cells.map(c => (c ? '1' : '0')).join('').match(/(?=10111010000|00001011101)/g) || []).length;
      };
      for (let i = 0; i < size; i++) { line(m[i]); line(m.map(r => r[i])); }
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
      m.forEach(r => r.forEach(c => { if (c) dark++; }));
      return p + 10 * Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
    };
    let best = 0, low = Infinity;
    for (let i = 0; i < 8; i++) {
      flip(i); format(i);
      const p = penalty();
      if (p < low) { low = p; best = i; }
      flip(i);
    }
    flip(best); format(best);
    return m;
  }

  /* a picture that stays sharp at any size, with the white border scanners need */
  function src(text) {
    const m = matrix(text), n = m.length + 8;
    let d = '';
    m.forEach((r, y) => r.forEach((c, x) => { if (c) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }));
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + n * 6 + '" height="' + n * 6 + '" viewBox="0 0 ' + n + ' ' + n +
      '" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>');
  }

  g.QR = { matrix, src };
})(typeof window === 'undefined' ? globalThis : window);
