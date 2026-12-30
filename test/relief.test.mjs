import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { altitudeAt, heightColor, heightSteps, maskOf, paintRelief, pictureOf, pixelAt } from '../src/relief.js';
import { ATMOSPHERE_TOP, altitudeBand } from '../src/experiments.js';
import { LAYERS } from '../src/scansat.js';

const data = new URL('../public/data/', import.meta.url);
const bodies = JSON.parse(readFileSync(new URL('bodies.json', data))), scales = JSON.parse(readFileSync(new URL('maps/scales.json', data)));

test('cartes : altitude, visuel et échelle pour chaque astre solide, et eux seuls', () => {
  const solid = bodies.filter((b) => b.biomes.length).map((b) => b.name);
  assert.deepEqual(Object.keys(scales).sort(), solid.sort());
  for (const name of solid) {
    for (const kind of ['height', 'visual']) assert.ok(existsSync(new URL(`maps/${name}_${kind}.webp`, data)), `${name} ${kind}`);
    const { step, low, high } = scales[name];
    assert.ok(step > 0 && low >= 0 && low < high && high <= 255 * step + 1, name);
  }
});

test('altitude : lue au bon endroit, null en mer', () => {
  const relief = { width: 4, height: 2, gray: Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]), scale: { step: 10, low: 0, high: 70 }, ocean: true };
  assert.equal(altitudeAt(relief, -179, 80), null);
  assert.equal(altitudeAt(relief, 179, 80), 30);
  assert.equal(altitudeAt(relief, 1, -80), 60);
  assert.equal(altitudeAt({ ...relief, ocean: false }, -179, 80), 0);
  assert.equal(pixelAt(relief, 180, -90), 7);
});

test('relief : couleurs aux bornes, terrain plat sans ombre, légende arrondie', () => {
  const scale = { step: 10, low: 0, high: 1000, clipped: true }, steps = heightSteps(scale, true);
  assert.deepEqual(steps.slice(1).map((s) => s.meters), [0, 200, 400, 600, 800, 1000]);
  assert.ok(steps[0].sea && steps.at(-1).more);
  assert.deepEqual(heightColor(-50, scale), steps[1].color);
  assert.deepEqual(heightColor(5000, scale), steps.at(-1).color);
  const flat = paintRelief({ width: 4, height: 2, gray: new Uint8Array(8).fill(40), scale, ocean: false });
  assert.deepEqual([...flat.slice(0, 4)], [...heightColor(400, scale), 255]);
});

test('couches SCANsat : image de chacune, et ce qui reste voilé une fois les biomes dévoilés', () => {
  assert.deepEqual(LAYERS.map((l) => pictureOf(l.bit)), ['height', 'height', 'biomes', 'visual', 'biomes', 'visual', 'biomes', 'biomes']);
  assert.ok(LAYERS.every((l) => maskOf(l.bit, false) === l.bit));
  assert.deepEqual(LAYERS.filter((l) => maskOf(l.bit, true)).map((l) => l.bit), [256, 128, 16]);
  assert.equal(maskOf(0, false), 0);
});


test('altitudes : tranches continues, vol seulement avec une atmosphère', () => {
  for (const b of bodies) {
    const band = (sit) => altitudeBand(b, sit), top = ATMOSPHERE_TOP[b.name];
    assert.equal(!!top, b.atmosphere, b.name);
    assert.equal(band('SrfLanded'), null);
    assert.equal(band('InSpaceLow')[1], band('InSpaceHigh')[0]);
    if (top) assert.ok(band('FlyingLow')[1] === band('FlyingHigh')[0] && band('FlyingHigh')[0] < top && band('InSpaceLow')[0] === top && top < band('InSpaceLow')[1], b.name);
  }
  assert.deepEqual(altitudeBand(bodies.find((b) => b.name === 'Kerbin'), 'FlyingHigh'), [18, 70]);
});
