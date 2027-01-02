import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildState, mergeDefinitions, tally } from '../src/model.js';
import { PALETTES, parseGpl } from '../src/palettes.js';
import { parseSave, parseScienceDefs } from '../src/sfs.js';
import { decodeShare, encodeShare, isConfig, makeConfig, parseConfig } from '../src/share.js';

const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url)));
const full = parseSave(readFileSync(new URL('../public/data/example-full.txt', import.meta.url), 'utf8'));
const green = PALETTES.find((p) => p.id === 'green');
const view = { mode: 'biomes', layer: 1, lang: 'fr', palette: green, reversed: true };
const rebuild = ({ data }) => buildState(bodies, { experiments: mergeDefinitions(data.definitions), save: data.save, manual: data.manual[data.save.title], choices: data.choices[data.save.title] });
const summary = (state) => bodies.map((b) => { const x = tally(state.subjects.get(b.name)); return [b.name, x.done, x.total, x.aboard]; });

test('lien : affichage seul, palette personnelle comprise', async () => {
  const hash = `#Mun${await encodeShare(view)}`, got = await decodeShare(hash, bodies);
  assert.deepEqual([got.body, got.data, got.view.lang, got.view.palette, got.view.reversed, got.view.view.mode], ['Mun', null, 'fr', 'green', true, 'biomes']);
  assert.equal(`#Mun${got.suffix}`, hash);
  const mine = parseGpl('GIMP Palette\nName: x\n250 250 250\n100 100 200\n0 10 20\n');
  mine.name = 'À moi & co';
  const { view: v } = await decodeShare(`#Mun${await encodeShare({ ...view, palette: mine })}`, bodies);
  assert.deepEqual([v.palettes[0].name, v.palettes[0].stops, v.palette], ['À moi & co', mine.stops, v.palettes[0].id]);
  assert.equal((await decodeShare('#Mun', bodies)).view, null);
});

test('lien : la progression est identique à l’arrivée, sans nom de vaisseau, et reste courte', async () => {
  const manual = { 'crewReport@MohoInSpaceLow': 1 }, experiments = mergeDefinitions();
  const state = buildState(bodies, { save: full, manual, experiments });
  const suffix = await encodeShare(view, { bodies, state, experiments, title: 'Ma partie', version: '1.12.5', example: false });
  assert.ok(suffix.length < 8000, `${suffix.length} caractères`);
  const got = await decodeShare(`#Mun${suffix}`, bodies), back = rebuild(got);
  assert.deepEqual(summary(back), summary(state));
  assert.deepEqual(back.mods, state.mods);
  assert.equal(got.data.save.title, 'Ma partie');
  assert.ok(back.subjects.get('Moho').find((s) => s.id === 'crewReport@MohoInSpaceLow').manual);
  assert.ok([...got.data.save.aboard.values()].every((v) => !v.length));
  assert.equal(back.subjects.get('Mun').find((s) => s.exp.id === 'SCANsatVisual').coverage, undefined);
  console.log(`      ${suffix.length} caractères pour ${summary(state).reduce((n, x) => n + x[1], 0)} relevés faits`);
});

test('lien : expériences de mods, avec ou sans leur définition', async () => {
  const defs = parseScienceDefs('UrlConfig\n{\n\tparentUrl = MonMod/a.cfg\n\tEXPERIMENT_DEFINITION\n\t{\n\t\tid = dmTest\n\t\ttitle = Mon relevé\n\t\tscienceCap = 10\n\t\tsituationMask = 17\n\t\tbiomeMask = 1\n\t}\n}');
  const save = { title: 'x', subjects: new Map([['dmTest@MunSrfLandedMidlands', { sci: 20, cap: 40 }], ['inconnu@MunInSpaceLow', { sci: 7, cap: 7 }]]), aboard: new Map(), coverage: new Map(), installed: {} };
  const experiments = mergeDefinitions(defs), state = buildState(bodies, { save, experiments });
  const back = rebuild(await decodeShare(`#Mun${await encodeShare(view, { bodies, state, experiments, title: 'x', version: '', example: false })}`, bodies));
  assert.deepEqual(summary(back), summary(state));
  const find = (id) => back.subjects.get('Mun').find((s) => s.id === id);
  assert.deepEqual([find('dmTest@MunSrfLandedMidlands').exp.label, find('dmTest@MunSrfLandedMidlands').ratio], ['Mon relevé', 0.5]);
  assert.ok(find('inconnu@MunInSpaceLow').done);
});

test('lien abîmé ou piégé : refusé', async () => {
  for (const p of ['abc', '%%%', 'AAAA']) await assert.rejects(decodeShare(`#Mun&share=1&view=progress&p=${p}`, bodies), { key: 'errLink' });
  const { deflate } = await import('../src/xlsx.js');
  const bomb = Buffer.from(await deflate(new Uint8Array(2e7), 'deflate-raw')).toString('base64url');
  await assert.rejects(decodeShare(`#Mun&share=1&p=${bomb}`, bodies), { key: 'errLink' });
});

