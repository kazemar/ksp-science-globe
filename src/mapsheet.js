// Page de carte exportée en PDF : A4 paysage à 300 points par pouce. Tous les textes arrivent déjà traduits.
import { biomeAt } from './globe.js';
import { BLANK, INK as DOT, hasInk } from './palettes.js';
import { gridLines, polarNorths, scaleBar } from './projections.js';
import { placeLabels } from './sites.js';
import { deflate } from './xlsx.js';

const MM = 300 / 25.4, WIDTH = Math.round(297 * MM), HEIGHT = Math.round(210 * MM);
const INK = '#17292f', SOFT = '#55686d', UNKNOWN = [214, 219, 219];
const DARK = [23, 41, 47];
const MAP = { top: 35, height: 104 };
const TITLE = "'Barlow Semi Condensed', 'Arial Narrow', sans-serif", BODY = "'Barlow', system-ui, sans-serif";

/** Couleur d'un pixel, motifs compris. */
const paint = (color, level, x, y) => (level == null ? color : hasInk(level, x / 26, y / 26) ? DOT : BLANK);

function drawMap(ctx, { map, colors, levels, covered, surface, projection, sites }) {
  const h = Math.round(MAP.height * MM), w = Math.round(h * projection.aspect), left = Math.round((WIDTH - w) / 2), top = Math.round(MAP.top * MM);
  const image = ctx.createImageData(w, h), index = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const place = projection.inverse(((x + 0.5) / w) * 2 - 1, 1 - ((y + 0.5) / h) * 2);
    let c = [255, 255, 255];
    if (place) {
      const i = biomeAt(map, ...place), seen = !covered || covered(...place);
      index[y * w + x] = seen && !surface ? i : 99; // pas de limites de biomes sur l'altimétrie ni le visuel
      c = !seen ? UNKNOWN : surface ? surface(...place) : paint(colors[i] ?? colors[0], levels ? levels[i] ?? levels[0] : null, x, y);
    }
    image.data.set([...c, 255], (y * w + x) * 4);
  }
  // Limites de biomes : là où l'indice change entre pixels voisins. Pas autour des zones non cartographiées.
  const edge = (a, b) => a !== b && a >= 0 && b >= 0 && a !== 99 && b !== 99;
  for (let y = 0; y < h - 2; y++) for (let x = 0; x < w - 2; x++) {
    const at = y * w + x;
    if (edge(index[at], index[at + 2]) || edge(index[at], index[at + 2 * w])) for (let k = 0; k < 3; k++) image.data[at * 4 + k] = image.data[at * 4 + k] * 0.45 + DARK[k] * 0.55;
  }
  ctx.putImageData(image, left, top);
  ctx.save();
  ctx.scale(MM, MM);
  for (const { edge: border, points } of gridLines(projection)) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo((left + ((x + 1) / 2) * w) / MM, (top + ((1 - y) / 2) * h) / MM);
    ctx.setLineDash(border ? [] : [0.35, 0.55]);
    ctx.lineWidth = border ? 0.35 : 0.18;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  // Bases : un point, et son nom s'il ne chevauche rien.
  ctx.setLineDash([]);
  ctx.font = `600 2.6px ${BODY}`;
  ctx.textAlign = 'left';
  const points = sites.map(({ label, color, at: [x, y] }) => ({ label, color, x: (left + ((x + 1) / 2) * w) / MM, y: (top + ((1 - y) / 2) * h) / MM, width: ctx.measureText(label).width + 1.4 }));
  const sides = placeLabels(points, { gap: 1.9, height: 3, right: (left + w) / MM });
  points.forEach(({ label, color: hue = INK, x, y, width }, i) => {
    for (const [r, color] of [[1.35, '#fff'], [1.05, hue], [0.65, '#fff']]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = color; ctx.fill(); }
    if (!sides[i]) return;
    const x0 = sides[i] > 0 ? x + 1.9 : x - 1.9 - width;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x0, y - 1.5, width, 3);
    ctx.fillStyle = INK;
    ctx.fillText(label, x0 + 0.7, y + 0.9);
  });
  ctx.restore();
  return { left: left / MM, right: (left + w) / MM };
}

