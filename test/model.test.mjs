import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAny, parseNames, parseSave, parseScienceDefs } from '../src/sfs.js';
import { decodeCoverage, isCovered, coveragePercent, readyPoints } from '../src/scansat.js';
import { CLASSES, PALETTES, classColor, classOf, paletteById } from '../src/palettes.js';
import { encodeCoverage } from '../tools/scansat_encode.mjs';
import { bodySubjects, buildState, chancesOf, gainsIn, mergeDefinitions, planOf, situationsOf, tally } from '../src/model.js';
import { knownSites, marksOf, orbitersOf } from '../src/sites.js';
import { biomeFinder } from '../tools/shapes.mjs';

const bodies = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url)));
const body = (n) => bodies.find((b) => b.name === n);
const save = (science, vessel = '') => `GAME\n{\n\tTitle = Test (CAREER)\n\tSCENARIO\n\t{\n${science}\n\t}\n${vessel}\n}`;
const sci = (id, got, cap, sbv) => `\t\tScience\n\t\t{\n\t\t\tid = ${id}\n\t\t\tsbv = ${sbv}\n\t\t\tsci = ${got}\n\t\t\tcap = ${cap}\n\t\t}`;

test('lit les relevés, le titre et la science à bord, y compris en CRLF', () => {
  const text = save(sci('evaReport@KerbinInSpaceLowWater', 8, 8, 1),
    '\tVESSEL\n\t{\n\t\tname = Test 1\n\t\tPART\n\t\t{\n\t\t\tScienceData\n\t\t\t{\n\t\t\t\tsubjectID = crewReport@MunInSpaceLow\n\t\t\t}\n\t\t}\n\t}').replace(/\n/g, '\r\n');
  const s = parseSave(text);
  assert.equal(s.title, 'Test');
  assert.deepEqual(s.subjects.get('evaReport@KerbinInSpaceLowWater'), { sci: 8, cap: 8, mult: 1 });
  assert.deepEqual(s.aboard.get('crewReport@MunInSpaceLow'), ['Test 1']);
});

test('refuse un fichier étranger', () => assert.throws(() => parseAny('bonjour'), /sauvegarde KSP/));

test('nom interne ou nom affiché : même biome (Duna, Northern / Northeast Basin)', () => {
  for (const biome of ['NorthernBasin', 'NortheastBasin']) {
    const st = buildState(bodies, { save: parseSave(save(sci(`surfaceSample@DunaSrfLanded${biome}`, 320, 320, 8))) });
    assert.equal(st.subjects.get('Duna').filter((s) => s.done).length, 1);
    assert.equal(st.extra.length, 0);
  }
});

test('plafonds : échantillon sur Mun = 160, analyse atmosphérique absente sans atmosphère', () => {
  const mun = bodySubjects(body('Mun'), mergeDefinitions());
  assert.equal(mun.find((s) => s.id === 'surfaceSample@MunSrfLandedMidlands').cap, 160);
  assert.ok(!mun.some((s) => s.exp.id === 'atmosphereAnalysis' || s.sit.startsWith('Flying')));
});

test('aucun relevé de surface sur Kerbol et Jool, biomes fantômes de Eve exclus', () => {
  for (const n of ['Sun', 'Jool']) assert.ok(!bodySubjects(body(n), mergeDefinitions()).some((s) => s.sit.startsWith('Srf')));
  assert.ok(!bodySubjects(body('Eve'), mergeDefinitions()).some((s) => s.biome === 'Craters'));
});

test('KSC : relevé rattaché au bon mini-biome, relevés inconnus conservés', () => {
  const st = buildState(bodies, { save: parseSave(save(sci('crewReport@KerbinSrfLandedR&D', 1.5, 1.5, 0.3) + '\n' + sci('asteroidSample@MunInSpaceLow_X', 5, 5, 1))) });
  assert.equal(st.subjects.get('Kerbin').find((s) => s.done).biome, 'R&D');
  assert.deepEqual(st.extra.map((s) => s.id), ['asteroidSample@MunInSpaceLow_X']);
});