test('configuration : aller-retour complet, champs étrangers écartés', () => {
  const store = { manual: { a: { x: 1 } }, definitions: [], names: { '#a': { fr: 'b' } }, choices: { a: { SCANsat: false } }, complete: false, palette: 'red', palettes: [], reversed: true, orbitColor: 'violet', flat: true, sites: { KSC: false }, spoilers: true, mapSpoilers: true, scanSpoilers: false, lang: 'de', view: { mode: 'scan', layer: 8, situation: 'FlyingLow', body: 'Mun', projection: 'polar' }, save: { ...full, modified: 1798636800000, file: 'persistent.sfs' }, example: false };
  const content = makeConfig(store);
  assert.ok(isConfig(content) && !isConfig('{"format":"ksp-science-export"}'));
  const { save, ...rest } = parseConfig(content), { save: _, ...expected } = store;
  assert.deepEqual(rest, expected);
  for (const orbitColor of [undefined, 'toString', '<b>']) assert.equal(parseConfig(makeConfig({ orbitColor })).orbitColor, null);
  assert.deepEqual([save.subjects, save.aboard, save.coverage, save.title], [full.subjects, full.aboard, full.coverage, full.title]);
  assert.deepEqual([save.modified, save.file], [store.save.modified, store.save.file]);
  const odd = parseConfig('{"format":"ksp-science-globe-config","version":1,"evil":1,"lang":5,"palettes":[{"id":"x","stops":[["url(x)",0,0]]}],"save":{"subjects":[[1,2],["a",{"sci":"1"}]]}}');
  assert.deepEqual([odd.evil, odd.lang, odd.palettes, [...odd.save.subjects]], [undefined, '', [], [['a', { sci: 0, cap: 0, mult: 0 }]]]);
  const older = parseConfig('{"format":"ksp-science-globe-config","version":1,"mapSpoilers":true}');
  assert.equal(older.scanSpoilers, true); // un seul choix pour les deux vues
  assert.throws(() => parseConfig('{"format":"ksp-science-globe-config",'), { key: 'errConfig' });
});

test('lien : la couche d\'altitude suit la vue Avancement, et elle seule', async () => {
  const link = async (mode) => decodeShare(`#Kerbin${await encodeShare({ ...view, mode, situation: 'FlyingLow' })}`, bodies);
  assert.equal((await link('progress')).view.view.situation, 'FlyingLow');
  assert.equal((await link('biomes')).view.view.situation, '');
});

test('lien : la couche du menu SCANsat est transmise, dans cette vue seulement', async () => {
  const layerOf = async (mode) => (await decodeShare(`#Mun${await encodeShare({ ...view, mode, layer: 64 })}`, bodies)).view.view.layer;
  assert.equal(await layerOf('scan'), 64);
  assert.equal(await layerOf('biomes'), 0);
});

test('drapeaux et repères : gardés dans le fichier de configuration, jamais dans un lien', async () => {
  const marks = [{ kind: 'flags', body: 'Mun', name: 'Mon drapeau', lat: 1, lon: 2 }], save = { ...full, marks };
  const config = (list) => parseConfig(makeConfig({ save: { ...save, marks: list } })).save.marks;
  assert.deepEqual(config(marks), marks);
  assert.deepEqual(config([{ kind: 'x' }, null]), []);
  const experiments = mergeDefinitions(), state = buildState(bodies, { save, experiments });
  const got = await decodeShare(`#Mun${await encodeShare(view, { bodies, state, experiments, title: 'x', version: '', example: false })}`, bodies);
  assert.equal(got.data.save.marks, undefined);
  assert.equal(got.data.save.vessels, undefined); // ni nom ni position de véhicule dans un lien
  const vessels = [{ kind: 'landed', type: 'Rover', body: 'Mun', name: 'R', lat: 1, lon: 2, crew: [{ name: 'K', trait: 'Pilot' }], gear: [{ part: 'sensorThermometer', count: 2 }], reports: 1, science: 2.5, lab: { science: 1, data: 3 } }, { kind: 'orbiting', type: 'Probe', body: 'Mun', name: 'P', sma: 250000, ecc: 0, inc: 12.5, turn: { lan: 1, lpe: 2, mean: 3, epoch: 4 } }];
  assert.deepEqual(parseConfig(makeConfig({ save: { ...full, vessels: [...vessels, { kind: 'orbiting', type: '<b>' }, null] } })).save.vessels, vessels);
  assert.equal(parseConfig(makeConfig({ save: { ...full, time: 12.5 } })).save.time, 12.5);
});