/** data : { name, radius (km), num, scaleNotes: { equator, pole }, view, save, date, version, mods, noMods, modsLabel, lines, projection, sites: [{ label, color, at }], map, colors, levels, covered, surface (lon, lat vers couleur, ou null),
 *  ramp: [{ label, color, level }], biomeTitle, biomes: [{ label, color, level, value }], expTitle, exps: [{ label, value }], others } */
export async function drawMapSheet(data) {
  await Promise.all(["400 12px Barlow", "600 12px Barlow", "700 12px 'Barlow Semi Condensed'"].map((f) => document.fonts.load(f)));
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const frame = drawMap(ctx, data);
  ctx.scale(MM, MM);

  const width = (s) => ctx.measureText(s).width;
  const text = (s, x, y, { size = 3.4, weight = 400, family = BODY, color = INK, align = 'left', max = Infinity, min = size } = {}) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    // Trop long : écrit plus petit, jusqu'à `min`, puis coupé.
    if (width(s) > max && min < size) ctx.font = `${weight} ${Math.max(min, (size * max) / width(s) * 0.99)}px ${family}`;
    let shown = s;
    while (width(shown) > max && shown.length > 1) shown = `${shown.replace(/…$/, '').slice(0, -1)}…`;
    ctx.fillText(shown, x, y);
    return width(shown);
  };
  const swatch = (x, y, { color, level }, w = 4, h = 3) => {
    if (!color) return;
    const px = Math.round(w * MM), py = Math.round(h * MM), image = ctx.createImageData(px, py);
    for (let i = 0; i < px * py; i++) image.data.set([...paint(color, level, i % px, Math.floor(i / px)), 255], i * 4);
    ctx.putImageData(image, Math.round(x * MM), Math.round(y * MM));
    Object.assign(ctx, { strokeStyle: INK, lineWidth: 0.15 });
    ctx.strokeRect(x, y, w, h);
  };

  text(data.name, 10, 17.5, { size: 11, weight: 700, family: TITLE, max: 120 });
  text(data.view, 10, 23, { size: 4, weight: 600, max: 135 });
  data.lines.forEach((l, i) => text(l, 10, 28 + i * 4.6, { max: 135 }));
  const right = { align: 'right', max: 135 };
  text(data.save, 287, 14, { ...right, size: 5, weight: 600 });
  text(data.date, 287, 19, right);
  text(`KSP ${data.version}`, 287, 23.6, right);
  // Liste de mods : deux lignes au plus, puis le nombre de ceux qui restent.
  const words = data.mods.length ? data.mods.map((m, i) => (i ? '' : data.modsLabel) + m + (i < data.mods.length - 1 ? data.sep : '')) : [data.noMods];
  ctx.font = `400 3.4px ${BODY}`;
  const lines = [''];
  for (let i = 0; i < words.length; i++) {
    if (lines.at(-1) && width(lines.at(-1) + words[i]) > 122) {
      if (lines.length === 2) { lines[1] += `+${words.length - i}`; break; }
      lines.push('');
    }
    lines[lines.length - 1] += words[i];
  }
  lines.forEach((l, i) => text(l.trimEnd(), 287, 28 + i * 4.6, right));

  if (data.projection.id === 'polar') {
    text('S', frame.left + 4, MAP.top + 6, { size: 7, weight: 700, family: TITLE });
    text('N', frame.right - 4, MAP.top + 6, { size: 7, weight: 700, family: TITLE, align: 'right' });
  }
  // Flèche du nord : moitié pleine, moitié vide, le N au-delà de la pointe.
  const north = (x, y, angle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    Object.assign(ctx, { strokeStyle: INK, lineWidth: 0.25, lineJoin: 'round' });
    for (const [side, fill] of [[-1, INK], [1, '#fff']]) {
      ctx.beginPath();
      for (const [px, py] of [[0, -4.5], [side * 2.4, 4.5], [0, 2.7]]) ctx.lineTo(px, py);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    text('N', x + Math.sin(angle) * 6.8, y - Math.cos(angle) * 6.8 + 1.3, { size: 3.8, weight: 700, family: TITLE, align: 'center' });
  };
  const corners = polarNorths(data.projection);
  if (!corners.length) north((frame.right + 287) / 2, MAP.top + 13, 0);
  for (const { x, y, angle } of corners) north(frame.left + ((x + 1) / 2) * (frame.right - frame.left), MAP.top + ((1 - y) / 2) * MAP.height, angle);

  // Échelle : deux moitiés, noire et blanche.
  const bar = scaleBar(data.projection, data.radius, frame.right - frame.left, 38), half = bar.length / 2;
  Object.assign(ctx, { fillStyle: INK, strokeStyle: INK, lineWidth: 0.2 });
  ctx.fillRect(12, 142.4, half, 1.2);
  ctx.strokeRect(12, 142.4, bar.length, 1.2);
  [0, bar.km / 2, bar.km].forEach((km, i) => text(data.num(km), 12 + half * i, 146.7, { size: 2.7, align: 'center' }));
  const noteLeft = 12 + bar.length + width(data.num(bar.km)) / 2 + 1, scaleEnd = noteLeft + text(`km ${data.scaleNotes[bar.at]}`, noteLeft, 146.7, { size: 2.7 }) + 6;

  ctx.font = `400 3.4px ${BODY}`;
  const total = data.ramp.reduce((n, r) => n + 5.5 + width(r.label) + 6, -6);
  // Légende centrée ; trop longue, elle se cale à droite de l'échelle et rapetisse au besoin.
  const fit = Math.min(1, (287 - scaleEnd) / total);
  let x = Math.max(scaleEnd, Math.min(287 - total * fit, (297 - total * fit) / 2));
  for (const r of data.ramp) { swatch(x, 142.4, r, 4 * fit); x += 5.5 * fit + text(r.label, x + 5.5 * fit, 145.2, { size: 3.4 * fit }) + 6 * fit; }

  const ROWS = 10, STEP = 4.5, TOP = 159;
  const table = (title, items, left, cols, colWidth) => {
    text(title, left, 153.6, { size: 5, weight: 700, family: TITLE });
    const room = ROWS * cols;
    const shown = items.length > room ? [...items.slice(0, room - 1), data.rest(items.slice(room - 1))] : items;
    const rows = Math.max(Math.ceil(shown.length / cols), Math.min(shown.length, 6));
    shown.forEach((r, i) => {
      const cx = left + Math.floor(i / rows) * (colWidth + 5), cy = TOP + (i % rows) * STEP;
      if (r.color) swatch(cx, cy - 2.7, r, 3.6, 2.8);
      const value = text(r.value, cx + colWidth, cy, { size: 3.1, align: 'right', color: SOFT });
      const indent = data.swatches && items === data.biomes ? 5 : 0;
      text(r.label, cx + indent, cy, { size: 3.1, min: 1.6, max: colWidth - value - indent - 2 });
    });
  };
  table(data.biomeTitle, data.biomes, 10, 2, 47);
  table(data.expTitle, data.exps, 116, 3, 53.6);

  const rgba = ctx.getImageData(0, 0, WIDTH, HEIGHT).data, rgb = new Uint8Array(WIDTH * HEIGHT * 3);
  for (let i = 0, o = 0; i < rgba.length; i += 4) { rgb[o++] = rgba[i]; rgb[o++] = rgba[i + 1]; rgb[o++] = rgba[i + 2]; }
  canvas.width = 0; // libère la mémoire entre deux pages
  return { width: WIDTH, height: HEIGHT, rgb: await deflate(rgb, 'deflate') };
}