test('relevé partiel, case cochée à la main', () => {
  const id = 'mysteryGoo@MunSrfLandedPoles';
  const s = parseSave(save(sci(id, 26, 52, 4)));
  const find = (st) => st.subjects.get('Mun').find((x) => x.id === id);
  assert.equal(find(buildState(bodies, { save: s })).ratio, 0.5);
  assert.equal(find(buildState(bodies, { save: s, manual: { [id]: 1 } })).done, true);
});

test('ScienceDefs.cfg remplace masques et plafonds', () => {
  const defs = parseScienceDefs('EXPERIMENT_DEFINITION\n{\n\tid = magnetometer\n\ttitle = #autoLOC_1\n\tscienceCap = 7\n\tsituationMask = 48\n\tbiomeMask = 16\n\tRESULTS\n\t{\n\t\tdefault = #autoLOC_2\n\t}\n}');
  const list = bodySubjects(body('Mun'), mergeDefinitions(defs)).filter((s) => s.exp.id === 'magnetometer');
  assert.equal(list.length, 17 + 1);
  assert.equal(list.at(-1).cap, 14);
});

test("export du plugin", () => {
  const r = parseAny('{"format":"ksp-science-export","save":"x","subjects":[{"id":"crewReport@MunInSpaceLow","sci":15,"cap":15,"mult":3}]}');
  assert.equal(r.subjects.size, 1);
});

test("sauvegardes d'exemple entièrement reconnues", () => {
  for (const [file, mods] of [['example', []], ['example-dlc', ['Breaking Ground']], ['example-scansat', ['SCANsat']], ['example-full', ['Breaking Ground', 'SCANsat']]]) {
  const ex = parseSave(readFileSync(new URL(`../public/data/${file}.txt`, import.meta.url), 'utf8'));
  const st = buildState(bodies, { save: ex });
  assert.equal(st.extra.length, 0);
  assert.deepEqual(st.mods, mods);
  assert.ok(tally(st.subjects.get('Minmus')).ratio > 0.3);
  }
});

const NONE = Array(360 * 180).fill(0);
const scanSave = (map, extra = '') => parseSave(save(extra, `\tSCENARIO\n\t{\n\t\tname = SCANcontroller\n\t\tProgress\n\t\t{\n\t\t\tBody\n\t\t\t{\n\t\t\t\tName = Mun\n\t\t\t\tMap = ${map}\n\t\t\t}\n\t\t}\n\t}`));

test('SCANsat : aller-retour de la carte, orientation et ancien format', () => {
  const cells = NONE.map((_, i) => (Math.floor(i / 180) === 10 && i % 180 > 90 ? 9 : 0)); // lon -170, hémisphère nord
  for (const step of [2, 4]) {
    const got = decodeCoverage(encodeCoverage(cells, step));
    assert.deepEqual([...got], cells);
    assert.ok(isCovered(got, 8, -169.5, 45));
    assert.ok(!isCovered(got, 8, -169.5, -45) && !isCovered(got, 8, 10, 45) && !isCovered(got, 2, -169.5, 45));
  }
  assert.throws(() => decodeCoverage('AAAA'), /illisible/);
  assert.equal(Math.round(coveragePercent(Uint16Array.from(NONE, () => 1), 1)), 100);
});

test('SCANsat : seuils de 30 % et 97,5 %', () => {
  assert.deepEqual([29, 50, 98].map((p) => readyPoints(p, 20, 0)), [0, 10, 20]);
  assert.equal(readyPoints(98, 20, 20), 0);
});

