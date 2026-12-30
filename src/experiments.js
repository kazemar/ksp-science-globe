// Expériences du jeu de base et de Breaking Ground.
// Masques de ScienceDefs.cfg : 1 Posé, 2 Amerri, 4 Vol bas, 8 Vol haut, 16 Espace bas, 32 Espace haut.
// `sit` = situations possibles, `biome` = situations où le biome compte.
// Valeurs relevées dans les ScienceDefs.cfg de KSP 1.12.5 et de Breaking Ground 1.7.1.
// `mod` = origine affichée ; absent pour le jeu de base.
export const SITUATIONS = [
  { id: 'SrfLanded', bit: 1, label: 'Posé' },
  { id: 'SrfSplashed', bit: 2, label: 'Amerri' },
  { id: 'FlyingLow', bit: 4, label: 'Vol bas' },
  { id: 'FlyingHigh', bit: 8, label: 'Vol haut' },
  { id: 'InSpaceLow', bit: 16, label: 'Espace bas' },
  { id: 'InSpaceHigh', bit: 32, label: 'Espace haut' },
];

export const STOCK = [
  { id: 'crewReport', label: "Rapport d'équipage", cap: 5, sit: 63, biome: 7 },
  { id: 'evaReport', label: "Rapport d'EVA", cap: 8, sit: 63, biome: 23 },
  { id: 'evaScience', label: "Kit d'expériences EVA", cap: 25, sit: 49, biome: 0 },
  { id: 'surfaceSample', label: 'Échantillon de surface', cap: 40, sit: 3, biome: 3 },
  { id: 'mysteryGoo', label: 'Mystery Goo', cap: 13, sit: 63, biome: 3 },
  { id: 'mobileMaterialsLab', label: 'Baie de matériaux', cap: 32, sit: 63, biome: 3 },
  { id: 'temperatureScan', label: 'Thermomètre', cap: 8, sit: 63, biome: 7 },
  { id: 'barometerScan', label: 'Baromètre', cap: 12, sit: 63, biome: 3 },
  { id: 'gravityScan', label: 'Détecteur gravioli', cap: 22, sit: 51, biome: 51 },
  { id: 'seismicScan', label: 'Accéléromètre sismique', cap: 22, sit: 1, biome: 1 },
  { id: 'atmosphereAnalysis', label: "Analyse d'atmosphère", cap: 24, sit: 13, biome: 13, atmosphere: true },
  { id: 'infraredTelescope', label: 'Télescope infrarouge', cap: 22, sit: 32, biome: 0 },
  { id: 'magnetometer', label: 'Magnétomètre', cap: 45, sit: 48, biome: 0 },
];

export const BREAKING_GROUND = 'Breaking Ground';

