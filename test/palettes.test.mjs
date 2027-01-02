import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, boxColors, classColor, isGpl, isSequential, orbitColorFor, paletteById, parseGpl, shownClass } from '../src/palettes.js';

const gpl = (name, colors, eol = '\n') => ['GIMP Palette', `Name: ${name}`, 'Columns: 3', '# commentaire', ...colors.map((c, i) => `${c.map((x) => String(x).padStart(3)).join(' ')}  c_${i}`), ''].join(eol);
const BLUES = [[239, 243, 255], [198, 219, 239], [158, 202, 225], [107, 174, 214], [49, 130, 189], [8, 81, 156]];
const all = (p) => CLASSES.map((_, i) => classColor(p, i));

test('.gpl de ColorBrewer à six classes : couleurs reprises telles quelles', () => {
  for (const eol of ['\n', '\r\n']) {
    const text = gpl('CB_seq_Blues_6', BLUES, eol);
    assert.ok(isGpl(text));
    const p = parseGpl(text);
    assert.deepEqual([p.id, p.name], ['gpl:Blues 6', 'Blues 6']);
    assert.deepEqual(all(p), BLUES);
    assert.ok(isSequential(p));
    assert.equal(paletteById(p.id, [p]), p);
  }
});

test('.gpl : autre nombre de couleurs interpolé, ordre remis du clair au foncé', () => {
  const p = parseGpl(gpl('x', [BLUES[5], BLUES[2], BLUES[0]]));
  assert.deepEqual([all(p)[0], all(p)[5]], [BLUES[0], BLUES[5]]);
  assert.ok(isSequential(p));
});

test('.gpl : palette divergente signalée, fichier trop court refusé, contour bleu sur les tons chauds', () => {
  assert.equal(isSequential(parseGpl(gpl('CB_div_RdBu_3', [[239, 138, 98], [247, 247, 247], [103, 169, 207]]))), false);
  assert.throws(() => parseGpl(gpl('x', BLUES.slice(0, 2))), { key: 'errPalette' });
  assert.throws(() => parseGpl(gpl('x', [[300, 0, 0], ...BLUES.slice(0, 2)])), { key: 'errPalette' });
  assert.ok(parseGpl(gpl('Oranges', [[254, 237, 222], [253, 141, 60], [166, 54, 3]])).outline);
  assert.equal(parseGpl(gpl('Blues', BLUES)).outline, undefined);
  assert.equal(isGpl('GAME\n{'), false);
});

test('inversion : tranches échangées de bout en bout', () => {
  assert.deepEqual(CLASSES.map((_, i) => shownClass(i, true)), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(CLASSES.map((_, i) => shownClass(i, false)), [0, 1, 2, 3, 4, 5]);
});

test('trajectoires : jaunes, sauf si le jeu de couleurs en est trop proche', () => {
  for (const id of ['gray', 'red', 'green', 'patterns']) assert.equal(orbitColorFor(paletteById(id)), 'yellow', id);
  assert.notEqual(orbitColorFor(paletteById('colorblind')), 'yellow');
  const orange = { stops: [[255, 255, 178], [254, 217, 118], [254, 178, 76], [253, 141, 60], [240, 59, 32], [189, 0, 38]] };
  assert.equal(orbitColorFor(orange), 'violet');
});

test('les cases suivent le sens de la légende, et leur coche reste lisible', () => {
  const diverging = { id: 'x', stops: [[26, 152, 80], [254, 224, 139], [215, 48, 39]] }, green = paletteById('green');
  assert.deepEqual(boxColors(diverging, false).done, [215, 48, 39]);
  assert.deepEqual(boxColors(diverging, true).done, [26, 152, 80]);
  assert.equal(boxColors(diverging, true).light, false);
  for (const reversed of [false, true]) assert.deepEqual(boxColors(green, reversed).done, classColor(green, shownClass(CLASSES.length - 1, reversed)));
  assert.equal(boxColors(green, false).light, false);
  assert.equal(boxColors(green, true).light, true);
});
