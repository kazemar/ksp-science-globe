import test from 'node:test';
import assert from 'node:assert/strict';
import { SITES, isShown, knownSites, placeLabels } from '../src/sites.js';
import { parseConfig, makeConfig } from '../src/share.js';

test('bases : positions valides, bases à découvrir absentes sans spoilers, choix du joueur respecté', () => {
  for (const s of SITES) assert.ok(Math.abs(s.lon) <= 180 && Math.abs(s.lat) <= 90 && (s.name || s.key), s.id);
  assert.equal(new Set(SITES.map((s) => s.id)).size, SITES.length);
  const ids = (...args) => knownSites(...args).map((s) => s.id), veiled = new Set(['Kerbin@Baikerbanur']);
  assert.deepEqual(ids(false, veiled), ['KSC', 'IslandAirfield', 'Dessert', 'Woomerang']);
  assert.ok(ids(false, new Set()).includes('Baikerbanur') && !ids(false, new Set()).includes('Cove'));
  assert.equal(ids(true, veiled).length, SITES.length);
  assert.deepEqual([isShown(SITES[0], {}), isShown(SITES[0], { KSC: false })], [true, false]);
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
