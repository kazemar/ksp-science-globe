// Orbites des véhicules dans le repère de l'astre : plan, sens et position au moment de la sauvegarde. Aucune dépendance au DOM.
const RAD = Math.PI / 180, TURN = 2 * Math.PI;
const mod = (x, n) => ((x % n) + n) % n;

/** Anomalie vraie, en degrés depuis le périastre, pour une anomalie moyenne en radians (équation de Kepler). */
export function trueAnomaly(mean, ecc) {
  const m = mod(mean, TURN);
  // La solution est entre m - ecc et m + ecc : la dichotomie converge aussi pour une orbite très allongée, pas toujours la méthode de Newton.
  let [low, high] = [m - ecc, m + ecc];
  for (let i = 0; i < 40; i++) { const e = (low + high) / 2; if (e - ecc * Math.sin(e) < m) low = e; else high = e; }
  const e = (low + high) / 2;
  return mod((2 * Math.atan2(Math.sqrt(1 + ecc) * Math.sin(e / 2), Math.sqrt(1 - ecc) * Math.cos(e / 2))) / RAD, 360);
}

/** Orientation de l'orbite par rapport au sol, en degrés : { node, inc, lpe, now }, `node` étant la longitude survolée en montant vers le nord et `now` l'anomalie vraie du véhicule.
 *  `time` : date de la sauvegarde, en secondes. Données absentes (partie lue par une ancienne version) : orbite orientée d'après `rank`, pour ne pas les superposer. */
export function courseOf({ sma, ecc, inc = 0, turn }, { gravity, rotation }, time, rank = 0) {
  if (!turn || !Number.isFinite(time)) return { node: mod(rank * 137.5, 360), inc, lpe: 0, now: mod(60 + rank * 80, 360) };
  const ground = rotation.start + 360 * mod(time / rotation.period, 1);
  return { node: mod(turn.lan - ground, 360), inc, lpe: turn.lpe, now: trueAnomaly(turn.mean + Math.sqrt(gravity / sma ** 3) * (time - turn.epoch), ecc) };
}

/** Point de l'astre survolé à cette anomalie vraie : { lon, lat }. */
export function groundAt({ node, inc, lpe }, anomaly) {
  const u = (lpe + anomaly) * RAD, i = inc * RAD;
  const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(i) * Math.sin(u)))) / RAD;
  return { lon: mod(node + Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) / RAD + 180, 360) - 180, lat };
}

/** Point { lon, lat } à r rayons du centre, en coordonnées du globe (celles de `toVector` dans globe.js). */
export const pointAt = ({ lon, lat }, r) => [r * Math.cos(lat * RAD) * Math.cos(lon * RAD), r * Math.sin(lat * RAD), -r * Math.cos(lat * RAD) * Math.sin(lon * RAD)];

/** Projection à plat vue d'au-dessus de ce point : [x, y, z], y vers le bas et z vers l'œil. À la différence de la caméra, elle garde les altitudes à l'échelle des anneaux. */
export function viewFrom(lon, lat) {
  const [cl, sl, cp, sp] = [Math.cos(lon * RAD), Math.sin(lon * RAD), Math.cos(lat * RAD), Math.sin(lat * RAD)];
  return ([x, y, z]) => { const out = x * cl - z * sl; return [-x * sl - z * cl, out * sp - y * cp, out * cp + y * sp]; };
}

/** Caché par le globe ? */
export const isBehind = ([x, y, z]) => z < 0 && Math.hypot(x, y) < 1;

/** Parties visibles d'une ligne projetée : suites de points, arrêtées juste au bord du globe. */
export function visibleRuns(points) {
  const runs = [];
  let run = null;
  points.forEach((p, i) => {
    const hidden = isBehind(p), before = points[i - 1];
    if (before && hidden !== isBehind(before)) {
      let [seen, lost] = hidden ? [before, p] : [p, before];
      for (let k = 0; k < 8; k++) { const half = seen.map((v, j) => (v + lost[j]) / 2); if (isBehind(half)) lost = half; else seen = half; }
      if (hidden) { run.push(seen); run = null; } else runs.push((run = [seen]));
    }
    if (!hidden) { if (!run) runs.push((run = [])); run.push(p); }
  });
  return runs;
}

/** Point du sol sous un point de l'espace : [lon, lat]. */
export const groundOf = ([x, y, z]) => [Math.atan2(-z, x) / RAD, Math.asin(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) / RAD];
/** Trace au sol coupée au bord de la carte, à 180° : suites de points [lon, lat]. */
export function trackRuns(points) {
  const runs = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    const [[a, from], [b, to]] = [points[i - 1], points[i]];
    if (Math.abs(b - a) > 180) {
      const edge = Math.sign(a) * 180, next = b + Math.sign(a) * 360, lat = from + ((to - from) * (edge - a)) / (next - a || 1);
      runs.at(-1).push([edge, lat]);
      runs.push([[-edge, lat]]);
    }
    runs.at(-1).push(points[i]);
  }
  return runs;
}
