import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { courseOf, groundAt, groundOf, isBehind, pointAt, trackRuns, trueAnomaly, viewFrom, visibleRuns } from '../src/orbits.js';

const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url)));
const kerbin = bodies.find((b) => b.name === 'Kerbin');
const near = (a, b, gap = 1e-6) => assert.ok(Math.abs(a - b) < gap, `${a} au lieu de ${b}`);

test('chaque astre a sa pesanteur et sa rotation', () => {
  for (const b of bodies) assert.ok(b.gravity > 0 && b.rotation.period > 0 && Number.isFinite(b.rotation.start), b.name);
});

test('équation de Kepler, même pour une orbite très allongée', () => {
  near(trueAnomaly(1, 0), 180 / Math.PI);
  near(trueAnomaly(Math.PI, 0.5), 180);
  for (const ecc of [0.3, 0.9, 0.99]) for (const mean of [0.01, 1, 4, 6]) {
    const half = (trueAnomaly(mean, ecc) * Math.PI) / 360, e = 2 * Math.atan2(Math.sqrt(1 - ecc) * Math.sin(half), Math.sqrt(1 + ecc) * Math.cos(half));
    near((((e - ecc * Math.sin(e)) % 6.283185307179586) + 6.283185307179586) % 6.283185307179586, mean);
  }
});

test('position au-dessus du sol à la date de la sauvegarde', () => {
  const sma = 1e6, lap = 2 * Math.PI * Math.sqrt(sma ** 3 / kerbin.gravity), v = { sma, ecc: 0, inc: 90, turn: { lan: 120, lpe: 0, mean: 0, epoch: 1000 } };
  const at = (time) => { const c = courseOf(v, kerbin, time); return groundAt(c, c.now); };
  const start = at(1000), later = at(1000 + lap / 4), lap1 = at(1000 + lap);
  near(start.lat, 0);
  near(start.lon, 120 - 90 - (360 * 1000) / kerbin.rotation.period);
  near(later.lat, 90, 1e-3);
  near(lap1.lat, 0, 1e-3);
  near(start.lon - lap1.lon, (360 * lap) / kerbin.rotation.period, 1e-3); // l'astre a tourné vers l'est
  near(groundAt({ node: 0, inc: 0, lpe: 0 }, 90).lon, 90); // orbite directe : vers l'est
});

test('sans orientation : orbites écartées les unes des autres', () => {
  const [a, b] = [0, 1].map((rank) => courseOf({ sma: 1e6, ecc: 0 }, kerbin, undefined, rank));
  assert.equal(a.inc, 0);
  assert.notEqual(a.node, b.node);
});

test('projection : est à droite, nord en haut, arrière caché', () => {
  const view = viewFrom(30, 0), seen = (lon, lat, r = 1) => view(pointAt({ lon, lat }, r));
  const [[x, , z], [east], [, north]] = [seen(30, 0), seen(120, 0), seen(30, 90)];
  near(x, 0); near(z, 1); near(east, 1); near(north, -1);
  assert.ok(isBehind(seen(210, 0, 1.5)) && !isBehind(seen(30, 0, 1.5)) && !isBehind(seen(120, 0, 1.5)));
  const ring = Array.from({ length: 121 }, (_, k) => seen(30 + k * 3, 0, 1.5)), runs = visibleRuns(ring);
  assert.equal(runs.length, 2);
  near(Math.abs(runs[0].at(-1)[0]), 1, 0.01);
  near(Math.abs(runs[1][0][0]), 1, 0.01);
});

test('vue 2D : point survolé, et trace coupée au bord de la carte', () => {
  const [lon, lat] = groundOf(pointAt({ lon: -74.5, lat: 12 }, 2.3));
  near(lon, -74.5); near(lat, 12);
  const east = trackRuns([[170, 0], [-170, 10]]), west = trackRuns([[-170, 10], [170, 0]]);
  assert.deepEqual(east, [[[170, 0], [180, 5]], [[-180, 5], [-170, 10]]]);
  assert.deepEqual(west, [[[-170, 10], [-180, 5]], [[180, 5], [170, 0]]]);
  assert.equal(trackRuns([[0, 0], [90, 5], [170, 0]]).length, 1);
});

test('les satellites naturels suivent leur orbite du jeu', () => {
  const body = (name) => bodies.find((b) => b.name === name);
  for (const b of bodies.filter((x) => x.parent)) assert.ok(['lan', 'lpe', 'mean', 'epoch'].every((k) => Number.isFinite(b.orbit.turn[k])) && Number.isFinite(b.orbit.inc), b.name);
  // Minmus monte jusqu'à 6° de latitude, Mun reste sur l'équateur.
  const top = (name) => { const c = courseOf(body(name).orbit, body('Kerbin'), 0); return Math.max(...Array.from({ length: 360 }, (_, k) => groundAt(c, k).lat)); };
  near(top('Minmus'), 6, 0.01);
  near(top('Mun'), 0);
  // Mun tourne sur elle-même en un tour d'orbite : vue de Mun, Kerbin ne bouge pas.
  near(2 * Math.PI * Math.sqrt(body('Mun').orbit.sma ** 3 / body('Kerbin').gravity) / body('Mun').rotation.period, 1, 1e-3);
});
