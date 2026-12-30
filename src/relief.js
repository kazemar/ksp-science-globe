// Cartes d'altitude et cartes visuelles, à la manière de SCANsat. Aucune dépendance au DOM.
// Données : public/data/maps/, produites par tools/build_maps.py.

/** Couches SCANsat qui dévoilent chaque vue : basse ou haute résolution pour l'altitude et le visuel. */
export const VIEW_BITS = { biomes: 8, height: 1 | 2, visual: 4 | 64 };
/** Vue qui montre une couche SCANsat ; les biomes pour les ressources et les anomalies, comme dans l'ancienne vue Cartographie. */
export const viewOfLayer = (bit) => Object.keys(VIEW_BITS).find((view) => VIEW_BITS[view] & bit) ?? 'biomes';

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
