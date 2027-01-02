// Carte plane de la vue 2D, pour les ordinateurs peu puissants : mêmes méthodes que Globe (globe.js), sans WebGL.
// La carte n'est peinte que si son contenu change ; la déplacer ou la zoomer ne fait que recopier l'image.
import { biomeAt, ease, isFrame, wheelStep } from './globe.js';
import { BLANK, INK, hasInk } from './palettes.js';
import { dimmed, pixelAt } from './relief.js';

const WIDTH = 2048, HEIGHT = 1024, VEIL = [33, 74, 89];
const CLOSEST = 12; // zoom le plus fort
const clamp = (v, max) => Math.max(-max, Math.min(max, v));

export class FlatMap {
  zoomed = 1;
  pan = [0, 0]; // écart du centre de la carte à celui du cadre, en pixels
  colors = [[120, 138, 144]];
  levels = null;
  outline = '#f08a24';
  images = {};
  cells = null;
  borders = null;
  selected = null;
  stale = true; // image à repeindre
  asleep = false;

  constructor(canvas, { onHover, onPick, onView }) {
    Object.assign(this, { canvas, onView, ctx: canvas.getContext('2d'), sheet: Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT }) });
    const fingers = new Map();
    let down = null, moved = false;
    const spread = () => { const [a, b] = [...fingers.values()]; return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel(e); }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
      this.goal = null;
      if (fingers.size === 1) { down = [e.clientX, e.clientY]; moved = false; } else moved = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      const last = fingers.get(e.pointerId);
      if (!last) return onHover(this.hit(e), e);
      onHover(null, e);
      if (fingers.size === 2) {
        const before = spread();
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        const now = spread(), r = canvas.getBoundingClientRect();
        this.zoomAt([now.at[0] - r.left, now.at[1] - r.top], (this.zoomed * now.gap) / (before.gap || 1));
        return;
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) >= 5) moved = true;
      this.move(e.clientX - last[0], e.clientY - last[1]);
    });
    canvas.addEventListener('pointerleave', (e) => onHover(null, e));
    canvas.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
    canvas.addEventListener('pointerup', (e) => { if (fingers.delete(e.pointerId) && !moved) onPick(this.hit(e), e); });
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key], factor = { '+': 1.4, '-': 1 / 1.4 }[e.key];
      if (!step && !factor) return;
      e.preventDefault();
      if (step) this.move(...step); else this.zoomAt([this.disc().x, this.disc().y], this.zoomed * factor);
    });
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  /** Demande une image, dessinée au prochain rafraîchissement de l'écran. */
  set dirty(on) {
    if (!on || this.waiting || this.asleep) return;
    this.waiting = requestAnimationFrame((now) => {
      this.waiting = 0;
      if (this.asleep || !this.placed) return;
      if (this.goal) this.approach(now);
      this.draw();
      this.onView();
    });
  }
  sleep() { this.asleep = true; }
  wake() { this.asleep = false; this.resize(); }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2);
    // Cadre de la carte. Grand écran : place du titre en haut, des altitudes en bas.
    const box = matchMedia('(min-width: 901px)').matches ? { x: 24, y: 214, w: w - 48, h: Math.max(160, h - 428) } : { x: 8, y: 8, w: w - 16, h: h - 16 };
    Object.assign(this.canvas, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
    this.placed = { w, h, ratio, box, size: Math.min(box.w, 2 * box.h) };
    this.move(0, 0);
  }
  disc() { const p = this.placed; return p && { x: p.box.x + p.box.w / 2, y: p.box.y + p.box.h / 2, w: p.w, h: p.h }; }
  /** Coin de la carte et pixels par degré. */
  frame() {
    const { size } = this.placed, { x, y } = this.disc(), k = (size * this.zoomed) / 360;
    return { left: x + this.pan[0] - 180 * k, top: y + this.pan[1] - 90 * k, k };
  }
  /** Déplace la carte, sans jamais la sortir du cadre ; entière, elle reste centrée. */
  move(dx, dy) {
    if (!this.placed) return;
    const { box, size } = this.placed, wide = size * this.zoomed;
    this.pan = [clamp(this.pan[0] + dx, Math.max(0, (wide - box.w) / 2)), clamp(this.pan[1] + dy, Math.max(0, (wide / 2 - box.h) / 2))];
    this.dirty = true;
  }
  goal = null; // zoom demandé à la molette, pas encore atteint : { to, at, tick }
  /** Chaque cran ne change que le but, rejoint en douceur. */
  wheel(e) {
    const to = Math.max(1, Math.min(CLOSEST, (this.goal?.to ?? this.zoomed) * 1.16 ** -wheelStep(e)));
    this.goal = { to, at: this.spot(e), tick: this.goal?.tick };
    this.dirty = true;
  }
  approach(now) {
    const { to, at, tick = now - 16 } = this.goal, next = ease(this.zoomed, to, now - tick);
    this.goal = next === to ? null : { to, at, tick: now };
    this.zoomAt(at, next);
  }
  /** Zoome en gardant en place le point [x, y] du cadre. */
  zoomAt([x, y], zoomed) {
    if (!this.placed) return;
    const to = Math.max(1, Math.min(CLOSEST, zoomed)), ratio = to / this.zoomed, center = this.disc();
    this.zoomed = to;
    const [px, py] = this.pan;
    this.pan = [x - center.x - (x - center.x - px) * ratio, y - center.y - (y - center.y - py) * ratio];
    this.move(0, 0);
  }

  // Ce qui n'a de sens que pour le globe.
  setInset() {}
  setFill() {}
  setReach() {}
  faceNorth() {}
  isFar() { return false; }
  /** Revient à la carte entière. */
  zoom() { this.goal = null; this.zoomed = 1; this.move(0, 0); }
  /** Amène un point au centre, autant que les bords le permettent. */
  turnTo(lon, lat) {
    this.goal = null;
    const { k } = this.frame();
    this.pan = [-lon * k, lat * k];
    this.move(0, 0);
  }

  spot(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  /** Ce point de l'écran est-il dans le cadre ? */
  inside(x, y) { const { box } = this.placed; return x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h; }
  /** Cadre en `clip-path`, pour ce qui est posé sur la carte. */
  clip() { const { box, w, h } = this.placed; return `inset(${box.y}px ${w - box.x - box.w}px ${h - box.y - box.h}px ${box.x}px)`; }
  project(lon, lat) {
    const { left, top, k } = this.frame(), x = left + (lon + 180) * k, y = top + (90 - lat) * k;
    return this.inside(x, y) ? { x, y } : null;
  }
  hit(e) {
    const [x, y] = this.spot(e), { left, top, k } = this.frame(), lon = (x - left) / k - 180, lat = 90 - (y - top) / k;
    return !this.inside(x, y) || Math.abs(lon) > 180 || Math.abs(lat) > 90 ? null : { lon, lat, index: biomeAt(this.map, lon, lat) };
  }

  repaint() { this.stale = true; this.dirty = true; }
  setMap(map) { Object.assign(this, { map, goal: null, borders: null, selected: null }); this.repaint(); }
  setColors(colors, levels = null, outline = 0xf08a24) { Object.assign(this, { colors, levels, outline: `#${outline.toString(16).padStart(6, '0')}` }); this.repaint(); }
  setImage(name, image) { if (this.images[name] !== image) { this.images[name] = image; this.repaint(); } }
  setSurface(image) { this.setImage('surface', image); }
  setGround(image) { this.setImage('ground', image); }
  setCoverage(cells, bit) { Object.assign(this, { cells, bit }); this.repaint(); }
  setBorders(features, keep = null) { this.borders = this.lines(features, keep); this.dirty = true; }
  setSelected(feature, keep = null) { this.selected = feature ? this.lines([feature], keep) : null; this.dirty = true; }
  /** Contours en degrés depuis le coin nord-ouest, sans le bord de la carte ni ce qui est masqué. */
  lines(features, keep) {
    const path = new Path2D();
    for (const f of features) for (const polygon of f.geometry.coordinates) for (const ring of polygon) {
      let drawing = false;
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i];
        if (isFrame(a, b) || (keep && !keep((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) { drawing = false; continue; }
        if (!drawing) path.moveTo(a[0] + 180, 90 - a[1]);
        path.lineTo(b[0] + 180, 90 - b[1]);
        drawing = true;
      }
    }
    return path;
  }

  /** Peint toute la carte, un pixel à la fois. */
  paint() {
    this.stale = false;
    const ctx = this.sheet.getContext('2d'), image = ctx.createImageData(WIDTH, HEIGHT), out = image.data, { surface, ground } = this.images;
    for (let y = 0, o = 0; y < HEIGHT; y++) {
      const lat = 90 - ((y + 0.5) / HEIGHT) * 180, row = Math.min(179, Math.floor(lat + 90));
      for (let x = 0; x < WIDTH; x++, o += 4) {
        const lon = ((x + 0.5) / WIDTH) * 360 - 180;
        let c;
        if (this.cells && !(this.cells[Math.min(359, Math.floor(lon + 180)) * 180 + row] & this.bit)) {
          const at = ground && pixelAt(ground, lon, lat) * 4;
          c = ground ? dimmed([ground.data[at], ground.data[at + 1], ground.data[at + 2]]) : VEIL;
        } else if (surface) {
          const at = pixelAt(surface, lon, lat) * 4;
          out[o] = surface.data[at]; out[o + 1] = surface.data[at + 1]; out[o + 2] = surface.data[at + 2]; out[o + 3] = 255;
          continue;
        } else {
          const i = biomeAt(this.map, lon, lat);
          c = this.levels ? (hasInk(this.levels[i] ?? this.levels[0], x / 24, y / 24) ? INK : BLANK) : this.colors[i] ?? this.colors[0];
        }
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  draw() {
    if (this.stale) this.paint();
    const { ctx } = this, { ratio, box } = this.placed, { left, top, k } = this.frame();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x * ratio, box.y * ratio, box.w * ratio, box.h * ratio);
    ctx.clip();
    ctx.setTransform(ratio * k, 0, 0, ratio * k, ratio * left, ratio * top); // unité : le degré
    ctx.imageSmoothingEnabled = !!this.images.surface || k * ratio * 360 < WIDTH;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(this.sheet, 0, 0, 360, 180);
    const stroke = (path, color, width) => { Object.assign(ctx, { strokeStyle: color, lineWidth: width / k, lineJoin: 'round' }); ctx.stroke(path); };
    const grid = new Path2D();
    for (let lon = 30; lon < 360; lon += 30) { grid.moveTo(lon, 0); grid.lineTo(lon, 180); }
    for (let lat = 30; lat < 180; lat += 30) { grid.moveTo(0, lat); grid.lineTo(360, lat); }
    stroke(grid, '#0b202938', 1);
    if (this.borders) stroke(this.borders, '#12333f8c', 1);
    if (this.selected) stroke(this.selected, this.outline, 2);
    ctx.strokeStyle = '#cfe0e2';
    ctx.lineWidth = 1 / k;
    ctx.strokeRect(0, 0, 360, 180);
    ctx.restore();
  }
}
