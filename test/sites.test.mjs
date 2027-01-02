import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { t } from '../src/i18n.js';
import { SITES, hasInstrument, isShown, knownSites, placeLabels, sitesOf } from '../src/sites.js';
import { parseConfig, makeConfig } from '../src/share.js';

test('bases : positions valides, bases à découvrir absentes sans spoilers, choix du joueur respecté', () => {
  for (const s of SITES) assert.ok(Math.abs(s.lon) <= 180 && Math.abs(s.lat) <= 90 && (s.name || s.key), s.id);
  assert.equal(new Set(SITES.map((s) => s.id)).size, SITES.length);
  const ids = (...args) => knownSites('Kerbin', ...args).map((s) => s.id), veiled = new Set(['Baikerbanur']);
  assert.deepEqual(ids(false, veiled), ['KSC', 'IslandAirfield', 'Dessert', 'Woomerang']);
  assert.ok(ids(false, new Set()).includes('Baikerbanur') && !ids(false, new Set()).includes('Cove'));
  assert.equal(ids(true, veiled).length, sitesOf('Kerbin').length);
  assert.deepEqual([isShown(SITES[0], {}), isShown(SITES[0], { KSC: false })], [true, false]);
});

test('sites cachés : astres connus, noms traduits, visibles seulement avec les spoilers', () => {
  const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url))).map((b) => b.name);
  for (const s of SITES) assert.ok(bodies.includes(s.body) && (!s.key || t(s.key) !== s.key), s.id);
  const others = bodies.filter((b) => b !== 'Kerbin' && sitesOf(b).length);
  assert.equal(others.length, 11);
  for (const b of others) assert.deepEqual([knownSites(b, false, new Set()).length, knownSites(b, true, new Set()).length], [0, sitesOf(b).length]);
});

test('véhicules dotés d\'instruments : un laboratoire seul ne compte pas, pièces inconnues gardées', () => {
  const craft = (...parts) => ({ gear: parts.map((part) => ({ part, count: 1 })) });
  assert.deepEqual([craft(), craft('lab'), craft('lab', 'sensorThermometer'), {}].map(hasInstrument), [false, false, true, true]);
});

test('étiquettes : à droite, sinon à gauche, sinon aucune', () => {
  const place = (points, right) => placeLabels(points, { gap: 10, height: 16, right });
  assert.deepEqual(place([{ x: 100, y: 50, width: 40 }]), [1]);
  assert.deepEqual(place([{ x: 100, y: 50, width: 40 }], 120), [-1]);
  assert.deepEqual(place([{ x: 100, y: 50, width: 40 }, { x: 102, y: 52, width: 40 }, { x: 101, y: 48, width: 40 }]).at(-1), 0);
});

test('configuration : choix des bases relus', () => {
  const store = { manual: {}, definitions: [], names: {}, choices: {}, palettes: [], view: {}, save: null, sites: { KSC: false, Cove: 'x' } };
  assert.deepEqual(parseConfig(makeConfig(store)).sites, { KSC: false, Cove: false });
});
