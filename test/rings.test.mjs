import test from 'node:test';
import assert from 'node:assert/strict';
import { orbitRadius, ringAt } from '../src/rings.js';

const ALL = ['SrfLanded', 'FlyingLow', 'FlyingHigh', 'InSpaceLow', 'InSpaceHigh'];

test('anneaux : altitude trouvée sous le pointeur, rien entre deux ni dans l\'ouverture du bas', () => {
  assert.equal(ringAt(0, -116.5, 100, ['FlyingLow'], true), 'FlyingLow');
  assert.equal(ringAt(-302, 0, 200, ALL, true), 'InSpaceHigh');
  assert.equal(ringAt(0, 302, 200, ALL, true), null);
  assert.equal(ringAt(400, 0, 200, ALL, true), null);
});

test('anneaux : resserrés autour d\'un astre sans atmosphère', () => {
  assert.equal(ringAt(0, -240, 200, ['SrfLanded', 'InSpaceLow', 'InSpaceHigh'], false), 'InSpaceLow');
});

test('orbites : chaque altitude tombe dans la bande de sa situation', () => {
  const kerbin = { atmosphere: true, flying: 18, top: 70, space: 250 }, mun = { atmosphere: false, flying: 18, space: 60 };
  const r = (km, bounds) => orbitRadius(km, bounds);
  assert.ok(r(71, kerbin) > 1.27 && r(249, kerbin) < 1.41 && r(251, kerbin) > 1.41 && r(1e6, kerbin) < 1.51);
  assert.ok(r(10, mun) > 1.065 && r(59, mun) < 1.2 && r(61, mun) > 1.2 && r(1e6, mun) < 1.32);
  for (const b of [kerbin, mun]) for (let km = 1; km < 5000; km += 7) assert.ok(r(km + 7, b) > r(km, b), String(km));
  assert.equal(r(-5, mun), r(0, mun));
});
