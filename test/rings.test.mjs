import test from 'node:test';
import assert from 'node:assert/strict';
import { ringAt } from '../src/rings.js';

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
