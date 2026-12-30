// Écriture de fichiers .xlsx (zip de XML), sans dépendance ni DOM.
// Feuille : { name, cols: [largeurs], rows: [[cellule]], heights: { ligne: hauteur }, merges: ['A1:C1'] }.
// Cellule : { v: texte ou nombre, f: formule, s: style } ; style : { bold, size, color, fill, border, align, wrap, format }.

const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 0 donne A, 26 donne AA. */
export const column = (i) => (i >= 26 ? column(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
export const ref = (col, row) => `${column(col)}${row + 1}`;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export const crc32 = (bytes) => { let c = -1; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
/** `format` : 'deflate' (zlib, pour PDF) ou 'deflate-raw' (pour zip). */
export async function deflate(bytes, format) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream(format))).arrayBuffer());
}

async function zip(files) {
  const parts = [], directory = [], encoder = new TextEncoder();
  let offset = 0;
  for (const [path, text] of files) {
    const name = encoder.encode(path), raw = encoder.encode(text), data = await deflate(raw, 'deflate-raw');
    // Champs communs aux deux en-têtes : version, options (UTF-8), méthode, heure, date (1er janvier 1980), CRC, tailles, nom, extra.
    const common = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x800], [4, 8], [8, 33], [22, name.length]].forEach(([at, v]) => common.setUint16(at, v, true));
    [[10, crc32(raw)], [14, data.length], [18, raw.length]].forEach(([at, v]) => common.setUint32(at, v, true));
    const fields = new Uint8Array(common.buffer), tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    parts.push(Uint8Array.of(80, 75, 3, 4), fields, name, data);
    directory.push(Uint8Array.of(80, 75, 1, 2, 20, 0), fields, new Uint8Array(tail.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Styles distincts vers styles.xml. `id(style)` donne le numéro à mettre sur la cellule. */
function styleBook() {
  const lists = { fonts: [], fills: ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders: [], formats: [], xfs: [] };
  const add = (list, x) => { const i = list.indexOf(x); return i < 0 ? list.push(x) - 1 : i; };
  const id = ({ bold, size = 11, color = '17292F', fill, border, align, wrap, format } = {}) => {
    const side = (n) => `<${n} style="thin"><color rgb="FF9AA8A8"/></${n}>`;
    const font = add(lists.fonts, `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/><family val="2"/></font>`);
    const paint = fill ? add(lists.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const edge = add(lists.borders, `<border>${border ? ['left', 'right', 'top', 'bottom'].map(side).join('') : '<left/><right/><top/><bottom/>'}<diagonal/></border>`);
    const number = format ? 164 + add(lists.formats, format) : 0;
    return add(lists.xfs, `<xf numFmtId="${number}" fontId="${font}" fillId="${paint}" borderId="${edge}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${align ? ` horizontal="${align}"` : ''}${wrap ? ' wrapText="1"' : ''}/></xf>`);
  };
  id(); // style 0 : par défaut
  const block = (tag, list) => `<${tag} count="${list.length}">${list.join('')}</${tag}>`;
  const text = () => `<styleSheet xmlns="${MAIN}">${lists.formats.length ? block('numFmts', lists.formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`)) : ''}${block('fonts', lists.fonts)}${block('fills', lists.fills)}${block('borders', lists.borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${block('cellXfs', lists.xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return { id, text };
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function sheetXml({ cols, rows, heights = {}, merges = [] }, styles) {
  const cell = (c, x, y) => {
    if (!c) return '';
    const at = `<c r="${ref(x, y)}" s="${styles.id(c.s)}"`, f = c.f ? `<f>${xml(c.f)}</f>` : '';
    if (typeof c.v === 'number') return `${at}>${f}<v>${c.v}</v></c>`;
    return c.v ? `${at} t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>` : `${at}/>`;
  };
  return `<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
    + '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" topLeftCell="B1" activePane="topRight" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${rows.map((r, y) => `<row r="${y + 1}"${heights[y] ? ` ht="${heights[y]}" customHeight="1"` : ''}>${Array.from(r, (c, x) => cell(c, x, y)).join('')}</row>`).join('')}</sheetData>`
    + (merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
    + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
}

export function makeXlsx(sheets) {
  const styles = styleBook();
  const pages = sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, HEAD + sheetXml(s, styles)]);
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${DOC}"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${RELS}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${DOC}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${DOC}/styles" Target="styles.xml"/></Relationships>`],
    ...pages,
    ['xl/styles.xml', HEAD + styles.text()],
  ]);
}
