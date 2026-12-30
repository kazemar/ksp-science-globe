// Projections de la carte plane, reprises de SCANsat (SCANmap.cs, projectLongitude et unprojectLongitude).
// Position dans le cadre : x vers l'est et y vers le nord, de -1 à 1 ; `aspect` = largeur / hauteur du cadre. Est positif.
const RAD = Math.PI / 180;
const DISC = 1.2; // centre des deux disques polaires, en rayons ; le demi-cadre fait 2,2 rayons

export const PROJECTIONS = [
  { id: 'rectangular', aspect: 2, forward: (lon, lat) => [lon / 180, lat / 90], inverse: (x, y) => [x * 180, y * 90] },
  {
    id: 'kavrayskiy', aspect: Math.sqrt(3),
    forward: (lon, lat) => [(lon / 180) * squeeze(lat), lat / 90],
    inverse(x, y) {
      const lon = (x * 180) / squeeze(y * 90);
      return Math.abs(lon) <= 180 ? [lon, y * 90] : null;
    },
  },
  {
    // Deux vues orthographiques, sud à gauche et nord à droite.
    id: 'polar', aspect: 2.2,
    forward(lon, lat, south = lat < 0) {
      const r = Math.cos(lat * RAD), side = south ? -1 : 1;
      return [(side * DISC + r * Math.sin(lon * RAD)) / 2.2, -side * r * Math.cos(lon * RAD)];
    },
    inverse(x, y) {
      const side = x < 0 ? -1 : 1, dx = x * 2.2 - side * DISC, r = Math.hypot(dx, y);
      return r <= 1 ? [Math.atan2(dx, -side * y) / RAD, (side * Math.acos(r)) / RAD] : null;
    },
  },
];
function squeeze(lat) { return Math.sqrt(1 - 3 * (lat / 180) ** 2); }

/** Quadrillage tous les 30 degrés et contour, en lignes brisées dans le cadre. */
export function gridLines(projection) {
  const lines = [], steps = Array.from({ length: 121 }, (_, i) => i / 120);
  const halves = projection.id === 'polar' ? [true, false] : [undefined];
  for (const south of halves) {
    const [from, to] = south === undefined ? [-90, 90] : south ? [-90, 0] : [0, 90];
    const at = (lon, lat) => projection.forward(lon, lat, south);
    for (let lon = -180; lon <= 180; lon += 30) lines.push({ edge: south === undefined && Math.abs(lon) === 180, points: steps.map((k) => at(lon, from + (to - from) * k)) });
    for (let lat = from; lat <= to; lat += 30) lines.push({ edge: south === undefined ? Math.abs(lat) === 90 : lat === 0, points: steps.map((k) => at(-180 + 360 * k, lat)) });
  }
  return lines;
}

/** Barre d'échelle la plus longue qui tienne dans `max`, en 1, 2 ou 5 x 10^n km : { km, length, at }.
 *  Aucune projection ne garde les distances partout : la barre est juste à l'équateur (est-ouest), ou au pôle en vue polaire.
 *  `radius` en km ; `width` (cadre), `max` et `length` dans la même unité. */
export function scaleBar(projection, radius, width, max) {
  const polar = projection.id === 'polar', perUnit = ((polar ? 4.4 : 2 * Math.PI) * radius) / width; // cadre polaire : 4,4 rayons
  const room = perUnit * max, power = 10 ** Math.floor(Math.log10(room));
  const km = [5, 2, 1].find((n) => n * power <= room) * power;
  return { km, length: km / perUnit, at: polar ? 'pole' : 'equator' };
}
/** Flèches du nord : { x, y, angle }, position dans le cadre et angle en radians depuis le haut de la page, sens horaire.
 *  En vue polaire, le nord change avec la longitude : une flèche par disque, dans un coin, juste pour le méridien voisin.
 *  Sinon le nord est en haut : liste vide, la page place sa flèche en marge. */
export function polarNorths(projection) {
  if (projection.id !== 'polar') return [];
  const d = 1.22 * Math.SQRT1_2;
  return [{ x: (-DISC - d) / 2.2, y: -d, angle: (-3 * Math.PI) / 4 }, { x: (DISC + d) / 2.2, y: -d, angle: -Math.PI / 4 }];
}