test('SCANsat : absent sans le mod, points prêts avec sa carte, plafond moitié sur Jool', () => {
  const scan = (st, b) => st.subjects.get(b).filter((s) => s.exp.mod === 'SCANsat');
  assert.equal(scan(buildState(bodies), 'Mun').length, 0);
  const st = buildState(bodies, { save: scanSave(encodeCoverage(NONE.map(() => 8))) });
  assert.equal(scan(st, 'Mun').length, 5);
  assert.deepEqual(scan(st, 'Mun').map((s) => s.ready), [0, 0, 30, 0, 0]);
  assert.equal(scan(st, 'Jool')[0].cap, 30);
  assert.equal(scan(buildState(bodies, { save: scanSave('abîmé') }), 'Mun').length, 5);
});

test('SCANsat : son ScienceDefs.cfg au masque nul garde la bonne situation', () => {
  const defs = parseScienceDefs('EXPERIMENT_DEFINITION\n{\n\tid = SCANsatVisual\n\tscienceCap = 12\n\tsituationMask = 0\n\tbiomeMask = 0\n}');
  const st = buildState(bodies, { experiments: mergeDefinitions(defs) });
  const list = st.subjects.get('Mun').filter((s) => s.exp.mod === 'SCANsat');
  assert.equal(list.length, 5); // une définition suffit à prouver que le mod est là
  assert.equal(list.find((s) => s.exp.id === 'SCANsatVisual').id, 'SCANsatVisual@MunInSpaceHigh');
});

test('mod inconnu : le cache de ModuleManager donne origine, nom et grille', () => {
  const r = parseAny('patchedNodeCount = 1\nUrlConfig\n{\n\tparentUrl = MonMod/Resources/Science.cfg\n\tEXPERIMENT_DEFINITION\n\t{\n\t\tid = dmTest\n\t\ttitle = #autoLOC_X\n\t\tscienceCap = 10\n\t\tsituationMask = 17\n\t\tbiomeMask = 1\n\t}\n}\nUrlConfig\n{\n\tparentUrl = MonMod/fr.cfg\n\tLocalization\n\t{\n\t\tfr-fr\n\t\t{\n\t\t\t#autoLOC_X = Mon relevé\n\t\t\t#autoLOC_Y = Autre\n\t\t}\n\t}\n}');
  assert.equal(r.complete, true);
  assert.deepEqual(r.names, { '#autoLOC_X': { fr: 'Mon relevé' } });
  const st = buildState(bodies, { experiments: mergeDefinitions(r.experiments, r.names) });
  const list = st.subjects.get('Mun').filter((s) => s.exp.mod === 'MonMod');
  assert.equal(list.length, 17 + 1);
  assert.equal(list[0].exp.label, 'Mon relevé');
  assert.ok(st.mods.includes('MonMod'));
  assert.equal(buildState(bodies, { experiments: mergeDefinitions(r.experiments), choices: { MonMod: false } }).subjects.get('Mun').some((s) => s.exp.id === 'dmTest'), false);
});

test('mod inconnu sans définitions : le relevé de la sauvegarde est placé dans son biome', () => {
  const st = buildState(bodies, { save: parseSave(save(sci('modScan@MunSrfLandedNorthernBasin', 20, 20, 4))) });
  const s = st.subjects.get('Mun').find((x) => x.exp.id === 'modScan');
  assert.deepEqual([s.biome, s.exp.mod, s.exp.label, s.done], ['Northern Basin', 'Autres mods', 'Mod Scan', true]);
  assert.equal(st.extra.length, 0);
});

test('récupérations : plafonds de Kerbin inversés', () => {
  const caps = (b) => Object.fromEntries(buildState(bodies).subjects.get(b).filter((s) => s.exp.recovery).map((s) => [s.sit, Math.round(s.cap * 10) / 10]));
  assert.deepEqual(caps('Kerbin'), { Flew: 6, SubOrbited: 9.6, Orbited: 12 });
  assert.deepEqual(caps('Mun'), { FlewBy: 14.4, SubOrbited: 24, Orbited: 19.2, Surfaced: 36 });
});

