// Écriture d'un PDF dont chaque page est une image : le texte y est dessiné par le navigateur, donc dans toutes les écritures. Aucune dépendance au DOM.

/** pages : [{ width, height, rgb }], pixels RVB compressés par zlib ; `size` : page en points (A4 paysage par défaut). */
export function makePdf(pages, title = '', size = [841.89, 595.28]) {
  const encoder = new TextEncoder(), parts = [], offsets = [];
  let length = 0;
  const write = (x) => { const bytes = typeof x === 'string' ? encoder.encode(x) : x; parts.push(bytes); length += bytes.length; };
  const object = (dict, stream) => {
    offsets.push(length);
    write(`${offsets.length} 0 obj\n`);
    if (stream) { write(`<< ${dict} /Length ${stream.length} >>\nstream\n`); write(stream); write('\nendstream'); } else write(`<< ${dict} >>`);
    write('\nendobj\n');
  };
  const hex = [...title].flatMap((c) => c.split('')).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  write('%PDF-1.4\n');
  write(Uint8Array.of(37, 200, 201, 202, 203, 10)); // signale un fichier binaire
  object('/Type /Catalog /Pages 2 0 R');
  object(`/Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]`);
  object(`/Title <FEFF${hex}>`);
  pages.forEach((p, i) => {
    const n = 4 + i * 3;
    object(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.join(' ')}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R`);
    object('', encoder.encode(`q ${size[0]} 0 0 ${size[1]} 0 0 cm /I Do Q`));
    object(`/Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`, p.rgb);
  });
  const start = length;
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
