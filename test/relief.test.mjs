import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { VIEW_BITS, altitudeAt, heightColor, heightSteps, paintRelief, pixelAt, viewOfLayer } from '../src/relief.js';
import { ATMOSPHERE_TOP, altitudeBand } from '../src/experiments.js';
import { isCovered } from '../src/scansat.js';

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

test('zones scannées : basse ou haute résolution suffit pour l\'altimétrie et le visuel', () => {
  const cells = new Uint16Array(360 * 180);
  [1, 2, 4, 64, 8].forEach((bit, x) => { cells[x * 180] = bit; });
  const seen = (view) => [0, 1, 2, 3, 4].map((x) => isCovered(cells, VIEW_BITS[view], x - 179.5, -89.5));
  assert.deepEqual(seen('height'), [true, true, false, false, false]);
  assert.deepEqual(seen('visual'), [false, false, true, true, false]);
  assert.deepEqual(seen('biomes'), [false, false, false, false, true]);
});

test('ancienne vue Cartographie : chaque couche mène à une vue existante', () => {
  assert.deepEqual([1, 2, 4, 64, 8, 256, 0].map(viewOfLayer), ['height', 'height', 'visual', 'visual', 'biomes', 'biomes', 'biomes']);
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
