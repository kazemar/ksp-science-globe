// Bases de Kerbin. Positions en degrés, est et nord positifs, d'après le wiki de KSP ; Cove : MechJeb (LandingSites.cfg).
// Aucune dépendance au DOM. Les noms propres restent ceux du jeu ; `key` renvoie à un texte traduit.
// `hidden` : base que le joueur doit trouver dans le jeu (1.12), donc un spoiler. `dlc` : extension nécessaire.
// L'ordre est celui des étiquettes : en cas de chevauchement, la première l'emporte.
export const SITES = [
  { id: 'KSC', name: 'KSC', lon: -74.575, lat: -0.1025 },
  { id: 'IslandAirfield', key: 'ksc.IslandAirfield', lon: -71.91, lat: -1.541 },
  { id: 'Baikerbanur', name: 'Baikerbanur', lon: -146.467, lat: 20.667 },
  { id: 'Dessert', name: 'Dessert', lon: -143.95, lat: -6.56, dlc: 'Making History' }, // pas de tir et aérodrome, à 1 km l'un de l'autre
  { id: 'Woomerang', name: 'Woomerang', lon: 136.11, lat: 45.29, dlc: 'Making History' },
  { id: 'Cove', name: 'Cove', lon: -72.2, lat: 3.7, hidden: true },
  { id: 'Crater', name: 'Crater', lon: -179.698, lat: 8.386, hidden: true },
  { id: 'GlacierLake', name: 'Glacier Lake', lon: 84.247, lat: 73.562, hidden: true },
  { id: 'MahiMahi', name: 'Mahi Mahi', lon: -120.75, lat: -49.8, hidden: true },
];
/** Bases qui ne dévoilent rien. Baikerbanur l'est aussi tant qu'aucun relevé n'y est commencé (`veiled`, voir model.js). */
export const knownSites = (spoilers, veiled) => SITES.filter((s) => spoilers || (!s.hidden && !veiled.has(`Kerbin@${s.id}`)));
/** `choices` : { id: vrai ou faux } pour les bases que le joueur a cochées ou décochées. */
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
