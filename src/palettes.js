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