test('fichier de traduction : toutes les langues gardées, repli sur anglais', () => {
  const names = { '#a': { en: 'Hello', fr: 'Bonjour' }, '#b': { en: 'Only' } };
  assert.deepEqual(parseNames('Localization\n{\n\ten-us\n\t{\n\t\t#a = Hello\n\t\t#b = Only\n\t}\n\tfr-fr\n\t{\n\t\t#a = Bonjour\n\t}\n}'), names);
  const label = (titleKey, lang, from = names) => mergeDefinitions([{ id: 'x', titleKey, sit: 1 }], from, lang).at(-1).label;
  assert.deepEqual([label('#a', 'fr'), label('#a', 'zh'), label('#b', 'fr')], ['Bonjour', 'Hello', 'Only']);
  assert.equal(label('#a', 'de', { '#a': 'Ancien' }), 'Ancien'); // format des versions précédentes
});

test('jeux de couleurs : tranches de luminosité bien séparées, repli si inconnu', () => {
  const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  for (const p of PALETTES) for (let i = 1; i < CLASSES.length; i++) assert.ok(light(classColor(p, i)) < light(classColor(p, i - 1)) - 12, p.id);
  assert.equal(paletteById('inconnu').id, 'green');
});

test('tranches : vide à zéro seulement, plein à 100 % seulement', () => {
  assert.deepEqual([0, 0.01, 0.24, 0.25, 0.5, 0.75, 0.99, 1].map(classOf), [0, 1, 1, 2, 3, 4, 4, 5]);
});

const scenario = (name, body = '') => `\tSCENARIO\n\t{\n\t\tname = ${name}\n${body}\t}\n`;
const SEISMIC = '\t\tSEISMICENERGY\n\t\t{\n\t\t\tENTRY\n\t\t\t{\n\t\t\t\tBodyName = Mun\n\t\t\t\tEnergy = 1\n\t\t\t}\n\t\t}\n';
const loader = (lines) => `\tLoaderInfo\n\t{\n${lines.map((l) => `\t\t${l}\n`).join('')}\t}\n`;
const contentOf = (rest, options = {}) => buildState(bodies, { save: parseSave(save('', rest)), ...options });

test('détection : jeu seul sans sauvegarde, ou si DeployedScience est vide', () => {
  assert.deepEqual(buildState(bodies).mods, []);
  assert.ok([...buildState(bodies).subjects.values()].flat().every((s) => !s.exp.mod));
  assert.deepEqual(contentOf(scenario('DeployedScience')).mods, []);
});

test('détection : Breaking Ground dès une partie neuve, ou par un relevé', () => {
  assert.deepEqual(contentOf(scenario('DeployedScience', SEISMIC)).mods, ['Breaking Ground']);
  const st = buildState(bodies, { save: parseSave(save(sci('ROCScience_MunStone@MunSrfLanded', 120, 120, 4))) });
  assert.deepEqual(st.mods, ['Breaking Ground']);
});

test('détection : SCANsat désinstallé, autres mods signalés', () => {
  assert.deepEqual(contentOf(scenario('SCANcontroller')).mods, ['SCANsat']);
  assert.deepEqual(contentOf(scenario('SCANcontroller') + loader(['SCANsat = False'])).mods, []);
  const s = parseSave(save('', loader(['ModuleManager v4.2 = True', 'SCANsat = True', 'MonMod = True', 'Ancien = False'])));
  assert.deepEqual([s.installed.SCANsat, s.installed.plugins], [true, ['MonMod']]);
});

test('détection : la sauvegarde prime sur les définitions, le choix manuel sur tout', () => {
  const experiments = mergeDefinitions(parseScienceDefs('EXPERIMENT_DEFINITION\n{\n\tid = deployedGooObservation\n\tscienceCap = 45\n\tsituationMask = 1\n}'));
  assert.deepEqual(buildState(bodies, { experiments }).mods, ['Breaking Ground']);
  assert.deepEqual(contentOf(scenario('DeployedScience'), { experiments }).mods, []);
  assert.deepEqual(contentOf(scenario('DeployedScience'), { choices: { 'Breaking Ground': true } }).mods, ['Breaking Ground']);
  assert.deepEqual(contentOf(scenario('DeployedScience', SEISMIC), { choices: { 'Breaking Ground': false } }).mods, []);
});

