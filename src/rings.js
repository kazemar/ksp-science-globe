// Anneaux d'avancement par altitude autour du globe. Unité : le rayon du globe ; l'épaisseur de l'atmosphère est exagérée.
// Chaque anneau est le bord extérieur de sa situation : la bande colorée va de l'anneau précédent, ou du globe, jusqu'à lui.
const NS = 'http://www.w3.org/2000/svg';
const AIR = { SrfLanded: 1.065, FlyingLow: 1.165, FlyingHigh: 1.27, InSpaceLow: 1.41, InSpaceHigh: 1.51 };
const AIRLESS = { SrfLanded: 1.065, InSpaceLow: 1.2, InSpaceHigh: 1.32 };
const OUTER = AIR.InSpaceHigh;
const SPAN = 150; // les anneaux vont de -150° à 150°, ouverts en bas
const RAD = Math.PI / 180;

const radii = (atmosphere) => (atmosphere ? AIR : AIRLESS);
function arc(r, from, to) {
  const at = (a) => `${(r * Math.sin(a * RAD)).toFixed(4)} ${(-r * Math.cos(a * RAD)).toFixed(4)}`;
  return `M${at(from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
}
function node(tag, attributes, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v);
  parent.append(n);
  return n;
}

/** levels : [{ id, ratio }], une entrée par altitude de l'astre ; `selected` : altitude choisie, ou null. */
export function drawRings(svg, { levels, atmosphere, selected }) {
  svg.replaceChildren();
  const group = node('g', { class: 'rings' }, svg), leaders = node('g', { class: 'leaders' }, svg);
  let inner = 1;
  for (const { id } of levels) {
    const r = radii(atmosphere)[id];
    node('circle', { r: (inner + r) / 2, class: id === selected ? 'band on' : selected ? 'band off' : 'band', 'data-sit': id, 'stroke-width': r - inner }, group);
    inner = r;
  }
  for (const { id, ratio } of levels) {
    const r = radii(atmosphere)[id], ring = node('g', { 'data-sit': id, class: id === selected ? 'on' : '' }, group);
    const whole = arc(r, -SPAN, SPAN);
    if (id === selected) for (const width of [16, 11, 8]) node('path', { d: whole, class: 'halo', 'stroke-width': width }, ring);
    node('path', { d: whole, class: 'track' }, ring);
    if (ratio > 0) for (const part of ['edge', 'gauge']) node('path', { d: arc(r, -SPAN, -SPAN + 2 * SPAN * Math.min(1, ratio)), class: part }, ring);
    node('path', { 'data-sit': id }, leaders);
    node('circle', { 'data-sit': id, r: 5.5 }, leaders);
  }
}

/** Suit le globe : { x, y, r } en pixels, `room` la demi-place libre autour. `labels` : boutons à relier aux anneaux, ou [] s'ils sont rangés ailleurs. */
export function placeRings(svg, { x, y, r }, room, atmosphere, labels) {
  const [group, leaders] = svg.children;
  if (!group) return;
  group.setAttribute('transform', `translate(${x} ${y}) scale(${r})`);
  // Globe agrandi : les anneaux sortiraient de l'écran, ils s'effacent.
  svg.style.opacity = Math.max(0, Math.min(1, (1.6 - (r * OUTER) / room) / 0.5));
  const outer = Math.min(r * OUTER, room * 0.95), step = Math.max(66, outer * 0.22, ...[...labels].map((label) => label.offsetHeight + 2)); // un nom long prend deux lignes
  const top = Math.min(-0.78 * outer, (-step * (labels.length - 1)) / 2); // liste serrée : centrée sur le globe
  leaders.style.display = labels.length ? '' : 'none';
  // Du plus haut (anneau extérieur) au sol.
  [...labels].reverse().forEach((label, i) => {
    const id = label.dataset.sit, dy = top + i * step, ring = radii(atmosphere)[id] * r;
    // Le point reste sur son anneau : trait oblique si l'étiquette est plus haute ou plus basse que lui.
    const at = Math.max(-0.95 * ring, Math.min(0.95 * ring, dy)), from = x + Math.sqrt(Math.max(0, ring * ring - at * at)), to = x + outer + 22;
    label.style.transform = `translate(${to}px, ${y + dy}px) translateY(-50%)`;
    if (!ring) return; // « Tout », sans anneau
    leaders.querySelector(`path[data-sit=${id}]`).setAttribute('d', `M${from} ${y + at}L${to} ${y + dy}`);
    const dot = leaders.querySelector(`circle[data-sit=${id}]`);
    dot.setAttribute('cx', from);
    dot.setAttribute('cy', y + at);
  });
}

/** Distance au centre du globe, en rayons, d'une altitude en km : même échelle que les anneaux, où chaque situation occupe sa bande. `bounds` : limites en km, du sol à l'espace haut. */
export function orbitRadius(km, { atmosphere, flying, top, space }) {
  const ring = radii(atmosphere), low = [[0, ring.SrfLanded], ...(atmosphere ? [[flying, ring.FlyingLow], [top, ring.FlyingHigh]] : []), [space, ring.InSpaceLow]];
  const i = low.findIndex(([at]) => km < at);
  if (i === 0) return low[0][1];
  if (i < 0) return low.at(-1)[1] + 0.85 * (ring.InSpaceHigh - ring.InSpaceLow) * (1 - (space / km) ** 2); // sans limite haute : la distance s'écrase vers l'extérieur
  const [[a, from], [b, to]] = [low[i - 1], low[i]];
  return from + ((km - a) / (b - a)) * (to - from);
}
/** Orbites dessinées de façon générique : altitudes à l'échelle des anneaux, ni inclinaison ni position réelle.
 *  crafts : [{ low, high, sma, ecc, icon, off }] ; rend, pour chacune, son groupe, à placer par placeOrbits. */
export function drawOrbits(svg, crafts, bounds, radius) {
  svg.replaceChildren();
  // Véhicules répartis à gauche du globe, loin des noms d'altitudes ; plus largement s'ils sont nombreux.
  const span = Math.min(330, Math.max(90, (crafts.length - 1) * 24));
  return crafts.map((craft, i) => {
    const where = crafts.length > 1 ? 250 - span / 2 + (span * i) / (crafts.length - 1) : 250, near = where + 90; // périastre à un quart de tour du véhicule
    const at = (angle) => {
      const km = ((craft.sma * (1 - craft.ecc ** 2)) / (1 + craft.ecc * Math.cos((angle - near) * RAD)) - radius) / 1000, r = orbitRadius(km, bounds);
      return [r * Math.sin(angle * RAD), -r * Math.cos(angle * RAD)];
    };
    const group = node('g', { class: craft.off ? 'craft off' : 'craft' }, svg);
    node('path', { class: 'orbit', d: `M${Array.from({ length: 120 }, (_, k) => at(k * 3).map((x) => x.toFixed(4)).join(' ')).join('L')}Z` }, group);
    const badge = node('g', { class: 'badge', 'data-at': at(where).join(' ') }, group);
    node('circle', { r: 11 }, badge);
    node('path', { d: craft.icon, transform: 'translate(-7.2 -7.2) scale(.6)' }, badge);
    return group;
  });
}
/** Schéma d'une orbite vue de côté : équateur à plat, orbite penchée de `inc` degrés ; la flèche, sur la moitié avant, donne le sens de parcours. */
export function drawTilt(svg, inc) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', '-56 -48 112 96');
  const turn = { transform: `rotate(${-inc})` };
  node('path', { class: 'behind', d: 'M-44 0A44 9 0 0 1 44 0', ...turn }, svg);
  node('path', { class: 'axis', d: 'M0 -26V26' }, svg);
  node('circle', { class: 'ball', r: 18 }, svg);
  node('path', { class: 'equator', d: 'M-54 0H54' }, svg);
  const end = inc * RAD;
  if (inc >= 3) node('path', { class: 'angle', d: `M31 0A31 31 0 0 0 ${(31 * Math.cos(end)).toFixed(2)} ${(-31 * Math.sin(end)).toFixed(2)}` }, svg);
  const front = node('g', { class: 'front', ...turn }, svg);
  node('path', { d: 'M-44 0A44 9 0 0 0 44 0' }, front);
  node('path', { d: 'M-3 4.500L3 9L-3 13.500' }, front);
}
/** Les orbites suivent le globe, et s'effacent avec les anneaux quand il est agrandi. */
export function placeOrbits(svg, { x, y, r }, room) {
  const seen = Math.max(0, Math.min(1, (1.6 - (r * OUTER) / room) / 0.5));
  svg.style.opacity = seen;
  svg.style.visibility = seen < 0.2 ? 'hidden' : '';
  for (const { firstChild: path, lastChild: badge } of svg.children) {
    path.setAttribute('transform', `translate(${x} ${y}) scale(${r})`);
    const [dx, dy] = badge.dataset.at.split(' ').map(Number);
    badge.setAttribute('transform', `translate(${x + dx * r} ${y + dy * r})`);
  }
}

/** Altitude dont l'anneau passe sous ce point, à quelques pixels près, ou null. dx et dy : écart au centre du globe. */
export function ringAt(dx, dy, r, levels, atmosphere) {
  if (Math.abs(Math.atan2(dx, -dy)) > SPAN * RAD) return null;
  const d = Math.hypot(dx, dy), gap = (id) => Math.abs(radii(atmosphere)[id] * r - d);
  const near = [...levels].sort((a, b) => gap(a) - gap(b))[0];
  return near && gap(near) < 10 ? near : null;
}
