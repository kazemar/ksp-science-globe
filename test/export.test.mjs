import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { bodySheet } from '../src/checklist.js';
import { buildState, gathered } from '../src/model.js';
import { makePdf } from '../src/pdf.js';
import { PROJECTIONS, gridLines, polarNorths, scaleBar } from '../src/projections.js';
import { parseSave } from '../src/sfs.js';
import { column, crc32, makeXlsx, ref } from '../src/xlsx.js';

const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url)));
const projection = (id) => PROJECTIONS.find((p) => p.id === id);
const near = (a, b, message) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-5, `${message} : ${a} et ${b}`));

test('projections : aller-retour partout, et rien hors du cadre', () => {
  for (const p of PROJECTIONS) {
    for (let lon = -175; lon < 180; lon += 35) for (let lat = -85; lat < 90; lat += 17) {
      const at = p.forward(lon, lat);
      assert.ok(at.every((v) => Math.abs(v) <= 1), p.id);
      near(p.inverse(...at), [lon, lat], p.id);
    }
    assert.ok(gridLines(p).flatMap((l) => l.points).flat().every((v) => Math.abs(v) <= 1 + 1e-9), p.id);
  }
  assert.equal(projection('kavrayskiy').inverse(0.99, 0.99), null);
  assert.equal(projection('polar').inverse(0, 0), null);
});

test('projections : orientation de SCANsat', () => {
  const [sx, sy] = projection('polar').forward(0, -30), [nx, ny] = projection('polar').forward(0, 30);
  assert.ok(sx < 0 && sy > 0 && nx > 0 && ny < 0); // sud à gauche, longitude 0 en haut ; nord à droite, longitude 0 en bas
  assert.ok(projection('polar').forward(90, 30)[0] > nx); // est à droite
  near([projection('kavrayskiy').forward(180, 90)[0]], [0.5], 'pôle moitié moins large');
});

test("échelle : conforme à la projection là où elle est annoncée, longueur ronde", () => {
  for (const p of PROJECTIONS) for (const { name, radius } of bodies) {
    const width = 200, r = radius / 1000, { km, length, at } = scaleBar(p, r, width, 38), degrees = 0.01;
    assert.ok(length <= 38 && length > 15 && /^[125]0*$/.test(String(km)), `${name} : ${km} km, ${length}`);
    const [a, b] = at === 'pole' ? [p.forward(0, 90 - degrees), p.forward(0, 90)] : [p.forward(0, 0), p.forward(degrees, 0)];
    const measured = Math.hypot(((b[0] - a[0]) / 2) * width, ((b[1] - a[1]) / 2) * (width / p.aspect)), real = (degrees * Math.PI * r) / 180;
    assert.ok(Math.abs(measured / real / (length / km) - 1) < 1e-4, `${p.id} ${name}`);
  }
});

test('flèches du nord de la vue polaire : vers le pôle Nord, hors des disques', () => {
  const p = projection('polar');
  assert.equal(polarNorths(projection('rectangular')).length, 0);
  polarNorths(p).forEach(({ x, y, angle }, i) => {
    assert.equal(p.inverse(x, y), null);
    // Même direction que le méridien voisin, parcouru vers le nord.
    const south = i === 0, lon = south ? -135 : 45, [a, b] = south ? [-20, -10] : [10, 20], from = p.forward(lon, a), to = p.forward(lon, b);
    near([Math.atan2((to[0] - from[0]) * p.aspect, to[1] - from[1])], [angle], 'nord');
  });
});

/** Fichiers d'un zip, somme de contrôle vérifiée. */
function unzip(bytes) {
  const files = {}, view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true), n = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + n)), raw = inflateRawSync(bytes.subarray(at + 30 + n, at + 30 + n + size));
    assert.equal(crc32(raw), view.getUint32(at + 14, true));
    files[name] = raw.toString();
    at += 30 + n + size;
  }
  return files;
}

test('xlsx : colonnes, échappement, formules', async () => {
  assert.deepEqual([column(0), column(25), column(26), column(701), ref(27, 4)], ['A', 'Z', 'AA', 'ZZ', 'AB5']);
  const sheets = [{ name: 'A', cols: [10], rows: [[{ v: '<b>&\u0001' }, { v: 2, f: 'COUNTIF(A1:A1,"x")' }, undefined, { v: '' }]] }];
  const files = unzip(new Uint8Array(await (await makeXlsx(sheets)).arrayBuffer()));
  assert.match(files['xl/worksheets/sheet1.xml'], /&lt;b&gt;&amp;<\/t>.*<f>COUNTIF\(A1:A1,&quot;x&quot;\)<\/f><v>2<\/v>/);
});

test("classeur : une feuille par astre, chaque relevé y figure une fois", () => {
  const save = parseSave(readFileSync(new URL('../public/data/example-full.txt', import.meta.url), 'utf8'));
  const state = buildState(bodies, { save, manual: { 'crewReport@MohoInSpaceLow': 1 } });
  for (const b of bodies) {
    const sheet = bodySheet(b, state, { save: 'x', date: 'd', version: '1.12.5', mods: [] }), all = state.subjects.get(b.name);
    assert.equal(sheet.name, b.display);
    const legend = sheet.rows.length - 5;
    const ticks = sheet.rows.slice(0, legend).flat().filter((c) => c?.v === '✓').length;
    assert.equal(ticks, all.filter((s) => s.done).length, b.name);
    const totals = sheet.rows.flat().filter((c) => c?.f?.startsWith('COUNTIF')).reduce((n, c) => n + c.v, 0);
    assert.equal(totals, all.filter((s) => s.done && !s.exp.recovery).length, b.name);
  }
});

test('science récupérée : une case cochée à la main compte pour son plafond', () => {
  assert.deepEqual(gathered([{ sci: 3, cap: 10 }, { sci: 0, cap: 5, manual: true }, { sci: 2, cap: null }]), { sci: 10, cap: 17 });
});

test('pdf : table des objets exacte, une page par carte', async () => {
  const page = { width: 1, height: 1, rgb: Uint8Array.of(1, 2, 3) };
  const text = Buffer.from(await makePdf([page, page], 'é').arrayBuffer()).toString('latin1');
  const offsets = [...text.matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  assert.equal(offsets.length, 9);
  offsets.forEach((o, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, o)));
  assert.equal(text.indexOf('xref'), Number(text.match(/startxref\n(\d+)/)[1]));
  assert.match(text, /\/Count 2 .*\n?/);
});

test('Excel : sans spoilers, seul le nom de la base secrète est caché', () => {
  const text = (spoilers) => {
    const state = buildState(bodies, { choices: { 'Breaking Ground': true }, spoilers });
    return JSON.stringify(bodies.map((b) => bodySheet(b, state, { save: 'x', date: 'd', version: '1.12.5', mods: [] }).rows));
  };
  const hidden = text(false);
  assert.ok(text(true).includes('Baikerbanur') && !hidden.includes('Baikerbanur') && hidden.includes('???'));
  for (const name of ['Midland Canyon', 'Baobab']) assert.ok(hidden.includes(name), name);
});
