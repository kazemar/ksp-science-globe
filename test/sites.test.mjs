import test from 'node:test';
import assert from 'node:assert/strict';
import { SITES, isShown, placeLabels } from '../src/sites.js';
import { parseConfig, makeConfig } from '../src/share.js';

test('bases : positions valides, sites à découvrir masqués au départ, choix du joueur prioritaire', () => {
  for (const s of SITES) assert.ok(Math.abs(s.lon) <= 180 && Math.abs(s.lat) <= 90 && (s.name || s.key), s.id);
  assert.equal(new Set(SITES.map((s) => s.id)).size, SITES.length);
  const ksc = SITES.find((s) => s.id === 'KSC'), cove = SITES.find((s) => s.id === 'Cove');
  assert.deepEqual([isShown(ksc, {}), isShown(cove, {}), isShown(ksc, { KSC: false }), isShown(cove, { Cove: true })], [true, false, false, true]);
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