// Science déployée, comptée une fois par astre.
const DEPLOYED = [
  { id: 'deployedGooObservation', cap: 45, label: 'Goo déployé' },
  { id: 'deployedSeismicSensor', cap: 80, label: 'Capteur sismique déployé' },
  { id: 'deployedWeatherReport', cap: 60, label: 'Station météo déployée', atmosphere: true },
  { id: 'deployedIONCollector', cap: 100, label: "Collecteur d'ions déployé", noAtmosphere: true },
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
const FR = {
  GravelPile: 'Tas de gravier', Crater: 'Cratère', Meteorite: 'Météorite', Blueberries: 'Myrtilles (sphérules)',
  Dune: 'Dune', Stone: 'Roche', DunaEjectaOnIke: 'Éjectas de Duna', Berg: 'Iceberg', BrownBoulder: 'Rocher brun',
  IceChunk: 'Bloc de glace', BasaltFormation: 'Formation basaltique', PancakeDome: 'Dôme volcanique plat',
  VolcanicRock: 'Roche volcanique', Ridgeline: 'Crête', BaobabTree: 'Baobab', GiantQuartz: 'Quartz géant',
  Boulder: 'Rocher', Geyser: 'Geyser', GreenSandstone: 'Grès vert', OlivineFormation: "Formation d'olivine",
  WrinkleRidge: 'Ride tectonique', LargeCrater: 'Grand cratère', YellowStones: 'Pierres jaunes',
  Checkerboard: 'Damier', DarkBoulder: 'Rocher sombre', LightStone: 'Roche claire', Cryovolcano: 'Cryovolcan',
};
export const rocBody = (id) =>
  Object.keys(ROC).find((b) => Object.keys(ROC[b]).some((n) => id === rocId(b, n)));
const rocId = (body, name) => `ROCScience_${name.startsWith('Duna') ? '' : body}${name}`;
export const SURFACE_FEATURES = Object.entries(ROC).flatMap(([body, names]) =>
  Object.entries(names).map(([n, cap]) => ({ id: rocId(body, n), label: FR[n], body, sit: 1, biome: 0, cap, mod: BREAKING_GROUND, roc: true })));

// SCANsat annonce un masque de 0 et gère lui-même sa situation : toujours « Espace haut », sans biome.
export const SCANSAT = 'SCANsat';
const SCAN_EXPERIMENTS = [
  { id: 'SCANsatAltimetryLoRes', label: 'Altimétrie radar', cap: 10, halfWithoutTerrain: true },
  { id: 'SCANsatAltimetryHiRes', label: 'Altimétrie SAR', cap: 20, halfWithoutTerrain: true },
  { id: 'SCANsatBiomeAnomaly', label: 'Biomes et anomalies', cap: 15, halfWithoutTerrain: true },
  { id: 'SCANsatVisual', label: 'Imagerie visuelle', cap: 12 },
  { id: 'SCANsatResources', label: 'Ressources', cap: 10 },
].map((e) => ({ ...e, sit: 32, biome: 0, mod: SCANSAT }));

// Récupération d'un vaisseau revenu d'une situation donnée : identifiant recovery@<astre><étape>.
export const RECOVERY = [
  { id: 'Flew', label: 'Vol atmosphérique', cap: 6 },
  { id: 'FlewBy', label: 'Survol', cap: 7.2 },
  { id: 'SubOrbited', label: 'Trajectoire suborbitale', cap: 12 },
  { id: 'Orbited', label: 'Orbite', cap: 9.6 },
  { id: 'Surfaced', label: 'Surface', cap: 18 },
];

export const DEFAULT_EXPERIMENTS = [...STOCK, ...DEPLOYED, ...SURFACE_FEATURES, ...SCAN_EXPERIMENTS];

// Mini-biomes du centre spatial (relevés « Posé » uniquement).
export const KSC = [
  ['KSC', 'KSC (terrain)'], ['Administration', 'Administration'], ['AstronautComplex', 'Complexe des astronautes'],
  ['Crawlerway', 'Crawlerway'], ['FlagPole', 'Mât du drapeau'], ['LaunchPad', 'Pas de tir'],
  ['MissionControl', 'Centre de contrôle'], ['Runway', 'Piste'],
  ['R&D', 'R&D'], ['R&DCentralBuilding', 'R&D, bâtiment central'], ['R&DCornerLab', "R&D, labo d'angle"],
  ['R&DMainBuilding', 'R&D, bâtiment principal'], ['R&DObservatory', 'R&D, observatoire'], ['R&DSideLab', 'R&D, labo latéral'],
  ['R&DSmallLab', 'R&D, petit labo'], ['R&DTanks', 'R&D, réservoirs'], ['R&DWindTunnel', 'R&D, soufflerie'],
  ['SPH', 'SPH'], ['SPHMainBuilding', 'SPH, bâtiment principal'], ['SPHRoundTank', 'SPH, réservoir rond'],
  ['SPHTanks', 'SPH, réservoirs'], ['SPHWaterTower', "SPH, château d'eau"],
  ['TrackingStation', 'Station de suivi'], ['TrackingStationHub', 'Station de suivi, centre'],
  ['TrackingStationDishEast', 'Station de suivi, antenne est'], ['TrackingStationDishNorth', 'Station de suivi, antenne nord'],
  ['TrackingStationDishSouth', 'Station de suivi, antenne sud'],
  ['VAB', 'VAB'], ['VABMainBuilding', 'VAB, bâtiment principal'], ['VABPodMemorial', 'VAB, mémorial de la capsule'],
  ['VABRoundTank', 'VAB, réservoir rond'], ['VABSouthComplex', 'VAB, complexe sud'], ['VABTanks', 'VAB, réservoirs'],
  ['IslandAirfield', "Aérodrome de l'île"], ['Baikerbanur', 'Baikerbanur'], ['BaikerbanurLaunchpad', 'Baikerbanur, pas de tir'],
].map(([name, display]) => ({ name, display }));
