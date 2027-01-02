// Jeux de couleurs de la vue « Avancement ». Clair = rien de fait, foncé = terminé.
// `stops` : couleurs de la première à la dernière tranche ; les tranches intermédiaires en sont déduites.
// Noms affichés : palette.<id> dans src/locales/.
/** Fond et encre des motifs. */
export const BLANK = [255, 255, 255], INK = [0, 0, 0];
export const PALETTES = [
  { id: 'gray', stops: [[244, 244, 242], [85, 85, 85]] },
  { id: 'red', stops: [[252, 232, 225], [176, 36, 28]], outline: 0x1fa3c8 },
  { id: 'green', stops: [[232, 244, 228], [27, 115, 56]] },
  // Du jaune au bleu, avec une luminosité toujours décroissante : lisible en protanopie, deutéranopie et tritanopie.
  { id: 'colorblind', stops: [[255, 241, 168], [150, 170, 184], [27, 88, 165]] },
  { id: 'patterns', stops: [BLANK, INK], patterns: true },
];
export const paletteById = (id, custom = []) => [...PALETTES, ...custom].find((p) => p.id === id) ?? PALETTES.find((p) => p.id === 'green');

/** Couleur d'une position entre 0 (premier arrêt) et 1 (dernier). */
export function shade(palette, ratio) {
  const t = Math.min(1, Math.max(0, ratio)) * (palette.stops.length - 1);
  const i = Math.min(palette.stops.length - 2, Math.floor(t));
  return palette.stops[i].map((c, k) => Math.round(c + (palette.stops[i + 1][k] - c) * (t - i)));
}

/** Tranches communes à tous les jeux de couleurs et aux motifs. */
export const CLASSES = [[0], [1, 24], [25, 49], [50, 74], [75, 99], [100]]; // en %
export const classColor = (palette, level) => shade(palette, level / (CLASSES.length - 1));
/** Tranche de 0 à 5. La première veut dire « rien de fait », la dernière « tout est fait ».
 *  Motifs : blanc, points légers, points plus denses, rayures ///, croisillons, noir. */
export function classOf(ratio) {
  if (ratio <= 0) return 0;
  return ratio >= 1 ? 5 : 1 + Math.min(3, Math.floor(ratio * 4));
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Vrai si les six tranches vont toujours du clair au foncé : faux pour un jeu divergent ou qualitatif. */
export const isSequential = (palette) => CLASSES.every((_, i) => !i || luminance(classColor(palette, i)) < luminance(classColor(palette, i - 1)));

/** Couleurs proposées pour les trajectoires, toutes claires : elles se lisent sur les bandes bleues des altitudes. Ni blanc, réservé aux situations, ni orange, réservé aux relevés survolés. Noms : orbitColor.<id>. */
export const ORBIT_COLORS = { yellow: [255, 216, 74], violet: [199, 155, 255], pink: [255, 127, 209], cyan: [79, 230, 245], lime: [166, 240, 74] };
const linear = (c) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const times = (matrix, v) => matrix.map((row) => row.reduce((sum, k, i) => sum + k * v[i], 0));
/** Vision ordinaire, protanopie et deutéranopie (Machado, 2009), en RVB linéaire. */
const SIGHTS = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
];
/** Espace OKLab, où la distance entre deux couleurs suit ce que l'œil perçoit. */
const oklab = (rgb) => times([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]],
  times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb).map((v) => Math.cbrt(Math.max(0, v))));
/** Écart entre une couleur et la tranche du jeu qui lui ressemble le plus, pour la vision qui les distingue le moins. */
const contrast = (color, palette) => Math.min(...SIGHTS.flatMap((sight) => {
  const seen = (c) => oklab(times(sight, linear(c))), a = seen(color);
  return CLASSES.map((_, i) => Math.hypot(...seen(classColor(palette, i)).map((v, k) => v - a[k])));
}));
/** Couleur de trajectoire qui va avec ce jeu : jaune s'il s'en détache assez, sinon celle qui s'en détache le mieux. */
export function orbitColorFor(palette) {
  const ids = Object.keys(ORBIT_COLORS), score = Object.fromEntries(ids.map((id) => [id, contrast(ORBIT_COLORS[id], palette)]));
  return score.yellow >= 0.12 ? 'yellow' : ids.reduce((best, id) => (score[id] > score[best] ? id : best));
}

/** Cases et barres, dans le même sens que la légende. `light` : la case faite est trop claire pour une coche blanche, et se confondrait avec celle cochée à la main, blanche. */
export function boxColors(palette, reversed) {
  const at = (ratio) => shade(palette, reversed ? 1 - ratio : ratio), done = at(1);
  const [r, g, b] = linear(done), contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05); // avec le blanc, selon WCAG
  return { done, part: at(palette.patterns && !reversed ? 0.3 : 0.4), light: contrast < 3 };
}

export const isGpl = (text) => /^\s*GIMP Palette/.test(text);
/** Palette GIMP (.gpl), le format d'export de ColorBrewer, vers { id, name, stops }. Avec six couleurs, chaque tranche
 *  reçoit la sienne ; sinon les tranches sont interpolées. */
export function parseGpl(text) {
  const stops = [];
  let name = '';
  for (const line of text.split(/\r?\n/)) {
    name ||= line.match(/^Name:\s*(.+?)\s*$/)?.[1] ?? '';
    const color = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s|$)/)?.slice(1).map(Number);
    if (color?.every((c) => c <= 255)) stops.push(color);
  }
  if (stops.length < 3) throw Object.assign(new Error('Cette palette contient moins de 3 couleurs.'), { key: 'errPalette' });
  if (luminance(stops[0]) < luminance(stops.at(-1))) stops.reverse(); // clair = rien de fait
  name = name.replace(/^CB_(seq|div|qual)_/, '').replace(/_/g, ' ') || 'GPL';
  // Contour de sélection : bleu quand la palette est trop proche de l'orange habituel.
  const [r, , b] = shade({ stops }, 0.6);
  return { id: `gpl:${name}`, name, stops, ...(r - b > 60 && { outline: 0x1fa3c8 }) };
}

/** Tranche dont on prend la couleur ou le motif : la même, ou son opposée quand l'affichage est inversé. */
export const shownClass = (level, reversed) => (reversed ? CLASSES.length - 1 - level : level);

/** Encre ou papier à la position (x, y), le motif se répétant toutes les unités. Même dessin que dans globe.js. */
export function hasInk(level, x, y) {
  const fx = x - Math.floor(x) - 0.5, fy = y - Math.floor(y) - 0.5;
  const diagonal = (v) => Math.abs(v - Math.floor(v) - 0.5) < 0.19;
  if (level === 1) return Math.hypot(fx, fy) < 0.17;
  if (level === 2) return Math.hypot(Math.abs(fx) - 0.25, Math.abs(fy) - 0.25) < 0.135; // quatre points au lieu d'un
  if (level === 3) return diagonal(x + y);
  if (level === 4) return diagonal(x + y) || diagonal(x - y);
  return level === 5;
}
