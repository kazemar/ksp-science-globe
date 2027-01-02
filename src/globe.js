import {
  BufferGeometry, DataTexture, Float32BufferAttribute, LineBasicMaterial, LinearFilter, LineSegments, Mesh, NearestFilter,
  PerspectiveCamera, Raycaster, RedFormat, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Sphere, SphereGeometry,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { BLANK, INK, hasInk } from './palettes.js';
import { dimmed, pixelAt } from './relief.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const RAD = Math.PI / 180;
/** Longitude est positive, nord en haut, est à droite. */
export function toVector(lon, lat, r = 1) {
  const c = Math.cos(lat * RAD) * r;
  return new Vector3(c * Math.cos(lon * RAD), Math.sin(lat * RAD) * r, -c * Math.sin(lon * RAD));
}
export const toLonLat = (v) => [Math.atan2(-v.z, v.x) / RAD, Math.asin(Math.max(-1, Math.min(1, v.y))) / RAD];

/** Indice de biome à une position, d'après la carte { width, height, data } */
export function biomeAt(map, lon, lat) {
  if (!map) return 0;
  const x = Math.min(map.width - 1, Math.max(0, Math.floor(((lon + 180) / 360) * map.width)));
  const y = Math.min(map.height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * map.height)));
  return map.data[y * map.width + x];
}

/** Segment posé sur le bord de la carte, qui n'est pas une limite de biome. */
export const isFrame = (a, b) => (Math.abs(a[0]) === 180 && a[0] === b[0]) || (Math.abs(a[1]) === 90 && a[1] === b[1]);

