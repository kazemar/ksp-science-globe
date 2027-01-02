// Expériences du jeu de base et de Breaking Ground.
// Masques de ScienceDefs.cfg : 1 Posé, 2 Amerri, 4 Vol bas, 8 Vol haut, 16 Espace bas, 32 Espace haut.
// `sit` = situations possibles, `biome` = situations où le biome compte.
// Valeurs relevées dans les ScienceDefs.cfg de KSP 1.12.5 et de Breaking Ground 1.7.1.
// `mod` = origine affichée ; absent pour le jeu de base.
// Les noms affichés sont dans src/locales/ (exp.<id>, roc.<feature>, sit.<id>, recovery.<id>, ksc.<name>).
export const SITUATIONS = [
  { id: 'SrfLanded', bit: 1 },
  { id: 'SrfSplashed', bit: 2 },
  { id: 'FlyingLow', bit: 4 },
  { id: 'FlyingHigh', bit: 8 },
  { id: 'InSpaceLow', bit: 16 },
  { id: 'InSpaceHigh', bit: 32 },
];

/** Haut de l'atmosphère en km (kittopia-dumps, atmosphereDepth) : limite entre le vol haut et l'espace bas. */
export const ATMOSPHERE_TOP = { Eve: 90, Kerbin: 70, Duna: 50, Jool: 200, Laythe: 50 };
/** Altitudes d'une situation en km : [bas, haut], null pour une borne absente ; null pour les situations au sol. */
export function altitudeBand(body, situation) {
  const top = ATMOSPHERE_TOP[body.name] ?? null, low = body.flyingAltitude / 1000, high = body.spaceAltitude / 1000;
  return { FlyingLow: [null, low], FlyingHigh: [low, top], InSpaceLow: [top, high], InSpaceHigh: [high, null] }[situation] ?? null;
}

export const STOCK = [
  { id: 'crewReport', cap: 5, sit: 63, biome: 7 },
  { id: 'evaReport', cap: 8, sit: 63, biome: 23 },
  { id: 'evaScience', cap: 25, sit: 49, biome: 0 },
  { id: 'surfaceSample', cap: 40, sit: 3, biome: 3 },
  { id: 'mysteryGoo', cap: 13, sit: 63, biome: 3 },
  { id: 'mobileMaterialsLab', cap: 32, sit: 63, biome: 3 },
  { id: 'temperatureScan', cap: 8, sit: 63, biome: 7 },
  { id: 'barometerScan', cap: 12, sit: 63, biome: 3 },
  { id: 'gravityScan', cap: 22, sit: 51, biome: 51 },
  { id: 'seismicScan', cap: 22, sit: 1, biome: 1 },
  { id: 'atmosphereAnalysis', cap: 24, sit: 13, biome: 13, atmosphere: true },
  { id: 'infraredTelescope', cap: 22, sit: 32, biome: 0 },
  { id: 'magnetometer', cap: 45, sit: 48, biome: 0 },
];

export const BREAKING_GROUND = 'Breaking Ground';

// Science déployée, comptée une fois par astre.
const DEPLOYED = [
  { id: 'deployedGooObservation', cap: 45 },
  { id: 'deployedSeismicSensor', cap: 80 },
  { id: 'deployedWeatherReport', cap: 60, atmosphere: true },
  { id: 'deployedIONCollector', cap: 100, noAtmosphere: true },
].map((e) => ({ ...e, sit: 1, biome: 0, mod: BREAKING_GROUND }));

// Éléments de surface analysés au bras robotisé.
const ROC = {
  Bop: { GravelPile: 45 },
  Dres: { Crater: 60, Meteorite: 45 },
  Duna: { Blueberries: 30, Dune: 60, Meteorite: 45, Stone: 30 },
  Ike: { DunaEjectaOnIke: 30 },
  Eeloo: { Berg: 60, BrownBoulder: 45, IceChunk: 30 },
  Eve: { BasaltFormation: 45, PancakeDome: 60, VolcanicRock: 30 },
  Gilly: { Ridgeline: 45 },
  Kerbin: { BaobabTree: 60, GiantQuartz: 45 },
  Laythe: { Boulder: 45, Geyser: 60, Stone: 30 },
  Minmus: { GreenSandstone: 30, OlivineFormation: 60 },
  Moho: { Stone: 30, WrinkleRidge: 60 },
  Mun: { Crater: 45, LargeCrater: 60, Stone: 30 },
  Pol: { YellowStones: 30 },
  Tylo: { Checkerboard: 60, DarkBoulder: 45, LightStone: 30 },
  Vall: { Cryovolcano: 60, IceChunk: 30, Stone: 45 },
};
export const rocBody = (id) =>
  Object.keys(ROC).find((b) => Object.keys(ROC[b]).some((n) => id === rocId(b, n)));
const rocId = (body, name) => `ROCScience_${name.startsWith('Duna') ? '' : body}${name}`;
export const SURFACE_FEATURES = Object.entries(ROC).flatMap(([body, names]) =>
  Object.entries(names).map(([n, cap]) => ({ id: rocId(body, n), feature: n, body, sit: 1, biome: 0, cap, mod: BREAKING_GROUND, roc: true })));

