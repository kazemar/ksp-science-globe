// Anneaux d'avancement par altitude autour du globe. Unité : le rayon du globe. L'espace est à l'échelle de l'astre ;
// le sol et l'atmosphère, trop minces pour être vus, sont épaissis.
// Chaque anneau est le bord extérieur de sa situation : la bande colorée va de l'anneau précédent, ou du globe, jusqu'à lui.
import { groundAt, groundOf, isBehind, pointAt, trackRuns, viewFrom, visibleRuns } from './orbits.js';

const NS = 'http://www.w3.org/2000/svg';
const GROUND = 1.05, AIR = { FlyingLow: 1.1, FlyingHigh: 1.165 };
const FAR = 0.11; // épaisseur de la bande de l'espace lointain, qui n'a pas de limite haute
const WIDEST = 1.7; // espace proche du Soleil : près de quatre rayons, resserré pour tenir à l'écran
const EDGE = 24; // marge du cadre pour un véhicule, en pixels
const SPAN = 150; // les anneaux vont de -150° à 150°, ouverts en bas
const RAD = Math.PI / 180;

/** Échelle d'un astre, partagée par les anneaux et les orbites : rayon de chaque anneau, `outer` le dernier, et repères [km, rayon] du sol à l'espace lointain. `top` : haut de l'atmosphère en km. */
export function ringScale(body, top) {
  const radius = body.radius / 1000, space = body.spaceAltitude / 1000, low = Math.min(WIDEST, 1 + space / radius);
  const rings = { SrfLanded: GROUND, ...(body.atmosphere && AIR), InSpaceLow: low, InSpaceHigh: low + FAR };
  const air = body.atmosphere ? [[body.flyingAltitude / 1000, AIR.FlyingLow], [top, AIR.FlyingHigh]] : [];
  return { rings, outer: rings.InSpaceHigh, radius, space, steps: [[0, GROUND], ...air, [space, low]] };
}
/** Jusqu'où va le dézoom, en rayons du globe : la sphère d'influence ou, pour le Soleil qui n'en a pas, l'orbite de l'astre le plus lointain. */
export const reachOf = (body, moons, scale) => orbitRadius((body.soi ?? Math.max(...moons.map((m) => m.orbit.sma * (1 + m.orbit.ecc) * 1.06))) / 1000 - scale.radius, scale);
export const DOT = 13; // globe plus petit que ce rayon, en pixels : une pastille le remplace, sans anneaux
/** Part visible de ce qui entoure le globe de près (anneaux, noms d'altitudes, repères) : s'efface quand il devient petit. */
export const nearness = ({ r, room }, { outer }) => Math.max(0, Math.min(1, ((r * outer) / room - 0.4) / 0.2));
/** Globe agrandi : les anneaux sortiraient de l'écran, ils s'effacent. */
const fade = (r, outer, room) => Math.max(0, Math.min(1, (1.6 - (r * outer) / room) / 0.5));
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
export function drawRings(svg, { levels, scale: { rings }, selected }) {
  svg.replaceChildren();
  const group = node('g', { class: 'rings' }, svg), leaders = node('g', { class: 'leaders' }, svg);
  let inner = 1;
  for (const { id } of levels) {
    const r = rings[id];
    node('circle', { r: (inner + r) / 2, class: id === selected ? 'band on' : selected ? 'band off' : 'band', 'data-sit': id, 'stroke-width': r - inner }, group);
    inner = r;
  }
  for (const { id, ratio } of levels) {
    const r = rings[id], ring = node('g', { 'data-sit': id, class: id === selected ? 'on' : '' }, group);
    const whole = arc(r, -SPAN, SPAN);
    if (id === selected) for (const width of [16, 11, 8]) node('path', { d: whole, class: 'halo', 'stroke-width': width }, ring);
    node('path', { d: whole, class: 'track' }, ring);
    if (ratio > 0) for (const part of ['edge', 'gauge']) node('path', { d: arc(r, -SPAN, -SPAN + 2 * SPAN * Math.min(1, ratio)), class: part }, ring);
    node('path', { 'data-sit': id }, leaders);
    node('circle', { 'data-sit': id, r: 5.5 }, leaders);
  }
}