test('spoilers : seule la base secrète est cachée, tant que rien n\'y est commencé', () => {
  assert.deepEqual([...buildState(bodies, { spoilers: false }).veiled], ['Baikerbanur', 'BaikerbanurLaunchpad']);
  assert.equal(buildState(bodies, { spoilers: false, manual: { 'crewReport@KerbinSrfLandedBaikerbanur': 1 } }).veiled.size, 0);
  assert.equal(buildState(bodies, { spoilers: true }).veiled.size, 0);
});

test('lit les drapeaux et les repères de navigation, sans les autres vaisseaux ni les contrats', () => {
  const vessel = (name, type, lat, lon, orbit) => `\tVESSEL\n\t{\n\t\tname = ${name}\n\t\ttype = ${type}\n\t\tlat = ${lat}\n\t\tlon = ${lon}\n\t\tORBIT\n\t\t{\n\t\t\t${orbit}\n\t\t}\n\t}`;
  const waypoint = (name, lat, lon) => `\t\tWAYPOINT\n\t\t{\n\t\t\tname = ${name}\n\t\t\tcelestialName = Mun\n\t\t\tlatitude = ${lat}\n\t\t\tlongitude = ${lon}\n\t\t}`;
  const { marks } = parseSave(save('', [
    vessel('Pôle', 'Flag', 83.5, 172, 'REF = 1\n\t\t\tIDENT = Squad/Kerbin'), vessel('Ancien', 'Flag', -2, 270, 'REF = 6'),
    vessel('Sonde', 'Probe', 1, 1, 'REF = 2\n\t\t\tIDENT = Squad/Mun'), vessel('Cassé', 'Flag', 'NaN', 3, 'REF = 2'),
    `\tSCENARIO\n\t{\n\t\tname = ScenarioCustomWaypoints\n${waypoint('Secteur', 0.5, 81.25)}\n\t}`, `\tSCENARIO\n\t{\n\t\tname = Autre\n${waypoint('Non', 1, 1)}\n\t}`,
  ].join('\n')));
  assert.deepEqual(marks, [
    { kind: 'flags', body: 'Kerbin', name: 'Pôle', lat: 83.5, lon: 172 }, { kind: 'flags', body: 'Duna', name: 'Ancien', lat: -2, lon: -90 },
    { kind: 'waypoints', body: 'Mun', name: 'Secteur', lat: 0.5, lon: 81.25 },
  ]);
});

test('que faire : une ligne par expérience, groupée selon le matériel, les finies en dernier', () => {
  const st = buildState(bodies, { save: parseSave(save(sci('crewReport@MunInSpaceHigh', 15, 15, 3) + '\n' + sci('mysteryGoo@MunInSpaceHigh', 39, 39, 3))) });
  const at = (sit) => planOf(st.subjects.get('Mun').filter((s) => s.sit === sit));
  const high = at('InSpaceHigh');
  assert.deepEqual(high.map((g) => g.kit), ['crew', 'eva', 'instrument']);
  assert.deepEqual(high[1].rows.map((r) => [r.exp.id, r.byBiome]), [['evaReport', false], ['evaScience', false]]);
  assert.equal(high[2].rows.at(-1).exp.id, 'mysteryGoo');
  const landed = at('SrfLanded').flatMap((g) => g.rows), sample = landed.find((r) => r.exp.id === 'surfaceSample');
  assert.ok(sample.byBiome && sample.total > 10 && sample.left === sample.total * 160);
  assert.ok(!landed.some((r) => ['atmosphereAnalysis', 'magnetometer'].includes(r.exp.id)));
});