const START = [-74.5, 12]; // vue d'ouverture : longitude du KSC, un peu au nord de l'équateur
const HALF_VIEW = Math.tan((32 / 2) * RAD); // demi-champ vertical de la caméra
/** Crans de molette d'un évènement, positifs pour reculer. Certains navigateurs comptent en lignes ou en pages ; `ctrlKey` : pincement sur un pavé tactile. */
export const wheelStep = (e) => (e.deltaY * [1, 16, 100][e.deltaMode] * (e.ctrlKey ? 10 : 1)) / 100;
/** Une image de plus vers le zoom voulu, après `gap` millisecondes : même durée quel que soit le nombre d'images par seconde. */
export function ease(from, to, gap) {
  if (Math.abs(Math.log(to / from)) < 0.001 || matchMedia('(prefers-reduced-motion: reduce)').matches) return to;
  return from * (to / from) ** (1 - Math.exp(-Math.min(gap, 100) / 80));
}
export class Globe {
  constructor(canvas, { onHover, onPick, onView }) {
    this.canvas = canvas;
    this.inset = { left: 0, right: 0 };
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(32, 1, 0.1, 50);
    // Avant OrbitControls, dont le zoom à la molette se fait d'un coup : ici chaque cran ne change que le but, rejoint en douceur.
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); e.stopImmediatePropagation(); this.wheel(e); }, { passive: false });
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enablePan: false, enableDamping: true, dampingFactor: 0.12, minDistance: 1.4, maxDistance: 16 });
    this.palette = new DataTexture(new Uint8Array(32 * 4), 32, 1, RGBAFormat);
    this.blank = this.indexTexture({ width: 1, height: 1, data: new Uint8Array(1) });
    this.material = new ShaderMaterial({
      uniforms: { surface: { value: null }, textured: { value: 0 }, ground: { value: null }, grounded: { value: 0 }, patterned: { value: 0 }, grain: { value: 16 }, scan: { value: null }, masked: { value: 0 }, index: { value: this.blank }, palette: { value: this.palette }, eye: { value: new Vector3() } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // La position est convertie en longitude / latitude par pixel : pas de couture ni de pincement aux pôles.
      fragmentShader: `
        uniform sampler2D index, palette, scan, surface, ground; uniform float masked, textured, grounded, patterned, grain; uniform vec3 eye; varying vec3 p;
        float ink(float d) { float w = fwidth(d); return 1. - smoothstep(-w, w, d); }
        float stripe(float v) { return ink(abs(fract(v) - .5) - .19); }
        // Motifs posés sur les faces d'un cube projeté : ils tournent avec le globe sans se resserrer aux pôles.
        float pattern(float level, vec3 n) {
          vec3 a = abs(n);
          // q.x va vers la droite sur les quatre faces de côté, pour que les rayures penchent partout comme ///.
          vec2 q = (a.x > a.y && a.x > a.z ? vec2(-sign(n.x) * n.z, n.y) / a.x : a.y > a.z ? n.xz / a.y : vec2(sign(n.z) * n.x, n.y) / a.z) * grain;
          vec2 f = fract(q) - .5;
          float one = ink(length(f) - .17), two = ink(length(abs(f) - .25) - .135), s = stripe(q.x - q.y), t = stripe(q.x + q.y);
          return level < .5 ? 0. : level < 1.5 ? one : level < 2.5 ? two : level < 3.5 ? s : level < 4.5 ? max(s, t) : 1.;
        }
        void main() {
          vec3 n = normalize(p);
          vec2 uv = vec2(atan(-n.z, n.x) / 6.28318531 + .5, .5 - asin(clamp(n.y, -1., 1.)) / 3.14159265);
          float i = texture2D(index, uv).r * 255.;
          vec4 entry = texture2D(palette, vec2((i + .5) / 32., .5));
          vec3 c = entry.rgb;
          if (patterned > .5) c = vec3(1. - pattern(floor(entry.a * 5. + .5), n));
          if (textured > .5) c = texture2D(surface, uv).rgb;
          if (masked > .5) {
            // Grille SCANsat : la texture est rangée par longitude, donc axes échangés ; sud en premier.
            float seen = texture2D(scan, vec2(1. - uv.y, uv.x)).r;
            if (seen < .5) c = grounded > .5 ? mix(vec3(.051, .129, .169), texture2D(ground, uv).rgb, .8) : vec3(.13, .29, .35);
          }
          float facing = max(dot(n, normalize(eye - n)), 0.);
          gl_FragColor = vec4(c * (.62 + .38 * pow(facing, .55)), 1.);
        }`,
    });
    this.sphere = new Mesh(new SphereGeometry(1, 128, 64), this.material);
    this.borders = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0x12333f, transparent: true, opacity: 0.55 }));
    this.outline = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xf08a24 }));
    this.outline.renderOrder = 2;
    this.scene.add(this.sphere, this.borders, this.outline);
    this.look(...START);

    let down = null;
    canvas.addEventListener('pointerdown', (e) => { this.flight = this.goal = null; down = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointermove', (e) => onHover(e.buttons ? null : this.hit(e), e));
    canvas.addEventListener('pointerleave', (e) => onHover(null, e));
    canvas.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(this.hit(e), e);
      down = null;
    });
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
      if (!step) return;
      e.preventDefault();
      const [lon, lat] = toLonLat(this.camera.position.clone().normalize());
      this.look(lon + step[0], Math.max(-85, Math.min(85, lat + step[1])));
    });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.loop = () => {
      const now = performance.now(), gap = now - this.tick;
      this.tick = now;
      if (this.flight) this.fly(); else if (this.goal) this.approach(gap);
      if (this.placed) this.controls.zoomSpeed = this.zoomSpeed(this.camera.position.length()); // zoom à deux doigts
      this.controls.update();
      if (!this.dirty) { this.rest(now); return; }
      this.dirty = false;
      this.keepPace(now, gap);
      this.material.uniforms.eye.value.copy(this.camera.position);
      // Motif plus fin quand on s'approche, par paliers, pour garder une taille lisible à l'écran.
      this.material.uniforms.grain.value = 14 * 2 ** Math.max(0, Math.round(Math.log2(3.6 / (this.camera.position.length() - 1))));
      const far = this.camera.position.length();
      if (far > 16 || this.camera.far !== 50) {
        Object.assign(this.camera, far > 16 ? { near: far - 2, far: far + 2 } : { near: 0.1, far: 50 });
        this.camera.updateProjectionMatrix();
      }
      this.renderer.render(this.scene, this.camera);
      onView();
    };
    this.wake();
  }
  /** La boucle d'affichage s'arrête quand la vue 2D remplace le globe. */
  sleep() { this.renderer.setAnimationLoop(null); }
  wake() { this.settle(); this.renderer.setAnimationLoop(this.loop); this.dirty = true; }

  reach = 1000; // rayon, en rayons du globe, de ce que le dézoom complet doit montrer
  setReach(reach) { this.reach = reach; this.limit(); }
  /** Distance d'où le globe a ce rayon à l'écran, en pixels. */
  distance(r) { return 1 / Math.sin(Math.atan(((r * 2) / this.placed.h) * HALF_VIEW)); }
  limit() { if (this.placed) this.controls.maxDistance = this.distance((0.93 * this.placed.room) / this.reach); }

  /** De loin, chaque cran de molette compte davantage : jusqu'à cent fois la distance d'ouverture à parcourir. */
  zoomSpeed(distance) { return 1 + 3.5 * Math.max(0, Math.min(1, Math.log2(distance / this.fit()) / 2)); }
  goal = null; // distance demandée à la molette, pas encore atteinte
  wheel(e) {
    if (!this.placed) return;
    this.flight = null;
    const from = this.goal ?? this.camera.position.length();
    this.goal = this.within(from * 0.95 ** (-this.zoomSpeed(from) * wheelStep(e)));
  }
  within(distance) { return Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, distance)); }
  approach(gap) {
    const from = this.camera.position.length(), to = this.within(this.goal), next = ease(from, to, gap);
    this.camera.position.setLength(next);
    if (next === to) this.goal = null;
    this.dirty = true;
  }

  /** Vue éloignée : le globe est nettement plus petit qu'à l'ouverture. */
  isFar() { return !!this.placed && this.camera.position.length() > this.fit() * 1.8; }
  /** Recule jusqu'à montrer ce rayon, en rayons du globe, ou revient à la taille d'ouverture s'il est nul ; `now` : sans mouvement. */
  zoom(reach, now = matchMedia('(prefers-reduced-motion: reduce)').matches) {
    this.goal = null;
    const from = this.camera.position.length(), to = reach ? this.distance((0.93 * this.placed.room) / reach) : this.fit(), [lon0, lat0] = toLonLat(this.camera.position.clone().normalize());
    if (now) { this.camera.position.setLength(to); this.look(lon0, lat0); } else this.flight = { lon0, lat0, east: 0, north: 0, from, to, start: performance.now(), time: 1100 };
  }

  // Netteté : pleine à l'arrêt, réduite pendant les mouvements si l'ordinateur ne suit pas.
  detail = 1; // part de la netteté gardée en mouvement
  pace = 16; // durée moyenne d'une image en mouvement, en millisecondes
  tick = 0; // dernier passage de la boucle, qu'il y ait eu quelque chose à dessiner ou non
  last = 0; // dernière image dessinée
  calm = 0; // pas de mesure avant cette date : charger une carte ralentit un instant n'importe quel ordinateur
  settle() { Object.assign(this, { detail: 1, pace: 16, calm: performance.now() + 1500 }); }
  sharpen(part) {
    const ratio = Math.min(devicePixelRatio, 2) * part;
    if (ratio === this.renderer.getPixelRatio()) return false;
    this.renderer.setPixelRatio(ratio); // refait aussi la taille du canvas
    return true;
  }
  keepPace(now, gap) {
    this.last = now;
    if (now < this.calm) return;
    this.pace += (Math.min(gap, 60) - this.pace) * 0.1; // un à-coup isolé, au chargement d'une carte par exemple, ne compte guère
    if (this.pace > 24 && this.detail > 0.5) { this.detail = Math.max(0.5, this.detail * 0.8); this.pace = 16; }
    this.sharpen(this.detail);
  }
  /** À l'arrêt depuis un moment : une dernière image, nette. */
  rest(now) {
    if (this.detail === 1 || now - this.last < 400 || !this.sharpen(1)) return;
    this.renderer.render(this.scene, this.camera);
  }

  fill = 0.62; // de quoi loger les anneaux d'altitude

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.goal = null;
    this.sharpen(1);
    this.renderer.setSize(w, h, false);
    // Le zoom choisi est gardé quand la place change, à l'ouverture de la frise des astres par exemple.
    const zoom = this.placed ? this.camera.position.length() / this.fit() : 1;
    const { left, right } = this.inset;
    this.placed = { w, h, room: Math.min(h, w - left - right) / 2, x: (left + w - right) / 2, y: h / 2 };
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (right - left) / 2, 0, w, h); // met à jour la projection
    this.limit();
    this.camera.position.setLength(Math.min(this.controls.maxDistance, zoom * this.fit()));
    this.dirty = true;
  }

  /** Marges à droite et à gauche, en pixels, laissées aux étiquettes. */
  setInset(left, right) { this.inset = { left, right }; this.resize(); }

  /** Part de la place libre occupée par le globe ; le zoom choisi est gardé. */
  setFill(fill) {
    if (fill === this.fill) return;
    this.goal = null;
    const zoom = this.placed ? this.camera.position.length() / this.fit() : 1;
    this.fill = fill;
    if (this.placed) this.camera.position.setLength(zoom * this.fit());
    this.dirty = true;
  }

  /** Distance qui laisse autour du globe la place des anneaux d'altitude. */
  fit() { return this.distance(this.fill * this.placed.room); }

  /** Globe à l'écran, en pixels depuis le coin du canvas : centre, rayon, demi-place libre et taille du canvas ; null avant le premier affichage. */
  disc() {
    if (!this.placed) return null;
    const { x, y, w, h, room } = this.placed;
    return { x, y, w, h, room, r: ((h / 2) * Math.tan(Math.asin(1 / this.camera.position.length()))) / HALF_VIEW };
  }

  /** Tourne vers un point sans à-coup : de 0,9 à 2 secondes selon la distance. Toucher le globe interrompt le mouvement. */
  turnTo(lon, lat) {
    this.goal = null;
    const from = this.camera.position.length(), to = this.isFar() ? this.fit() : from; // de loin, il faut aussi s'approcher
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.camera.position.setLength(to); return this.look(lon, lat); }
    const [lon0, lat0] = toLonLat(this.camera.position.clone().normalize());
    const east = ((((lon - lon0 + 180) % 360) + 360) % 360) - 180, north = Math.max(-89, Math.min(89, lat)) - lat0; // par le côté le plus court
    this.flight = { lon0, lat0, east, north, from, to, start: performance.now(), time: 900 + 1100 * Math.min(1, Math.hypot(east, north) / 180) };
  }
  fly() {
    const { lon0, lat0, east, north, from, to, start, time } = this.flight, flight = this.flight;
    const x = Math.min(1, Math.max(0, (performance.now() - start) / time)), eased = x * x * (3 - 2 * x);
    this.camera.position.setLength(from * (to / from) ** eased);
    this.look(lon0 + east * eased, lat0 + north * eased);
    if (x < 1) this.flight = flight;
  }

  look(lon, lat) {
    this.flight = null;
    this.camera.position.copy(toVector(lon, lat, this.camera.position.length() || 6));
    this.controls.update();
    this.dirty = true;
  }

  /** Nord en haut et vue de face, comme à l'ouverture ; la longitude et le zoom sont gardés. */
  faceNorth() { this.look(toLonLat(this.camera.position.clone().normalize())[0], START[1]); }

  /** Position à l'écran d'un point du globe, en pixels depuis le coin du canvas ; null s'il est sur la face cachée. */
  project(lon, lat) {
    const v = toVector(lon, lat);
    if (v.dot(this.camera.position) < 1.03) return null; // horizon, avec une petite marge
    v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.placed.w, y: ((1 - v.y) / 2) * this.placed.h };
  }

  /** Point du globe face à l'œil : [lon, lat]. */
  facing() { return toLonLat(this.camera.position.clone().normalize()); }

  /** Axe de rotation en pixels : suites de points [x, y], sans ce que le globe cache. Dans KSP, aucun axe n'est penché et tous les astres tournent vers l'est. */
  axis() {
    const [front, lat] = this.facing(), tilt = 0.5 * Math.max(0, 1 - Math.max(0, lat) / 50); // boucle penchée vers l'œil : vue par la tranche, elle serait illisible
    const [from, to] = [front - 215, front + 55];
    const around = (lon, r) => new Vector3(r * Math.cos(lon * RAD), 1.13 - tilt * r * Math.cos((lon - front) * RAD), -r * Math.sin(lon * RAD));
    const pole = (sign) => Array.from({ length: 21 }, (_, i) => new Vector3(0, sign * (1 + i * 0.01), 0));
    const turn = Array.from({ length: 46 }, (_, i) => around(from + ((to - from) * i) / 45, 0.085));
    const head = [around(to - 34, 0.118), around(to, 0.085), around(to - 34, 0.052)];
    const { w, h } = this.placed, eye = this.camera.position;
    return [pole(1), pole(-1), turn, head].flatMap((points) => {
      const runs = [[]];
      for (const p of points) {
        const d = p.clone().sub(eye), s = -eye.dot(d) / d.lengthSq(); // point du rayon œil-point le plus proche du centre
        if (s < 1 && eye.clone().addScaledVector(d, s).length() < 1) { runs.push([]); continue; }
        const v = p.clone().project(this.camera);
        runs.at(-1).push([((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]);
      }
      return runs.filter((run) => run.length > 1);
    });
  }

  indexTexture(map) {
    const t = new DataTexture(map.data, map.width, map.height, RedFormat);
    t.minFilter = t.magFilter = NearestFilter;
    t.wrapS = RepeatWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }

  setMap(map) {
    this.settle();
    this.flight = this.goal = null;
    if (this.material.uniforms.index.value !== this.blank) this.material.uniforms.index.value.dispose();
    this.material.uniforms.index.value = map ? this.indexTexture(map) : this.blank;
    this.map = map;
    this.setLines(this.borders, []);
    this.setLines(this.outline, []);
  }

  /** Image RGBA { width, height, data } posée à la place des couleurs de biomes, ou null. */
  setSurface(image) { this.setImage('surface', 'textured', image); }
  /** Visuel montré, assombri, sous les zones voilées ; null : teinte unie. */
  setGround(image) { this.setImage('ground', 'grounded', image); }
  shown = {};
  setImage(name, flag, image) {
    if (image === this.shown[name]) return;
    this.shown[name] = image;
    this.settle();
    const texture = this.material.uniforms[name];
    texture.value?.dispose();
    texture.value = image && new DataTexture(image.data, image.width, image.height, RGBAFormat);
    if (image) Object.assign(texture.value, { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, needsUpdate: true });
    this.material.uniforms[flag].value = image ? 1 : 0;
    this.dirty = true;
  }

  /** Voile ce que SCANsat n'a pas encore cartographié ; null pour tout montrer. */
  setCoverage(cells, bit) {
    const { scan, masked } = this.material.uniforms;
    scan.value?.dispose();
    scan.value = cells && this.indexTexture({ width: 180, height: 360, data: Uint8Array.from(cells, (c) => (c & bit ? 255 : 0)) });
    masked.value = cells ? 1 : 0;
    this.dirty = true;
  }

  /** `levels` : motif de chaque biome (0 à 5) à la place des couleurs, ou null. */
  setColors(colors, levels = null, outline = 0xf08a24) {
    colors.forEach((c, i) => this.palette.image.data.set([...c, (levels?.[i] ?? 5) * 51], i * 4));
    this.material.uniforms.patterned.value = levels ? 1 : 0;
    this.outline.material.color.set(outline);
    this.palette.needsUpdate = true;
    this.dirty = true;
  }

  /** `keep(lon, lat)` : ne trace que les parties acceptées, pour ne pas dévoiler les zones masquées. */
  setBorders(features, keep = null) { this.setLines(this.borders, features, 1.001, keep); }
  setSelected(feature, keep = null) { this.setLines(this.outline, feature ? [feature] : [], 1.003, keep); }

  setLines(lines, features, radius = 1, keep = null) {
    const points = [];
    for (const f of features) for (const polygon of f.geometry.coordinates) for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i];
        if (isFrame(a, b)) continue;
        // Un long segment droit en lon/lat doit suivre la courbure du globe.
        const n = Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) / 2) || 1;
        for (let k = 0; k < n; k++) {
          const mid = (k + 0.5) / n;
          if (keep && !keep(a[0] + (b[0] - a[0]) * mid, a[1] + (b[1] - a[1]) * mid)) continue;
          for (const t of [k / n, (k + 1) / n]) {
            points.push(...toVector(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, radius).toArray());
          }
        }
      }
    }
    lines.geometry.dispose();
    lines.geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
    this.dirty = true;
  }

  hit(e) {
    const r = this.canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    const p = ray.ray.intersectSphere(new Sphere(new Vector3(), 1), new Vector3());
    if (!p) return null;
    const [lon, lat] = toLonLat(p);
    return { lon, lat, index: biomeAt(this.map, lon, lat) };
  }
}

