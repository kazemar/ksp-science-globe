import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ATMOSPHERE_TOP } from '../src/experiments.js';
import { nearness, orbitLegs, orbitRadius, reachOf, ringAt, ringScale } from '../src/rings.js';

const ALL = ['SrfLanded', 'FlyingLow', 'FlyingHigh', 'InSpaceLow', 'InSpaceHigh'];
const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url), 'utf8'));
const scale = (name) => ringScale(bodies.find((b) => b.name === name), ATMOSPHERE_TOP[name]);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);

test('anneaux : altitude trouvée sous le pointeur, rien entre deux ni dans l\'ouverture du bas', () => {
  const kerbin = scale('Kerbin');
  assert.equal(ringAt(0, -110, 100, ['FlyingLow'], kerbin), 'FlyingLow');
  assert.equal(ringAt(-305, 0, 200, ALL, kerbin), 'InSpaceHigh');
  assert.equal(ringAt(0, 305, 200, ALL, kerbin), null);
  assert.equal(ringAt(400, 0, 200, ALL, kerbin), null);
  assert.equal(ringAt(0, -260, 200, ['SrfLanded', 'InSpaceLow', 'InSpaceHigh'], scale('Mun')), 'InSpaceLow');
});

test('anneaux : du sol à l\'espace lointain, dans l\'ordre et sans se toucher, pour chaque astre', () => {
  for (const b of bodies) {
    const radii = Object.values(scale(b.name).rings);
    radii.forEach((r, i) => assert.ok(r - (radii[i - 1] ?? 1) > 0.045, `${b.name} ${radii}`));
  }
});

test('orbites : espace à l\'échelle de l\'astre, atmosphère épaissie', () => {
  close(orbitRadius(250, scale('Kerbin')), 1 + 250 / 600);
  close(orbitRadius(2860, scale('Kerbin')), 1 + 2860 / 600);
  close(orbitRadius(75, scale('Mun')), 1 + 75 / 200);
  for (const b of bodies) {
    const s = scale(b.name), r = (km) => orbitRadius(km, s);
    for (let i = 0; i < 300; i++) assert.ok(r((s.space * (i + 1)) / 100) > r((s.space * i) / 100), `${b.name} ${i}`);
    assert.ok(r(s.space * 0.99) < s.rings.InSpaceLow && r(s.space * 1.01) > s.rings.InSpaceLow);
    assert.equal(r(-5), r(0));
  }
});

test('orbites : coupées à la limite entre espace proche et lointain', () => {
  const mun = scale('Mun'), orbit = (low, high) => ({ sma: 200 + (low + high) / 2, ecc: (high - low) / (400 + low + high) });
  assert.deepEqual(orbitLegs(orbit(14, 31), mun), [{ sit: 'InSpaceLow', from: 0, to: 360 }]);
  assert.deepEqual(orbitLegs(orbit(70, 75), mun), [{ sit: 'InSpaceHigh', from: 0, to: 360 }]);
  const o = orbit(20, 400), [low, high] = orbitLegs(o, mun);
  assert.deepEqual([low.sit, high.sit, low.to, high.to], ['InSpaceLow', 'InSpaceHigh', high.from, 360 + low.from]);
  close((o.sma * (1 - o.ecc ** 2)) / (1 + o.ecc * Math.cos((low.to * Math.PI) / 180)), 260);
});

test('vue éloignée : chaque satellite tient dans la sphère d\'influence de son astre, hors des anneaux', () => {
  for (const b of bodies) {
    const s = scale(b.name), moons = bodies.filter((m) => m.parent === b.name), reach = reachOf(b, moons, s);
    assert.ok(reach > s.outer * 2, `${b.name} ${reach}`);
    for (const { name, orbit } of moons) {
      assert.ok(orbitRadius((orbit.sma * (1 + orbit.ecc)) / 1000 - s.radius, s) < reach, name);
      assert.ok(orbitRadius((orbit.sma * (1 - orbit.ecc)) / 1000 - s.radius, s) > s.outer, name);
    }
  }
  close(reachOf(bodies.find((b) => b.name === 'Kerbin'), [], scale('Kerbin')), 84159.286 / 600);
  assert.deepEqual([nearness({ r: 200, room: 300 }, { outer: 1.4 }), nearness({ r: 20, room: 300 }, { outer: 1.4 })], [1, 0]);
});