test('que faire : DLC, SCANsat et mods ont leur groupe', () => {
  const st = buildState(bodies, { choices: { 'Breaking Ground': true, SCANsat: true } });
  const kits = (name) => planOf(st.subjects.get(name)).map((g) => g.kit);
  assert.deepEqual(kits('Mun'), ['crew', 'eva', 'instrument', 'deploy', 'arm', 'satellite']);
  assert.deepEqual(planOf([{ exp: { id: 'dmThing', mod: 'Autres mods' }, biome: null, sci: 0, ratio: 0 }]).map((g) => g.kit), ['other']);
});

test("données d'exemple : aucun site secret, drapeaux au sec, là où un échantillon a été pris au sol", () => {
  for (const file of ['example', 'example-dlc', 'example-scansat', 'example-full']) {
    const s = parseSave(readFileSync(new URL(`../public/data/${file}.txt`, import.meta.url), 'utf8')), st = buildState(bodies, { save: s, spoilers: false });
    assert.ok(st.veiled.has('Baikerbanur'), file);
    assert.deepEqual(bodies.flatMap((b) => knownSites(b.name, false, st.veiled)).filter((x) => x.hidden || x.id === 'Baikerbanur'), []);
    const flags = bodies.flatMap((b) => marksOf(s, b.name)).filter((m) => m.kind === 'flags');
    assert.ok(flags.length >= 5 && s.marks.some((m) => m.kind === 'waypoints'));
    for (const f of flags) {
      const biome = biomeFinder(f.body)(f.lon, f.lat);
      assert.ok(!body(f.body).biomes.find((x) => x.name === biome).wet, `${f.name} : ${biome}`);
      assert.ok(st.subjects.get(f.body).some((x) => x.exp.id === 'surfaceSample' && x.sit === 'SrfLanded' && x.biome === biome && x.sci > 0), `${f.name} : ${biome}`);
    }
  }
});

test('véhicules : posés ou en orbite, sans débris, kerbals, vols ni départs', () => {
  const vessel = (name, type, sit, orbit = 'SMA = 700000\n\t\t\tECC = 0.1\n\t\t\tIDENT = Squad/Kerbin') => `\tVESSEL\n\t{\n\t\tname = ${name}\n\t\ttype = ${type}\n\t\tsit = ${sit}\n\t\tlat = 10\n\t\tlon = 200\n\t\tORBIT\n\t\t{\n\t\t\t${orbit}\n\t\t}\n\t}`;
  const s = parseSave(save('', [
    vessel('Sonde 10', 'Probe', 'ORBITING'), vessel('Sonde 2', 'Probe', 'ORBITING'), vessel('Station', 'Station', 'ORBITING'), vessel('Mun 1', 'Lander', 'LANDED', 'SMA = 1\n\t\t\tREF = 2'),
    vessel('Avion', 'Plane', 'PRELAUNCH'), vessel('Bateau', 'Ship', 'SPLASHED'), vessel('Vol', 'Plane', 'FLYING'), vessel('Loin', 'Probe', 'ESCAPING'), vessel('Reste', 'Debris', 'ORBITING'),
    vessel('Jeb', 'EVA', 'LANDED'), vessel('Caillou', 'SpaceObject', 'ORBITING'), vessel('Illisible', 'Probe', 'ORBITING', 'IDENT = Squad/Kerbin'),
  ].join('\n')));
  assert.equal(s.vessels[0].turn, undefined); // orientation absente du fichier
  const orbiters = orbitersOf(s, body('Kerbin'));
  assert.deepEqual(orbiters.map((v) => v.name), ['Station', 'Sonde 2', 'Sonde 10']);
  assert.deepEqual([orbiters[0].low, orbiters[0].high].map(Math.round), [30, 170]);
  assert.deepEqual(marksOf(s, 'Kerbin').map((m) => [m.id, m.name, m.lon]), [['landed', 'Bateau', -160], ['landed', 'Avion', -160]]);
  assert.deepEqual(marksOf(s, 'Mun').map((m) => m.type), ['Lander']);
  assert.deepEqual(orbitersOf(null, body('Mun')), []);
});