// SCANsat annonce un masque de 0 et gère lui-même sa situation : toujours « Espace haut », sans biome.
export const SCANSAT = 'SCANsat';
const SCAN_EXPERIMENTS = [
  { id: 'SCANsatAltimetryLoRes', cap: 10, halfWithoutTerrain: true },
  { id: 'SCANsatAltimetryHiRes', cap: 20, halfWithoutTerrain: true },
  { id: 'SCANsatBiomeAnomaly', cap: 15, halfWithoutTerrain: true },
  { id: 'SCANsatVisual', cap: 12 },
  { id: 'SCANsatResources', cap: 10 },
].map((e) => ({ ...e, sit: 32, biome: 0, mod: SCANSAT }));

// Récupération d'un vaisseau revenu d'une situation donnée : identifiant recovery@<astre><étape>.
export const RECOVERY = [
  { id: 'Flew', cap: 6 },
  { id: 'FlewBy', cap: 7.2 },
  { id: 'SubOrbited', cap: 12 },
  { id: 'Orbited', cap: 9.6 },
  { id: 'Surfaced', cap: 18 },
];

export const DEFAULT_EXPERIMENTS = [...STOCK, ...DEPLOYED, ...SURFACE_FEATURES, ...SCAN_EXPERIMENTS];

// Ce qu'il faut pour chaque expérience, par groupe : textes `kit.<groupe>`, `kitNote.<groupe>` et `need.<expérience>` dans src/locales/.
// Pièces relevées dans les fichiers de KSP 1.12.5, de Breaking Ground 1.7.1 et de SCANsat.
export const KITS = ['crew', 'eva', 'instrument', 'deploy', 'arm', 'satellite', 'other'];
const HANDS = { crewReport: 'crew', evaReport: 'eva', surfaceSample: 'eva', evaScience: 'eva' };
export const kitOf = (exp) => HANDS[exp.id] ?? (exp.roc ? 'arm' : exp.id.startsWith('deployed') ? 'deploy' : exp.mod === SCANSAT ? 'satellite' : STOCK.some((x) => x.id === exp.id) ? 'instrument' : 'other');

/** Expériences que permet chaque instrument (clés de locales/parts.js). Les bras d'analyse lisent les éléments de surface (`roc`). */
export const INSTRUMENTS = {
  sensorThermometer: ['temperatureScan'], sensorBarometer: ['barometerScan'], GooExperiment: ['mysteryGoo'], 'science.module': ['mobileMaterialsLab'], sensorAtmosphere: ['atmosphereAnalysis'],
  sensorGravimeter: ['gravityScan'], sensorAccelerometer: ['seismicScan'], InfraredTelescope: ['infraredTelescope'], Magnetometer: ['magnetometer'], evaScienceKit: ['evaScience'],
  DeployedGoExOb: ['deployedGooObservation'], DeployedIONExp: ['deployedIONCollector'], DeployedSeismicSensor: ['deployedSeismicSensor'], DeployedWeatherStn: ['deployedWeatherReport'],
  'SCANsat.Scanner': ['SCANsatAltimetryLoRes'], 'scansat-radar-poseidon-3b-1': ['SCANsatAltimetryLoRes'], 'scansat-radar-seasat-1': ['SCANsatAltimetryLoRes'],
  'SCANsat.Scanner2': ['SCANsatAltimetryHiRes'], 'scansat-sar-paz-1': ['SCANsatAltimetryHiRes'], 'scansat-sar-radarsat-2-1': ['SCANsatAltimetryHiRes'], 'scansat-sar-tandem-l-1': ['SCANsatAltimetryHiRes'],
  'SCANsat.Scanner24': ['SCANsatBiomeAnomaly'], 'scansat-multi-abi-1': ['SCANsatBiomeAnomaly'], 'scansat-multi-modis-1': ['SCANsatBiomeAnomaly'], 'scansat-multi-msi-1': ['SCANsatBiomeAnomaly'],
  'scansat-recon-ikonos-1': ['SCANsatVisual'], 'scansat-recon-kh11-1': ['SCANsatVisual'], 'scansat-recon-worldview-3-1': ['SCANsatVisual'],
  'scansat-resources-crism-1': ['SCANsatResources'], 'scansat-resources-hyperion-1': ['SCANsatResources'], 'scansat-resources-mise-1': ['SCANsatResources'],
};

// Mini-biomes du centre spatial (relevés « Posé » uniquement).
export const KSC = [
  'KSC', 'Administration', 'AstronautComplex', 'Crawlerway', 'FlagPole', 'LaunchPad', 'MissionControl',
  'Runway', 'R&D', 'R&DCentralBuilding', 'R&DCornerLab', 'R&DMainBuilding', 'R&DObservatory', 'R&DSideLab',
  'R&DSmallLab', 'R&DTanks', 'R&DWindTunnel', 'SPH', 'SPHMainBuilding', 'SPHRoundTank', 'SPHTanks',
  'SPHWaterTower', 'TrackingStation', 'TrackingStationHub', 'TrackingStationDishEast',
  'TrackingStationDishNorth', 'TrackingStationDishSouth', 'VAB', 'VABMainBuilding', 'VABPodMemorial',
  'VABRoundTank', 'VABSouthComplex', 'VABTanks', 'IslandAirfield', 'Baikerbanur', 'BaikerbanurLaunchpad',
].map((name) => ({ name }));