/** Suit le globe : { x, y, r } en pixels, `room` la demi-place libre autour. `labels` : boutons à relier aux anneaux, ou [] s'ils sont rangés ailleurs ; `tallest` : hauteur du plus haut. */
export function placeRings(svg, { x, y, r }, room, { rings, outer: last }, labels, tallest) {
  const [group, leaders] = svg.children;
  if (!group) return;
  group.setAttribute('transform', `translate(${x} ${y}) scale(${r})`);
  svg.style.opacity = r > DOT ? fade(r, last, room) : 0;
  leaders.style.opacity = nearness({ r, room }, { outer: last });
  const outer = Math.min(r * last, room * 0.95), step = Math.max(66, outer * 0.22, tallest + 2); // un nom long prend deux lignes
  const top = Math.min(-0.78 * outer, (-step * (labels.length - 1)) / 2); // liste serrée : centrée sur le globe
  leaders.style.display = labels.length ? '' : 'none';
  // Du plus haut (anneau extérieur) au sol.
  [...labels].reverse().forEach((label, i) => {
    const id = label.dataset.sit, dy = top + i * step, ring = rings[id] * r;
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

/** Distance au centre du globe, en rayons, d'une altitude en km. Dans l'espace lointain, sans limite haute, elle est à l'échelle de l'astre. */
export function orbitRadius(km, { steps }) {
  const i = steps.findIndex(([at]) => km < at), [space, ring] = steps.at(-1);
  if (i === 0) return steps[0][1];
  if (i < 0) return ring + (km / space - 1) * (ring - 1);
  const [[a, from], [b, to]] = [steps[i - 1], steps[i]];
  return from + ((km - a) / (b - a)) * (to - from);
}
/** Portions d'une orbite de part et d'autre de la limite de l'espace proche : [{ sit, from, to }], en degrés depuis le périastre. */
export function orbitLegs({ sma, ecc }, { radius, space }) {
  const limit = radius + space;
  if (sma * (1 + ecc) <= limit) return [{ sit: 'InSpaceLow', from: 0, to: 360 }];
  if (sma * (1 - ecc) >= limit) return [{ sit: 'InSpaceHigh', from: 0, to: 360 }];
  const cut = Math.acos(Math.max(-1, Math.min(1, ((sma * (1 - ecc ** 2)) / limit - 1) / ecc))) / RAD;
  return [{ sit: 'InSpaceLow', from: -cut, to: cut }, { sit: 'InSpaceHigh', from: cut, to: 360 - cut }];
}
/** Orbites des véhicules, dans leur plan, altitudes à l'échelle des anneaux.
 *  crafts : [{ sma, ecc, icon, off, works, course }], `course` venant de `courseOf` et `works` étant les situations où un instrument du véhicule peut encore rapporter : trait continu et tampon, tirets ailleurs.
 *  Rend, pour chacune, son groupe, à placer par placeOrbits. */
export function drawOrbits(svg, crafts, scale) {
  svg.replaceChildren();
  return crafts.map((craft) => {
    const at = (anomaly) => pointAt(groundAt(craft.course, anomaly), orbitRadius((craft.sma * (1 - craft.ecc ** 2)) / (1 + craft.ecc * Math.cos(anomaly * RAD)) - scale.radius, scale));
    const group = node('g', { class: craft.off ? 'craft off' : 'craft' }, svg), lines = node('g', {}, group), legs = [];
    for (const { sit, from, to } of orbitLegs(craft, scale)) {
      const steps = Math.ceil((to - from) / 4), works = craft.works.includes(sit);
      const paths = [...(works ? ['pad', 'orbit works'] : ['orbit'])].map((name) => node('path', { class: name, 'data-leg': sit }, lines));
      legs.push({ paths, points: Array.from({ length: steps + 1 }, (_, k) => at(from + ((to - from) * k) / steps)) });
    }
    const badge = node('g', { class: 'badge' }, group);
    node('path', { class: 'beyond', d: 'M14.5 -5L20.5 0L14.5 5' }, badge); // orbite hors du cadre : flèche vers elle
    node('circle', { r: 11 }, badge);
    node('path', { d: craft.icon, transform: 'translate(-7.2 -7.2) scale(.6)' }, badge);
    shapes.set(group, { legs, here: at(craft.course.now), far: orbitRadius(craft.sma * (1 + craft.ecc) - scale.radius, scale) });
    return group;
  });
}
/** Satellites naturels, sur leur orbite inclinée, et limite de la sphère d'influence, à la même échelle que le reste. `courses` : orientation et position de chacun, venant de `courseOf`.
 *  Rend, pour chaque satellite, sa position `here` en rayons du globe et `far`, la distance de son apoastre. À placer par placeSystem. */
export function drawSystem(svg, moons, courses, scale, reach, bounded) {
  svg.replaceChildren();
  const lines = node('g', {}, svg);
  if (bounded) node('circle', { class: 'influence', r: reach }, lines);
  return moons.map(({ orbit: { sma, ecc } }, i) => {
    const radius = (km) => orbitRadius(km / 1000 - scale.radius, scale);
    const at = (anomaly) => pointAt(groundAt(courses[i], anomaly), radius((sma * (1 - ecc ** 2)) / (1 + ecc * Math.cos(anomaly * RAD))));
    shapes.set(node('path', { class: 'path' }, lines), { points: Array.from({ length: 121 }, (_, k) => at(k * 3)) });
    return { here: at(courses[i].now), far: radius(sma * (1 + ecc)) };
  });
}
/** Les orbites des satellites tournent avec le globe et passent derrière lui, comme celles des véhicules. */
export function placeSystem(svg, { x, y, r }, facing) {
  const lines = svg.firstChild, view = viewFrom(...facing), side = facing.map((v) => v.toFixed(3)).join();
  if (!lines) return;
  lines.setAttribute('transform', `translate(${x} ${y}) scale(${r})`);
  for (const path of lines.querySelectorAll('.path')) {
    const shape = shapes.get(path);
    if (shape.side === side) continue; // on ne fait que zoomer
    shape.side = side;
    path.setAttribute('d', outlineOf(shape.points.map(view)));
  }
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
const shapes = new WeakMap();
/** Tracé SVG des parties d'une ligne que le globe ne cache pas. */
const outlineOf = (points) => visibleRuns(points).map((run) => `M${run.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join('L')}`).join('');
/** Les orbites tournent avec le globe, vu d'au-dessus de `facing` [lon, lat], passent derrière lui, et s'effacent avec les anneaux quand il est agrandi.
 *  Véhicule hors de l'écran : il reste au bord du cadre avec une flèche. Derrière le globe : il est caché. */
export function placeOrbits(svg, { x, y, r, w, h }, room, { outer }, facing) {
  const seen = fade(r, outer, room), view = viewFrom(...facing);
  const low = Math.max(EDGE, h * 0.1); // au-dessus des boutons du bas
  svg.style.opacity = seen;
  svg.style.visibility = seen < 0.2 ? 'hidden' : '';
  if (seen < 0.2) return;
  const place = `translate(${x} ${y}) scale(${r})`, side = facing.map((v) => v.toFixed(3)).join();
  for (const group of svg.children) {
    const { firstChild: lines, lastChild: badge } = group, shape = shapes.get(group), { legs, here, far } = shape;
    if (shape.place !== place) lines.setAttribute('transform', (shape.place = place)); // inchangé tant qu'on ne fait que tourner
    const lost = far * r < 16; // de loin, une orbite basse se perd sous l'astre
    lines.style.display = lost ? 'none' : '';
    const turned = !lost && shape.side !== side; // tracé inchangé tant qu'on ne fait que zoomer
    if (turned) shape.side = side;
    for (const { paths, points } of turned ? legs : []) {
      const d = outlineOf(points.map(view));
      for (const path of paths) path.setAttribute('d', d);
    }
    const spot = view(here), [dx, dy] = spot, k = Math.min(1, (dx < 0 ? x - EDGE : w - EDGE - x) / Math.abs(dx * r), (dy < 0 ? y - low : h - low - y) / Math.abs(dy * r));
    badge.style.display = far * r < 34 || isBehind(spot) ? 'none' : '';
    badge.setAttribute('transform', `translate(${x + dx * r * k} ${y + dy * r * k})`);
    badge.classList.toggle('away', k < 1);
    badge.firstChild.setAttribute('transform', `rotate(${Math.atan2(dy, dx) / RAD})`);
  }
}

/** Vue 2D : trace au sol de chaque orbite, telle qu'elle est à la date de la sauvegarde, et véhicule au-dessus du point qu'il survole.
 *  `frame` : coin de la carte et pixels par degré ; `project(lon, lat)` : position à l'écran, ou null hors du cadre. */
export function placeTracks(svg, { left, top, k }, project) {
  svg.style.opacity = '';
  svg.style.visibility = '';
  for (const group of svg.children) {
    const { firstChild: lines, lastChild: badge } = group, shape = shapes.get(group);
    if (!shape.flat) {
      shape.flat = groundOf(shape.here);
      for (const { paths, points } of shape.legs) {
        const d = trackRuns(points.map(groundOf)).map((run) => `M${run.map(([lon, lat]) => `${(lon + 180).toFixed(2)} ${(90 - lat).toFixed(2)}`).join('L')}`).join('');
        for (const path of paths) path.setAttribute('d', d);
      }
    }
    lines.setAttribute('transform', `translate(${left} ${top}) scale(${k})`);
    const at = project(...shape.flat);
    badge.style.display = at ? '' : 'none';
    if (at) badge.setAttribute('transform', `translate(${at.x} ${at.y})`);
  }
}

/** Altitude dont l'anneau passe sous ce point, à quelques pixels près, ou null. dx et dy : écart au centre du globe. */
export function ringAt(dx, dy, r, levels, { rings }) {
  if (Math.abs(Math.atan2(dx, -dy)) > SPAN * RAD) return null;
  const d = Math.hypot(dx, dy), gap = (id) => Math.abs(rings[id] * r - d);
  const near = [...levels].sort((a, b) => gap(a) - gap(b))[0];
  return near && gap(near) < 10 ? near : null;
}