test('fiche de véhicule : équipage, instruments et science à bord', () => {
  const node = (name, ...lines) => `${name}\n{\n${lines.join('\n')}\n}`;
  const module = (name, ...lines) => node('MODULE', `name = ${name}`, ...lines);
  const report = (id, data, ...more) => node('ScienceData', `data = ${data}`, `subjectID = ${id}`, ...more);
  const subject = (id, sci, cap, dsc) => node('Science', `id = ${id}`, `dsc = ${dsc}`, 'sbv = 2', `sci = ${sci}`, `cap = ${cap}`);
  const text = node('GAME', 'version = 1.12.5',
    node('ROSTER', node('KERBAL', 'name = Ann Kerman', 'trait = Scientist')),
    node('FLIGHTSTATE', 'UT = 5000.5', node('VESSEL', 'name = Labo', 'type = Station', 'sit = ORBITING', node('ORBIT', 'SMA = 700000', 'ECC = 0', 'IDENT = Squad/Kerbin'),
      node('PART', 'name = cabine', 'crew = Ann Kerman', 'crew = Zed Kerman', module('ModuleScienceExperiment'), module('ModuleScienceContainer', report('a@Mun', 10), report('a@Mun', 10), report('b@Mun', 30, 'scienceValueRatio = 0.5'), report('inconnu@Mun', 5)),
        module('ModuleInventoryPart', node('STOREDPARTS', node('STOREDPART', 'partName = evaScienceKit', 'quantity = 2', node('PART', 'name = evaScienceKit', module('Autre'))), node('STOREDPART', 'partName = evaChute', 'quantity = 1')))),
      node('PART', 'name = science_module', module('ModuleScienceExperiment')), node('PART', 'name = sensorThermometer', module('ModuleScienceExperiment')), node('PART', 'name = sensorThermometer', module('ModuleScienceExperiment')),
      node('PART', 'name = mod-telescope', module('ModuleScienceExperiment')), node('PART', 'name = reservoir', module('ModuleFuel')),
      node('PART', 'name = mod-lab', module('ModuleScienceContainer'), module('ModuleScienceLab', 'dataStored = 120', 'storedScience = 4.5'))),
    node('VESSEL', 'name = Vide', 'type = Probe', 'sit = ORBITING', node('ORBIT', 'INC = 87.25', 'LPE = 10', 'LAN = 20', 'MNA = 1.5', 'EPH = 300', 'SMA = 700000', 'ECC = 0', 'IDENT = Squad/Kerbin'), node('PART', 'name = reservoir'))),
    node('SCENARIO', 'name = ResearchAndDevelopment', subject('a@Mun', 0, 40, 1), subject('b@Mun', 30, 60, 1)));
  const { time, vessels: [lab, bare] } = parseSave(text);
  assert.equal(time, 5000.5);
  assert.deepEqual(bare.turn, { lpe: 10, lan: 20, mean: 1.5, epoch: 300 });
  assert.deepEqual(lab.crew, [{ name: 'Ann Kerman', trait: 'Scientist' }, { name: 'Zed Kerman', trait: '' }]);
  assert.deepEqual(lab.gear, [['sensorThermometer', 2], ['science.module', 1], ['evaScienceKit', 2], ['lab', 1], ['mod-telescope', 1]].map(([part, count]) => ({ part, count })));
  // a : 20 points, puis la moitié pour le second ; b : 30 points, réduits de moitié par les 30 déjà obtenus.
  assert.deepEqual([lab.reports, lab.science, lab.lab], [4, 20 + 10 + 15, { science: 4.5, data: 120 }]);
  assert.deepEqual([lab.inc, bare.inc], [undefined, 87.25]);
  assert.deepEqual([bare.crew, bare.gear, bare.reports, bare.science, bare.lab], [[], [], 0, 0, undefined]);
});

