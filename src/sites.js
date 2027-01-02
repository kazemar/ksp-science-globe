// Bases de Kerbin et sites cachés (easter eggs) des autres astres. Positions en degrés, est et nord positifs, d'après le
// wiki de KSP ; Cove : MechJeb (LandingSites.cfg). Aucune dépendance au DOM.
// Les noms propres restent ceux du jeu ; `key` renvoie à un texte traduit, suivi du numéro `n`.
// `hidden` : à trouver dans le jeu, donc un spoiler. `dlc` : extension nécessaire.
// Absents, car placés au hasard dans chaque partie : les monolithes verts.
// L'ordre est celui des étiquettes : en cas de chevauchement, la première l'emporte.
import { VEHICLES } from './sfs.js';

const KERBIN = [
  { id: 'KSC', key: 'site.ksc', lon: -74.575, lat: -0.1025 },
  { id: 'IslandAirfield', key: 'ksc.IslandAirfield', lon: -71.91, lat: -1.541 },
  { id: 'Baikerbanur', key: 'ksc.Baikerbanur', lon: -146.467, lat: 20.667 },
  { id: 'Dessert', name: 'Dessert', lon: -143.95, lat: -6.56, dlc: 'Making History' }, // pas de tir et aérodrome, à 1 km l'un de l'autre
  { id: 'Woomerang', name: 'Woomerang', lon: 136.11, lat: 45.29, dlc: 'Making History' },
  { id: 'Cove', name: 'Cove', lon: -72.2, lat: 3.7, hidden: true },
  { id: 'Crater', name: 'Crater', lon: -179.698, lat: 8.386, hidden: true },
  { id: 'GlacierLake', name: 'Glacier Lake', lon: 84.247, lat: 73.562, hidden: true },
  { id: 'MahiMahi', name: 'Mahi Mahi', lon: -120.75, lat: -49.8, hidden: true },
];
const HIDDEN = [
  { body: 'Moho', id: 'Moho.Mohole', name: 'Mohole', lon: 0, lat: 90 },
  { body: 'Mun', id: 'Mun.Arch1', key: 'site.arch', n: 1, lon: 39.196, lat: 12.451 },
  { body: 'Mun', id: 'Mun.Arch2', key: 'site.arch', n: 2, lon: -140.961, lat: -12.472 },
  { body: 'Mun', id: 'Mun.Arch3', key: 'site.arch', n: 3, lon: 81.531, lat: 2.463 },
  { body: 'Mun', id: 'Mun.Armstrong', key: 'site.armstrong', lon: 22.746, lat: 0.702 },
  { body: 'Mun', id: 'Mun.Saucer', key: 'site.saucer', lon: -68.139, lat: -70.957 },
  { body: 'Mun', id: 'Mun.Monolith1', key: 'site.monolith', n: 1, lon: 25.918, lat: -9.831 },
  { body: 'Mun', id: 'Mun.Monolith2', key: 'site.monolith', n: 2, lon: 9.142, lat: 57.66 },
  { body: 'Mun', id: 'Mun.Monolith3', key: 'site.monolith', n: 3, lon: 102.929, lat: -82.206 },
  { body: 'Minmus', id: 'Minmus.Monolith', key: 'site.monolith', lon: 60.046, lat: 23.777 },
  { body: 'Duna', id: 'Duna.Face', key: 'site.face', lon: -85.467, lat: 17.05 },
  { body: 'Duna', id: 'Duna.Pyramid', key: 'site.pyramid', lon: -160.883, lat: -66.05 },
  { body: 'Duna', id: 'Duna.Rover', key: 'site.rover', lon: -5.323, lat: -2.414 },
  { body: 'Duna', id: 'Duna.Camera', key: 'site.camera', lon: -28.81, lat: -30.342 },
  { body: 'Ike', id: 'Ike.Boulder', name: 'Magic Boulder', lon: 27.317, lat: -11.383 },
  { body: 'Dres', id: 'Dres.Car', key: 'site.car', lon: 64.143, lat: 1.955 },
  { body: 'Laythe', id: 'Laythe.Whale', key: 'site.whale', lon: -162.525, lat: 0.072 },
  { body: 'Vall', id: 'Vall.Vallhenge', name: 'Vallhenge', lon: 83.78, lat: -60.086 },
  { body: 'Tylo', id: 'Tylo.Cave', key: 'site.cave', lon: 174.001, lat: 40.199 },
  { body: 'Bop', id: 'Bop.Kraken', key: 'site.kraken', lon: 117.03, lat: 68.43 },
  { body: 'Eeloo', id: 'Eeloo.Snowman', key: 'site.snowman', lon: 110.592, lat: 25.997 },
];
export const SITES = [...KERBIN.map((s) => ({ body: 'Kerbin', ...s })), ...HIDDEN.map((s) => ({ ...s, hidden: true }))];
export const sitesOf = (body) => SITES.filter((s) => s.body === body);
/** Sites d'un astre qui ne dévoilent rien. Baikerbanur est un spoiler tant qu'aucun relevé n'y est commencé (`veiled`, voir model.js). */
export const knownSites = (body, spoilers, veiled) => sitesOf(body).filter((s) => spoilers || (!s.hidden && !veiled.has(s.id)));
const byType = (a, b) => VEHICLES.indexOf(a.type) - VEHICLES.indexOf(b.type) || a.name.localeCompare(b.name, undefined, { numeric: true });
const vesselsOf = (save, body, kind) => (save?.vessels ?? []).filter((v) => v.body === body && v.kind === kind).sort(byType);
/** Véhicules en orbite, avec les altitudes du périastre et de l'apoastre en km. */
export const orbitersOf = (save, { name, radius }) => vesselsOf(save, name, 'orbiting').map((v) => ({ ...v, low: (v.sma * (1 - v.ecc) - radius) / 1000, high: (v.sma * (1 + v.ecc) - radius) / 1000 }));
/** Drapeaux plantés, repères de navigation et véhicules posés de la partie. `id` : une seule case à cocher par sorte. */
export const marksOf = (save, body) => [...(save?.marks ?? []), ...vesselsOf(save, body, 'landed')].filter((m) => m.body === body).map((m) => ({ ...m, id: m.kind }));
/** Véhicule doté d'un instrument de science ; un laboratoire n'en est pas un. Sans liste de pièces (partie lue par une ancienne version), on ne sait pas : il reste affiché. */
export const hasInstrument = (v) => !v.gear || v.gear.some(({ part }) => part !== 'lab');
/** `choices` : { id: vrai ou faux } pour les sites que le joueur a cochés ou décochés. */
export const isShown = (site, choices) => choices?.[site.id] ?? true;

/** Place les étiquettes, à droite du point ou à gauche, sans chevauchement. `points` : [{ x, y, width }], positions des
 *  points et largeurs des textes. Renvoie pour chacun 1 (à droite), -1 (à gauche) ou 0 (pas de place). */
export function placeLabels(points, { gap, height, right = Infinity }) {
  const taken = points.map(({ x, y }, i) => ({ i, x0: x - gap * 0.7, x1: x + gap * 0.7, y0: y - gap * 0.7, y1: y + gap * 0.7 }));
  return points.map(({ x, y, width }, i) => {
    for (const side of [1, -1]) {
      const x0 = side > 0 ? x + gap : x - gap - width, box = { i, x0, x1: x0 + width, y0: y - height / 2, y1: y + height / 2 };
      if (box.x0 < 0 || box.x1 > right || taken.some((o) => o.i !== i && o.x0 < box.x1 && o.x1 > box.x0 && o.y0 < box.y1 && o.y1 > box.y0)) continue;
      taken.push(box);
      return side;
    }
    return 0;
  });
}
