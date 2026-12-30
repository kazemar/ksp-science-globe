// Encode une grille SCANsat comme le fait le mod, pour l'exemple et les tests.
export function encodeCoverage(cells, step = 2) {
  const length = cells.length * step;
  const raw = Buffer.alloc(28 + length);
  Buffer.from('0001000000ffffffff01000000000000000f', 'hex').copy(raw);
  raw.writeInt32LE(1, 18);
  raw.writeInt32LE(length, 22);
  raw[26] = 2;
  cells.forEach((c, i) => raw.writeUInt16LE(c, 27 + i * step));
  raw[27 + length] = 11;
  const out = [];
  const seen = new Map();
  let literals = [];
  const flush = () => { if (literals.length) out.push(literals.length - 1, ...literals); literals = []; };
  for (let i = 0; i < raw.length;) {
    const key = i + 2 < raw.length ? raw.readUIntBE(i, 3) : -1;
    const from = seen.get(key);
    seen.set(key, i);
    if (key >= 0 && from !== undefined && i - from <= 8192) {
      let n = 3;
      while (n < 264 && i + n < raw.length && raw[from + n] === raw[i + n]) n++;
      flush();
      const offset = i - from - 1, l = n - 2;
      out.push((Math.min(l, 7) << 5) | (offset >> 8), ...(l >= 7 ? [l - 7] : []), offset & 255);
      i += n;
    } else {
      literals.push(raw[i++]);
      if (literals.length === 32) flush();
    }
  }
  flush();
  return Buffer.from(out).toString('base64').replaceAll('/', '-').replaceAll('=', '_');
}
