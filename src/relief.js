// Cartes d'altitude et cartes visuelles, à la manière de SCANsat. Aucune dépendance au DOM.
// Données : public/data/maps/, produites par tools/build_maps.py.

/** Couche SCANsat des biomes, qui dévoile aussi la vue Biomes. */
export const BIOME_BIT = 8;
const ORE = 128 | 256;
/** Couches sans carte à dévoiler (ressources, anomalies) : seule leur couverture est montrée. */
const COVERAGE_ONLY = ORE | 16;
/** Zone où le minerai est scanné, violet de SCANsat. La teneur n'est pas dans la sauvegarde : le jeu la calcule d'après `GameSeed`, et la seule formule publique (Regolith, 2015) ignore le réglage `Dispersal` de KSP 1.12. */
export const ORE_COLOR = [138, 62, 204];
/** Image d'une couche SCANsat, en basse comme en haute résolution. */
export const pictureOf = (bit) => (bit & (1 | 2) ? 'height' : bit & (4 | 64) ? 'visual' : bit & ORE ? 'ore' : 'biomes');
/** Couche à voiler hors des zones scannées, ou 0. `revealed` : le joueur a choisi de dévoiler les biomes. */
export const maskOf = (bit, revealed) => (!revealed || bit & COVERAGE_ONLY ? bit : 0);

/** Visuel d'une zone pas encore scannée : assombri, pour que les zones scannées ressortent. Même calcul dans le shader de globe.js. */
export const dimmed = (c) => [0, 1, 2].map((k) => c[k] * 0.8 + [13, 33, 43][k] * 0.2);

const SEA = [38, 84, 122];
const STOPS = [[44, 98, 82], [122, 160, 98], [228, 210, 146], [190, 128, 80], [130, 86, 74], [246, 243, 239]];

/** Couleur d'une altitude, entre le bas (`low`) et le haut (`high`) de l'astre. */
export function heightColor(meters, { low, high }) {
  const x = Math.max(0, Math.min(1, (meters - low) / (high - low))) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x));
  return STOPS[i].map((c, k) => Math.round(c + (STOPS[i + 1][k] - c) * (x - i)));
}

/** Légende : la mer s'il y en a une, puis six altitudes arrondies à la centaine. */
export function heightSteps(scale, ocean) {
  const steps = STOPS.map((_, i) => Math.round((scale.low + ((scale.high - scale.low) * i) / (STOPS.length - 1)) / 100) * 100);
  return [...(ocean ? [{ sea: true, color: SEA }] : []), ...steps.map((meters, i) => ({ meters, color: STOPS[i], more: scale.clipped && i === STOPS.length - 1 }))];
}

/** Indice du pixel d'une carte { width, height } à une position. */
export const pixelAt = ({ width, height }, lon, lat) =>
  Math.min(height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * height))) * width + Math.min(width - 1, Math.max(0, Math.floor(((lon + 180) / 360) * width)));

/** Altitude en mètres, au pas de la carte ; null en mer. */
export function altitudeAt(relief, lon, lat) {
  const gray = relief.gray[pixelAt(relief, lon, lat)];
  return relief.ocean && !gray ? null : gray * relief.scale.step;
}

/** Carte d'altitude en couleurs, avec un ombrage : lumière venant du nord-ouest. */
export function paintRelief({ width, height, gray, scale, ocean }) {
  const data = new Uint8Array(width * height * 4), colors = Array.from({ length: 256 }, (_, g) => (ocean && !g ? SEA : heightColor(g * scale.step, scale)));
  const force = 9 / ((scale.high - scale.low) / scale.step);
  for (let y = 0, o = 0; y < height; y++) {
    const up = Math.max(0, y - 1) * width, down = Math.min(height - 1, y + 1) * width, row = y * width;
    // Près des pôles, un pas de longitude couvre moins de terrain : l'ombrage y serait trop fort.
    const across = Math.sin(((y + 0.5) / height) * Math.PI);
    for (let x = 0; x < width; x++, o += 4) {
      const east = gray[row + ((x + 1) % width)] - gray[row + ((x + width - 1) % width)], south = gray[down + x] - gray[up + x];
      const g = gray[row + x], light = ocean && !g ? 1 : 1 + Math.max(-0.4, Math.min(0.3, (east * across + south) * force));
      for (let k = 0; k < 3; k++) data[o + k] = Math.min(255, colors[g][k] * light);
      data[o + 3] = 255;
    }
  }
  return data;
}
