// Anneaux d'avancement par altitude autour du globe. Unité : le rayon du globe ; l'épaisseur de l'atmosphère est exagérée.
const NS = 'http://www.w3.org/2000/svg';
const AIR = { SrfLanded: 1.065, FlyingLow: 1.165, FlyingHigh: 1.27, InSpaceLow: 1.41, InSpaceHigh: 1.51 };
const AIRLESS = { SrfLanded: 1.065, InSpaceLow: 1.2, InSpaceHigh: 1.32 };
const OUTER = AIR.InSpaceHigh, TOP = (AIR.FlyingHigh + AIR.InSpaceLow) / 2; // TOP : limite de l'atmosphère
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
  if (atmosphere) {
    node('circle', { r: (1 + TOP) / 2, class: 'air', 'stroke-width': TOP - 1 }, group);
    node('circle', { r: TOP, class: 'limit' }, group);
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

/** Altitude dont l'anneau passe sous ce point, à quelques pixels près, ou null. dx et dy : écart au centre du globe. */
export function ringAt(dx, dy, r, levels, atmosphere) {
  if (Math.abs(Math.atan2(dx, -dy)) > SPAN * RAD) return null;
  const d = Math.hypot(dx, dy), gap = (id) => Math.abs(radii(atmosphere)[id] * r - d);
  const near = [...levels].sort((a, b) => gap(a) - gap(b))[0];
  return near && gap(near) < 10 ? near : null;
}