test('science encore possible pour un véhicule : altitude, biome, équipage, relevés faits ou à bord', () => {
  const mun = body('Mun'), list = (save) => buildState(bodies, { save, choices: { SCANsat: true, 'Breaking Ground': true } }).subjects.get('Mun');
  const gear = ['sensorThermometer', 'sensorGravimeter', 'Magnetometer', 'evaScienceKit', 'lab', 'scansat-sar-paz-1', 'RobotArmScanner.S1'].map((part) => ({ part, count: 1 }));
  const craft = (more) => ({ kind: 'orbiting', low: 10, high: 20, crew: [], gear, ...more });
  const sources = (v, biome, save = null) => chancesOf(v, mun, list(save), biome).map((c) => c.source);
  assert.deepEqual([situationsOf(craft(), mun), situationsOf(craft({ high: 90 }), mun), situationsOf(craft({ low: 70, high: 90 }), mun)], [['InSpaceLow'], ['InSpaceLow', 'InSpaceHigh'], ['InSpaceHigh']]);
  assert.deepEqual(sources(craft()), ['sensorThermometer', 'sensorGravimeter', 'Magnetometer', 'scansat-sar-paz-1']);
  assert.deepEqual(sources(craft({ crew: [{ name: 'T', trait: 'Tourist' }] })), sources(craft()));
  assert.deepEqual(sources(craft({ crew: [{ name: 'B', trait: 'Scientist' }] })).slice(-4), ['evaScienceKit', 'scansat-sar-paz-1', 'eva', 'crewReport']);
  const gravity = chancesOf(craft(), mun, list(null)).find((c) => c.source === 'sensorGravimeter').lines;
  assert.ok(gravity.length === 1 && gravity[0].biomes.includes('Midlands') && gravity[0].biomes.length > 10);
  const landed = { kind: 'landed', crew: [], gear };
  assert.deepEqual(sources(landed, 'Midlands'), ['sensorThermometer', 'sensorGravimeter', 'RobotArmScanner.S1']);
  assert.deepEqual(chancesOf(landed, mun, list(null), 'Midlands')[0].lines[0].biomes, ['Midlands']);
  const save = { subjects: new Map([['temperatureScan@MunInSpaceLow', { sci: 24, cap: 24, mult: 3 }]]), aboard: new Map([['magnetometer@MunInSpaceLow', ['X']]]) };
  assert.deepEqual(sources(craft(), null, save), ['sensorGravimeter', 'scansat-sar-paz-1']);
});

test('orbite : situations où un instrument du véhicule peut encore rapporter', () => {
  const mun = body('Mun'), list = (save = null) => buildState(bodies, { save, choices: { SCANsat: true, 'Breaking Ground': true } }).subjects.get('Mun');
  const gains = (parts, { crew = [], save } = {}) => gainsIn({ kind: 'orbiting', low: 20, high: 400, crew, gear: parts.map((part) => ({ part, count: 1 })) }, mun, list(save));
  const both = ['InSpaceLow', 'InSpaceHigh'], kerbal = (trait) => ({ crew: [{ name: 'K', trait }] });
  assert.deepEqual([gains([]), gains(['lab'], kerbal('Scientist')), gains(['sensorAccelerometer'])], [[], [], []]);
  assert.deepEqual([gains(['sensorThermometer']), gains(['scansat-sar-paz-1']), gains(['lab', 'InfraredTelescope'])], [both, both, ['InSpaceHigh']]);
  assert.deepEqual([gains(['evaScienceKit']), gains(['evaScienceKit'], kerbal('Tourist')), gains(['evaScienceKit'], kerbal('Pilot'))], [[], [], both]);
  const save = { subjects: new Map([['temperatureScan@MunInSpaceLow', { sci: 24, cap: 24, mult: 3 }]]), aboard: new Map() };
  assert.deepEqual(gains(['sensorThermometer'], { save }), ['InSpaceHigh']);
});
