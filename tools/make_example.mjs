// Fabrique public/data/example.txt (jeu de base), example-dlc.txt, example-scansat.txt et example-full.txt (les deux) : parties fictives au format de persistent.sfs (démo et tests).
import { readFileSync, writeFileSync } from 'node:fs';
import { encodeCoverage } from './scansat_encode.mjs';
import { bodySubjects, mergeDefinitions } from '../src/model.js';
import { SITES } from '../src/sites.js';
import { biomeFinder } from './shapes.mjs';

const root = new URL('../public/data/', import.meta.url);
const bodies = JSON.parse(readFileSync(new URL('bodies.json', root)));
const experiments = mergeDefinitions();
const SECRET = /^Baikerbanur/; // base à découvrir : aucun relevé fictif ne doit la dévoiler
/** Point franchement à l'intérieur d'un biome, loin des sites à découvrir et des points déjà pris. */
function spotIn(body, biome, taken) {
  const at = biomeFinder(body), avoid = [...SITES.filter((s) => s.body === body), ...taken];
  const far = (lon, lat) => avoid.every((s) => Math.hypot(((lon - s.lon + 540) % 360) - 180, lat - s.lat) > 15);
  for (let i = 0; i < 2000; i++) {
    const lon = ((i * 137.508 + 85) % 360) - 180, lat = ((i * 61.803) % 110) - 55;
    if (far(lon, lat) && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, y]) => at(lon + x, lat + y) === biome)) return { body, lon, lat };
  }
  return null;
}
for (const [file, dlc, scansat] of [['example', false, false], ['example-dlc', true, false], ['example-scansat', false, true], ['example-full', true, true]]) {
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const effort = { Kerbin: 0.75, Mun: 0.6, Minmus: 0.8, Duna: 0.25, Ike: 0.3, Sun: 0.6, Eve: 0.06, Gilly: 0.35 };
const round = (x) => String(Math.round(x * 1000) / 1000);
const nodes = [], sampled = [];
for (const body of bodies) {
  const chance = {};
  for (const s of bodySubjects(body, experiments)) {
    if (s.rare || s.exp.mod === 'SCANsat' || (!dlc && s.exp.mod)) continue;
    const place = (chance[s.biome ?? s.sit] ??= rnd() < (effort[body.name] ?? 0) ? 0.9 : 0.12 * (effort[body.name] ?? 0));
    if (rnd() > place) continue;
    const mult = body.multipliers[s.sit] ?? 1;
    const got = rnd() < 0.8 ? s.cap : s.cap * (0.3 + rnd() * 0.5);
    if (SECRET.test(s.biome)) continue;
    if (s.exp.id === 'surfaceSample' && s.sit === 'SrfLanded' && !s.ksc && !body.biomes.find((x) => x.name === s.biome).wet) sampled.push({ body: body.name, biome: s.biome });
    nodes.push(`\t\tScience\n\t\t{\n\t\t\tid = ${s.id}\n\t\t\ttitle = ${s.exp.id}\n\t\t\tdsc = 1\n\t\t\tscv = ${round(1 - got / s.cap)}\n\t\t\tsbv = ${round(mult)}\n\t\t\tsci = ${round(got)}\n\t\t\tcap = ${round(s.cap)}\n\t\t}`);
  }
}
// Drapeaux : seulement là où un kerbal a prélevé un échantillon au sol, jamais dans un biome marin (`wet`). Repères : destinations à venir.
const flags = [], waypoints = [];
for (const [name, count] of Object.entries({ Kerbin: 1, Mun: 3, Minmus: 2, Duna: 1, Ike: 1 })) {
  for (const { body, biome } of sampled.filter((s) => s.body === name)) {
    const spot = flags.filter((f) => f.body === name).length < count && spotIn(body, biome, flags);
    if (spot) flags.push({ ...spot, name: `${name} ${flags.filter((f) => f.body === name).length + 1}` });
  }
}
for (const [label, body, biome] of [['Alpha', 'Mun', 'Highlands'], ['Beta', 'Minmus', 'Lowlands'], ['Gamma', 'Duna', 'Midlands']]) {
  const spot = spotIn(body, biome, flags);
  if (spot) waypoints.push({ ...spot, name: label });
}
// Véhicules : posés là où un échantillon a été pris, et en orbite (altitudes en km).
const vessels = [];
for (const [name, type, label] of [['Mun', 'Rover', 'Mun Rover 1'], ['Minmus', 'Lander', 'Minmus Lander 1']]) {
  const spot = sampled.filter((s) => s.body === name).map((s) => { const at = spotIn(name, s.biome, [...flags, ...waypoints]); return at && { ...at, biome: s.biome.replace(/\s/g, '') }; }).find(Boolean);
  if (spot) vessels.push({ ...spot, type, name: label, sit: 'LANDED' });
}
for (const [body, type, name, low, high, inc] of [['Kerbin', 'Station', 'Kerbin Station', 120, 122, 0.4], ['Kerbin', 'Relay', 'Kerbin Relay 1', 2860, 2870, 0.1], ['Kerbin', 'Probe', 'Kerbin Mapper', 250, 255, 89.8],
  ['Mun', 'Probe', 'Mun Orbiter 1', 70, 75, 88.5], ['Mun', 'Ship', 'Mun Explorer 2', 14, 31, 6.2], ['Duna', 'Probe', 'Duna Orbiter 1', 150, 410, 72]]) vessels.push({ body, type, name, low, high, inc, sit: 'ORBITING' });
// Équipage, pièces et relevés à bord : ceux qu'un tel véhicule peut porter.
const CREW = { 'Valentina Kerman': 'Pilot', 'Bill Kerman': 'Engineer', 'Bob Kerman': 'Scientist', 'Jebediah Kerman': 'Pilot' };
const satellite = scansat ? ['scansat-radar-seasat-1', 'scansat-multi-abi-1'] : [];
const LOADS = {
  'Mun Rover 1': { parts: ['sensorThermometer', 'sensorAccelerometer', 'sensorGravimeter', ...(dlc ? ['RobotArmScanner.S2'] : [])], reports: ['temperatureScan', 'seismicScan', 'gravityScan'] },
  'Minmus Lander 1': { crew: ['Jebediah Kerman'], parts: ['sensorThermometer', 'sensorBarometer', 'GooExperiment', 'GooExperiment', 'science.module'], reports: ['mysteryGoo', 'mobileMaterialsLab'] },
  'Kerbin Station': { crew: ['Bill Kerman', 'Bob Kerman'], parts: ['Large.Crewed.Lab'], lab: true },
  'Kerbin Mapper': { parts: satellite }, 'Mun Orbiter 1': { parts: satellite }, 'Duna Orbiter 1': { parts: ['sensorThermometer', ...satellite.slice(0, 1)] },
  'Mun Explorer 2': { crew: ['Valentina Kerman'], parts: ['sensorThermometer', 'GooExperiment'] },
};
const catalog = new Map(bodies.flatMap((b) => bodySubjects(b, experiments).map((s) => [s.id, { s, mult: b.multipliers[s.sit] ?? 1 }])));
/** Relevé à bord. Le jeu l'inscrit aussi dans la recherche, à zéro point, tant qu'il n'est pas rapporté. */
const data = (id) => {
  const { s, mult } = catalog.get(id);
  if (!nodes.some((n) => n.includes(`id = ${id}\n`))) nodes.push(`\t\tScience\n\t\t{\n\t\t\tid = ${id}\n\t\t\ttitle = ${s.exp.id}\n\t\t\tdsc = 1\n\t\t\tscv = 1\n\t\t\tsbv = ${round(mult)}\n\t\t\tsci = 0\n\t\t\tcap = ${round(s.cap)}\n\t\t}`);
  return `\t\t\t\t\tScienceData\n\t\t\t\t\t{\n\t\t\t\t\t\tdata = ${round(s.cap / mult)}\n\t\t\t\t\t\tsubjectID = ${id}\n\t\t\t\t\t\txmit = 1\n\t\t\t\t\t}`;
};
const partNode = (name, module, inside = '', crew = []) => `\t\t\tPART\n\t\t\t{\n\t\t\t\tname = ${name}\n${crew.map((k) => `\t\t\t\tcrew = ${k}\n`).join('')}\t\t\t\tMODULE\n\t\t\t\t{\n\t\t\t\t\tname = ${module}\n${inside && `${inside}\n`}\t\t\t\t}\n\t\t\t}`;
const loadNodes = ({ name, body, biome }) => {
  const { crew = [], parts = [], reports = [], lab } = LOADS[name] ?? {};
  const ids = reports.map((id) => [`${id}@${body}SrfLanded${biome}`, `${id}@${body}SrfLanded`].find((x) => catalog.has(x))).filter(Boolean);
  return [partNode(crew.length ? 'mk1-3pod' : 'probeStackSmall', 'ModuleScienceContainer', ids.map(data).join('\n'), crew),
    ...parts.map((p) => (lab ? partNode(p, 'ModuleScienceLab', '\t\t\t\t\tdataStored = 240\n\t\t\t\t\tstoredScience = 36.5') : partNode(p, p.startsWith('scansat') ? 'SCANsat' : 'ModuleScienceExperiment')))].join('\n');
};
const rosterNodes = Object.entries(CREW).map(([name, trait]) => `\t\tKERBAL\n\t\t{\n\t\t\tname = ${name}\n\t\t\ttype = Crew\n\t\t\ttrait = ${trait}\n\t\t}`).join('\n');
let turned = 0; // chaque orbite a son orientation et sa position
const orbitNode = ({ body, low = 0, high = 0, inc = 0 }) => {
  const k = turned++;
  const radius = bodies.find((b) => b.name === body).radius, a = radius + low * 1000, b = radius + high * 1000;
  return `\t\t\tORBIT\n\t\t\t{\n\t\t\t\tSMA = ${round((a + b) / 2)}\n\t\t\t\tECC = ${(b - a) / (b + a)}\n\t\t\t\tINC = ${inc}\n\t\t\t\tLPE = ${(k * 70) % 360}\n\t\t\t\tLAN = ${(k * 137) % 360}\n\t\t\t\tMNA = ${round((k * 1.7) % 6.28)}\n\t\t\t\tEPH = 4000000\n\t\t\t\tIDENT = Squad/${body}\n\t\t\t}`;
};
const vesselNodes = vessels.map((v) => `\t\tVESSEL\n\t\t{\n\t\t\tname = ${v.name}\n\t\t\ttype = ${v.type}\n\t\t\tsit = ${v.sit}\n\t\t\tlat = ${round(v.lat ?? 0)}\n\t\t\tlon = ${round(v.lon ?? 0)}\n${orbitNode(v)}\n${loadNodes(v)}\n\t\t}`).join('\n');
const probeData = ['surfaceSample@IkeSrfLandedLowlands', 'evaReport@DunaSrfLandedNorthernBasin', 'crewReport@DunaSrfLandedPoles', 'infraredTelescope@DunaInSpaceHigh'].map(data).join('\n');
const flagNodes = flags.map((f) => `\t\tVESSEL\n\t\t{\n\t\t\tname = ${f.name}\n\t\t\ttype = Flag\n\t\t\tsit = LANDED\n\t\t\tlat = ${round(f.lat)}\n\t\t\tlon = ${round(f.lon)}\n\t\t\tORBIT\n\t\t\t{\n\t\t\t\tIDENT = Squad/${f.body}\n\t\t\t}\n\t\t}`).join('\n');
const waypointNodes = `\tSCENARIO\n\t{\n\t\tname = ScenarioCustomWaypoints\n${waypoints.map((w) => `\t\tWAYPOINT\n\t\t{\n\t\t\tname = ${w.name}\n\t\t\tcelestialName = ${w.body}\n\t\t\tlatitude = ${round(w.lat)}\n\t\t\tlongitude = ${round(w.lon)}\n\t\t}`).join('\n')}\n\t}`;
// Bandes balayées par un satellite fictif, pour montrer une cartographie incomplète.
const strips = (bit, share, tilt) => Uint16Array.from({ length: 360 * 180 }, (_, i) => {
  const lon = Math.floor(i / 180), lat = i % 180;
  return Math.abs(lat - 90) < 78 && (lon + lat * tilt) % 24 < 24 * share ? bit : 0;
});
const both = (a, b) => a.map((v, i) => v | b[i]);
const scans = { Kerbin: both(strips(1, 1, 0), strips(8, 0.8, 0.4)), Mun: both(strips(1, 0.7, 0.3), strips(8, 0.35, 0.3)), Minmus: strips(1, 0.5, 0.6), Duna: strips(2, 0.25, 0.5) };
const progress = Object.entries(scans).map(([name, cells]) => `\t\t\tBody\n\t\t\t{\n\t\t\t\tName = ${name}\n\t\t\t\tDisabled = False\n\t\t\t\tMap = ${encodeCoverage(cells)}\n\t\t\t}`).join('\n');
const seismic = `\tSCENARIO\n\t{\n\t\tname = DeployedScience\n\t\tSEISMICENERGY\n\t\t{\n\t\t\tENTRY\n\t\t\t{\n\t\t\t\tBodyName = Mun\n\t\t\t\tEnergy = 782000000\n\t\t\t}\n\t\t}\n\t}`;
const mapped = `\tSCENARIO\n\t{\n\t\tname = SCANcontroller\n\t\tProgress\n\t\t{\n${progress}\n\t\t}\n\t}`;
writeFileSync(new URL(`${file}.txt`, root), `GAME
{
\tversion = 1.12.5
\tTitle = Exemple (CAREER)
\tSCENARIO
\t{
\t\tname = ResearchAndDevelopment
\t\tsci = 128.4
${nodes.join('\n')}
\t}
${dlc ? seismic : `\tSCENARIO\n\t{\n\t\tname = DeployedScience\n\t}`}${scansat ? `\n${mapped}` : ''}
${waypointNodes}
\tROSTER
\t{
${rosterNodes}
\t}
\tFLIGHTSTATE
\t{
\t\tUT = 4000000
${flagNodes}
${vesselNodes}
\t\tVESSEL
\t\t{
\t\t\tname = Ike Probe 2
\t\t\ttype = Probe
\t\t\tsit = ORBITING
${orbitNode({ body: 'Ike', low: 20, high: 24 })}
${partNode('probeStackSmall', 'ModuleScienceContainer', probeData)}
${partNode('InfraredTelescope', 'ModuleScienceExperiment')}
\t\t}
\t}
}
`);
console.log(file, nodes.length, 'relevés', flags.length, 'drapeaux', waypoints.length, 'repères');
}
