// Jeux de couleurs de la vue « Avancement ». Clair = rien de fait, foncé = terminé.
// `stops` : couleurs de la première à la dernière tranche ; les tranches intermédiaires en sont déduites.
export const PALETTES = [
  { id: 'gray', label: 'Niveaux de gris', stops: [[244, 244, 242], [85, 85, 85]] },
  { id: 'red', label: 'Niveaux de rouge', stops: [[252, 232, 225], [176, 36, 28]], outline: 0x1fa3c8 },
  { id: 'green', label: 'Niveaux de vert', stops: [[232, 244, 228], [27, 115, 56]] },
  // Du jaune au bleu, avec une luminosité toujours décroissante : lisible en protanopie, deutéranopie et tritanopie.
  { id: 'colorblind', label: 'Colorblind friendly', stops: [[255, 241, 168], [150, 170, 184], [27, 88, 165]] },
  { id: 'patterns', label: 'Motifs', stops: [[245, 246, 241], [23, 41, 47]], patterns: true },
];
export const paletteById = (id) => PALETTES.find((p) => p.id === id) ?? PALETTES.find((p) => p.id === 'green');

/** Couleur d'une position entre 0 (premier arrêt) et 1 (dernier). */
export function shade(palette, ratio) {
  const t = Math.min(1, Math.max(0, ratio)) * (palette.stops.length - 1);
  const i = Math.min(palette.stops.length - 2, Math.floor(t));
  return palette.stops[i].map((c, k) => Math.round(c + (palette.stops[i + 1][k] - c) * (t - i)));
}

/** Tranches communes à tous les jeux de couleurs et aux motifs. */
export const CLASSES = ['0 %', '1 à 24 %', '25 à 49 %', '50 à 74 %', '75 à 99 %', '100 %'];
export const classColor = (palette, level) => shade(palette, level / (CLASSES.length - 1));
/** Tranche de 0 à 5. La première veut dire « rien de fait », la dernière « tout est fait ».
 *  Motifs : vide, points, gros points, rayures, quadrillage, plein. */
export function classOf(ratio) {
  if (ratio <= 0) return 0;
  return ratio >= 1 ? 5 : 1 + Math.min(3, Math.floor(ratio * 4));
}

/** Encre ou papier à la position (x, y), le motif se répétant toutes les unités. Même dessin que dans globe.js. */
export function hasInk(level, x, y) {
  const fx = x - Math.floor(x) - 0.5, fy = y - Math.floor(y) - 0.5;
  const diagonal = (v) => Math.abs(v - Math.floor(v) - 0.5) < 0.19;
  if (level === 1) return Math.hypot(fx, fy) < 0.17;
  if (level === 2) return Math.hypot(fx, fy) < 0.34;
  if (level === 3) return diagonal(x + y);
  if (level === 4) return diagonal(x + y) || diagonal(x - y);
  return level === 5;
}
