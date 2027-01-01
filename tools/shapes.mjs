// Biome d'un point d'après les contours de public/data/biomes/<astre>.json (GeoJSON).
import { readFileSync } from 'node:fs';

const inRing = (ring, lon, lat) => ring.reduce((inside, [x1, y1], i) => {
  const [x2, y2] = ring[(i || ring.length) - 1];
  return y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1 ? !inside : inside;
}, false);

/** (lon, lat) vers le nom interne du biome, ou undefined. */
export function biomeFinder(body) {
  const { features } = JSON.parse(readFileSync(new URL(`../public/data/biomes/${body}.json`, import.meta.url)));
  return (lon, lat) => features.find(({ geometry: { type, coordinates } }) =>
    (type === 'Polygon' ? [coordinates] : coordinates).some((rings) => rings.reduce((inside, ring) => inside !== inRing(ring, lon, lat), false)))?.properties.name;
}