/** Vignette 2D d'un astre pour le sélecteur. */
export function drawThumb(canvas, map, colors, { covered = null, levels = null, image = null, ground = null } = {}, lon0 = -90) {
  const s = canvas.width, ctx = canvas.getContext('2d'), img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const px = ((x + 0.5) / s) * 2 - 1, py = 1 - ((y + 0.5) / s) * 2, d = px * px + py * py;
    if (d > 1) continue;
    const pz = Math.sqrt(1 - d);
    const lon = ((lon0 + Math.atan2(px, pz) / RAD + 540) % 360) - 180;
    const lat = Math.asin(py) / RAD;
    const i = image ? 0 : biomeAt(map, lon, lat), at = image && pixelAt(image, lon, lat) * 4;
    let c = image ? image.data.subarray(at, at + 3) : colors[i] ?? colors[0];
    if (covered && !covered(lon, lat)) c = ground ? dimmed(ground.data.subarray(pixelAt(ground, lon, lat) * 4)) : [46, 82, 96];
    else if (levels) c = hasInk(levels[i] ?? levels[0], x / 10, y / 10) ? INK : BLANK;
    const shade = 0.62 + 0.38 * Math.sqrt(pz);
    img.data.set([c[0] * shade, c[1] * shade, c[2] * shade, Math.min(255, (1 - Math.sqrt(d)) * s * 255)], (y * s + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
}
