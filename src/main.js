import { FlatMap } from './flat.js';
import { Globe, drawThumb } from './globe.js';
import { bodySheet } from './checklist.js';
import { LANGUAGES, biomeName, experimentName, hasText, kscName, language, longDate, num, partName, pct, pointsParams, preferredLanguage, setLanguage, stamp, t, tallyParams, time } from './i18n.js';
import { ATMOSPHERE_TOP, KSC, RECOVERY, SITUATIONS, altitudeBand } from './experiments.js';
import { OTHER_MODS, buildState, chancesOf, coverageOf, gainsIn, gathered, mergeDefinitions, planOf, situationsOf, tally } from './model.js';
import { drawMapSheet } from './mapsheet.js';
import { makePdf } from './pdf.js';
import { PROJECTIONS } from './projections.js';
import { makeXlsx } from './xlsx.js';
import { CLASSES, ORBIT_COLORS, PALETTES, classColor, classOf, isGpl, isSequential, boxColors, orbitColorFor, paletteById, parseGpl, shownClass } from './palettes.js';
import { courseOf, groundAt, viewFrom } from './orbits.js';
import { drawOrbits, drawRings, drawTilt, placeOrbits, placeTracks, drawSystem, nearness, placeRings, placeSystem, DOT, reachOf, ringAt, ringScale } from './rings.js';
import { BIOME_BIT, ORE_COLOR, altitudeAt, dimmed, heightSteps, maskOf, paintRelief, pictureOf, pixelAt } from './relief.js';
import { LAYERS, coveragePercent, isCovered } from './scansat.js';
import { decodeShare, encodeShare, isConfig, makeConfig, parseConfig, serialize } from './share.js';
import { parseAny } from './sfs.js';
import { hasInstrument, isShown, knownSites, marksOf, orbitersOf, placeLabels, sitesOf } from './sites.js';
import * as sources from './sources.js';
import { countVisit } from './visits.js';
import { released, version } from '../package.json';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  node.append(...children);
  return node;
};
/** Texte traduit vers nœuds : `entre accents graves` devient un <code>. */
const rich = (text) => text.split('`').map((part, i) => (i % 2 ? el('code', { textContent: part }) : part));
/** Élément dont le texte suit la langue (voir applyLanguage). */
const label = (tag, key, props = {}) => el(tag, { ...props, textContent: t(key), data: { i18n: key } });
const modName = (mod) => (mod === OTHER_MODS ? t('otherMods') : mod);
const join = (parts) => parts.join(t('sep'));

const PLAIN = { Sun: [244, 196, 72], Jool: [112, 158, 58] };

// ---- État ----
const KEY = `ksp-globe-v1${sources.CHANNEL}`;
const store = { manual: {}, definitions: [], names: {}, choices: {}, complete: false, palette: 'green', palettes: [], reversed: false, orbitColor: null, flat: false, sites: {}, spoilers: false, mapSpoilers: false, scanSpoilers: null, lang: null, view: {}, save: null, example: false };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) Object.assign(store, saved, { save: saved.save && { ...saved.save, subjects: new Map(saved.save.subjects), aboard: new Map(saved.save.aboard), coverage: new Map(saved.save.coverage) } });
  // Réglage des versions précédentes : liste de contenus masqués, commune à toutes les parties.
  if (store.hidden?.length && store.save) store.choices[store.save.title] ??= Object.fromEntries(store.hidden.map((x) => [x, false]));
  delete store.hidden;
} catch { /* stockage absent ou illisible : on repart de zéro */ }
store.scanSpoilers ??= store.mapSpoilers; // avant, un seul choix pour les vues Biomes et SCANsat
// Vue venue d'un lien (« view » : affichage seul, « link » : avec progression) ou d'un fichier (« file »).
// `own` garde ce qui appartient au visiteur : c'est lui qui est enregistré, jamais ce qui est montré.
const SETTINGS = ['lang', 'palette', 'palettes', 'reversed', 'orbitColor', 'flat', 'sites', 'spoilers', 'mapSpoilers', 'scanSpoilers', 'view'];
const DATA = ['manual', 'definitions', 'names', 'choices', 'complete', 'save', 'example'];
let guest = null, suffix = '';
const readOnly = () => !!guest && guest.kind !== 'view';
function enterGuest(kind, data) {
  const keys = kind === 'view' ? SETTINGS : [...SETTINGS, ...DATA];
  if (guest) Object.assign(store, guest.own);
  guest = { kind, own: Object.fromEntries(keys.map((k) => [k, store[k]])) };
  Object.assign(store, data);
}
function persist() {
  try {
    const mine = { ...store, ...guest?.own };
    if (mine.example) Object.assign(mine, { save: null, example: false }); // la partie fictive n'est pas à garder
    localStorage.setItem(KEY, JSON.stringify(serialize(mine)));
  } catch { /* navigation privée ou quota : la page reste utilisable */ }
}

const bodies = await (await fetch('data/bodies.json')).json();
const opened = await decodeShare(location.hash, bodies).catch((error) => ({ body: location.hash.slice(1).split('&')[0], error }));
if (opened.view) {
  enterGuest(opened.data ? 'link' : 'view', { ...opened.view, ...opened.data });
  suffix = opened.suffix;
}
/** Langue choisie dans les options ; sans choix, celle du navigateur. */
const useLanguage = () => setLanguage(store.lang || preferredLanguage(navigator.languages));
useLanguage();
translatePage();
const maps = {}, shapes = {};
let current = 'Kerbin', biome = null, mode, layer, state;
let situation = null; // couche d'altitude de la vue Avancement (identifiant de SITUATIONS), ou null pour tout
const MODES = ['visual', 'progress', 'biomes', 'scan'];
const MAP_SITUATIONS = SITUATIONS.map((x) => x.id).filter((id) => id !== 'SrfSplashed'); // Amerri ne concerne que quelques biomes
function restoreView() {
  // Vue Altimétrie, un temps séparée : devenue une couche du menu SCANsat.
  if (store.view.mode === 'height') store.view = { ...store.view, mode: 'scan', layer: 1 };
  layer = LAYERS.find((l) => l.bit === store.view.layer)?.bit ?? LAYERS[0].bit;
  mode = MODES.includes(store.view.mode) ? store.view.mode : 'progress';
  situation = MAP_SITUATIONS.includes(store.view.situation) ? store.view.situation : null;
}
restoreView();

const body = () => bodies.find((b) => b.name === current);
const manual = () => (store.manual[store.save?.title ?? ''] ??= {});
const choices = () => (store.choices[store.save?.title ?? ''] ??= {});
const ofBiome = (name, b) => state.subjects.get(name).filter((s) => s.biome === b && !s.ksc);
const ofKsc = (b) => state.subjects.get('Kerbin').filter((s) => s.ksc && s.biome === b);

function colorsFor(b, m = mode) {
  if (b.biomes.length && picture(m, b) === 'ore') return b.biomes.map(() => ORE_COLOR);
  if (m !== 'progress') return b.biomes.length ? b.biomes.map((x) => x.color) : [PLAIN[b.name]];
  return ratios(b).map((r) => classColor(palette(), shown(classOf(r))));
}
const shown = (level) => shownClass(level, store.reversed);
const palette = () => paletteById(store.palette, store.palettes);
/** Relevés de la couche d'altitude choisie ; tous dans les autres vues. */
const inLayer = (list, m = mode) => (m === 'progress' && situation ? list.filter((s) => s.sit === situation) : list);
const ratios = (b) => (b.biomes.length ? b.biomes.map((x) => ofBiome(b.name, x.name)) : [state.subjects.get(b.name)]).map((list) => tally(inLayer(list, 'progress')).ratio);
const levelsFor = (b, m = mode) => (m === 'progress' && palette().patterns ? ratios(b).map((r) => shown(classOf(r))) : null);

/** Tranches de la légende, dans l'ordre d'avancement. */
const rampSteps = () => CLASSES.map(([from, to], level) => ({
  label: to ? t('range', { a: num(from), b: pct(to) }) : pct(from), index: shown(level),
}));

const swatchStep = (label, color) => {
  const box = el('i');
  box.style.background = `rgb(${color})`;
  return el('span', { className: 'step' }, box, label);
};
const heightLegend = (relief) => heightSteps(relief.scale, relief.ocean).map((s) => ({ label: s.sea ? t('sea') : t(s.more ? 'metersMore' : 'meters', { n: num(s.meters) }), color: s.color }));
const VEIL = [33, 74, 89]; // teinte des zones non scannées tant que le visuel n'est pas chargé, comme dans le shader de globe.js
const oreLegend = () => [{ label: t('ore'), color: ORE_COLOR }];
/** Légende, barres et cases suivent le jeu de couleurs choisi, et son inversion. */
function applyPalette() {
  const p = palette(), css = (c) => `rgb(${c})`, root = document.documentElement.style, { done, part, light } = boxColors(p, store.reversed);
  root.setProperty('--done', css(done));
  root.setProperty('--part', css(part));
  document.documentElement.classList.toggle('pale', light);
  root.setProperty('--craft', css(ORBIT_COLORS[store.orbitColor] ?? ORBIT_COLORS[orbitColorFor(p)]));
  root.setProperty('--craft-auto', css(ORBIT_COLORS[orbitColorFor(p)]));
  renderRamp();
}
function renderRamp() {
  const p = palette(), css = (c) => `rgb(${c})`, relief = picture() === 'height' && surfaceOf(current, 'height');
  const swatches = relief ? heightLegend(relief) : picture() === 'ore' && body().biomes.length ? [...oreLegend(), { label: t('notMapped'), color: groundColor() }] : null;
  $('ramp').hidden = mode !== 'progress' && !swatches;
  $('ramp').classList.toggle('pair', swatches?.length === 2);
  $('ramp').replaceChildren(...(swatches ? swatches.map((s) => swatchStep(s.label, s.color)) : rampSteps().map(({ label: text, index: i }) => {
    const box = el('i', { className: p.patterns ? `p${i}` : '' });
    if (!p.patterns) box.style.background = css(classColor(p, i));
    return el('span', { className: 'step' }, box, text);
  })));
}

/** Textes fixes : tout élément marqué data-i18n (contenu) data-i18n-label (nom accessible) ou data-i18n-title (infobulle). */
function translatePage() {
  const { id } = language();
  document.documentElement.lang = id === 'zh' ? 'zh-Hans' : id;
  document.title = t('title');
  for (const node of document.querySelectorAll('[data-i18n]')) node.replaceChildren(...rich(t(node.dataset.i18n)));
  for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', t(node.dataset.i18nLabel));
  for (const node of document.querySelectorAll('[data-i18n-title]')) node.title = t(node.dataset.i18nTitle);
  // Midi : sans heure, la date serait lue en temps universel et reculerait d'un jour en Amérique.
  $('version').textContent = `v ${version.replace(/\.0$/, '')} · ${longDate(`${released}T12:00`)}`;
}
function applyLanguage() {
  useLanguage();
  translatePage();
  renderPalettes();
  applyPalette();
  refresh();
  render();
  showStatus();
  renderGuest();
}

const scanned = () => !!store.save?.coverage?.size && state.mods.includes('SCANsat');
const BLANK = new Uint16Array(360 * 180);
/** Couche SCANsat qui limite la vue, ou 0 si tout est visible. Un astre sans sol n'a rien à voiler. */
const layerBit = (m = mode) => (m === 'scan' ? layer : m === 'biomes' ? BIOME_BIT : 0);
const veilBit = (b, m = mode) => (b.biomes.length ? maskOf(layerBit(m), m === 'scan' ? store.scanSpoilers : store.mapSpoilers) : 0);
/** Rien de scanné pour cette vue : le visuel remplace le globe vide. */
const isBare = (b, m = mode) => { const veil = veilBit(b, m); return !!veil && !coverageOf(store.save, b.name)?.percent[veil]; };
/** Filtre (lon, lat) des zones visibles, ou null si tout l'est. */
function visible(b, m = mode) {
  const veil = veilBit(b, m), cells = veil && coverageOf(store.save, b.name)?.cells;
  return veil ? (lon, lat) => !!cells && isCovered(cells, veil, lon, lat) : null;
}

// ---- Altimétrie et visuel ----
/** Image à montrer : 'progress', 'biomes', 'height', 'ore' ou 'visual'. */
const picture = (m = mode, b = body()) => (isBare(b, m) ? 'visual' : m === 'scan' ? pictureOf(layer) : m);
const isSurface = (p) => p === 'height' || p === 'visual';
const surfaces = new Map(); // dernières images préparées ; 8 Mo chacune, donc peu à la fois
let scales = null;
const surfaceOf = (name, m) => surfaces.get(`${name}/${m}`) ?? null;
async function loadSurface(b, m) {
  if (!isSurface(m) || !b.biomes.length) return null;
  const id = `${b.name}/${m}`;
  if (!surfaces.has(id)) {
    scales ??= fetch('data/maps/scales.json').then((r) => r.json()).catch((e) => { scales = null; throw e; });
    const scale = (await scales)[b.name], { width, height, data } = await readImage(`data/maps/${b.name}_${m}.webp`);
    let image = { width, height, data };
    if (m === 'height') {
      const relief = { width, height, scale, ocean: b.ocean, gray: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]) };
      image = { ...relief, data: paintRelief(relief) };
    }
    surfaces.set(id, image);
    if (surfaces.size > 6) surfaces.delete(surfaces.keys().next().value);
  }
  return surfaces.get(id);
}
/** Voile du globe. Total tant que l'image n'est pas prête, sinon les biomes apparaîtraient un instant. */
function veilGlobe() {
  const b = body(), waiting = isSurface(picture()) && b.biomes.length && !surfaceOf(b.name, picture()), veil = veilBit(b);
  globe.setCoverage(waiting ? BLANK : veil && !isBare(b) ? coverageOf(store.save, b.name).cells : null, veil || layerBit());
}
/** Sous les zones pas encore scannées, le visuel de l'astre plutôt qu'un fond uni. */
async function showGround(b) {
  const under = !!veilBit(b) && !isBare(b);
  globe.setGround(under ? surfaceOf(b.name, 'visual') : null);
  if (!under || surfaceOf(b.name, 'visual')) return;
  const image = await loadSurface(b, 'visual');
  if (current !== b.name || !veilBit(b) || isBare(b)) return;
  globe.setGround(image);
  renderRamp();
}
/** Teinte moyenne du fond, pour la légende. */
function groundColor() {
  const image = surfaceOf(current, 'visual'), sum = [0, 0, 0];
  if (!image) return VEIL;
  const step = Math.floor(image.data.length / 4 / 2000);
  for (let i = 0; i < 2000; i++) for (let k = 0; k < 3; k++) sum[k] += image.data[i * step * 4 + k] / 2000;
  return dimmed(sum).map(Math.round);
}
/** Affiche la carte voulue dès qu'elle est prête, si la vue n'a pas changé entre-temps. */
async function showSurface() {
  const b = body(), m = picture(), ready = surfaceOf(b.name, m);
  globe.setSurface(ready);
  showGround(b).catch(fail);
  if (ready || !isSurface(m) || !b.biomes.length) return;
  try {
    await loadSurface(b, m);
    if (current === b.name && picture() === m) { globe.setSurface(surfaceOf(b.name, m)); veilGlobe(); renderRamp(); }
  } catch (e) { fail(e); }
}

// ---- Globe ----
function placeTip(e) {
  const tip = $('tip'), stage = document.querySelector('.stage').getBoundingClientRect();
  const left = Math.min(e.clientX - stage.left + 16, globe.canvas.clientWidth - tip.offsetWidth - 8);
  tip.style.transform = `translate(${left}px, ${Math.max(8, e.clientY - stage.top - tip.offsetHeight - 12)}px)`;
}
let settled = ''; // place et taille du globe pour lesquelles anneaux, altitudes et satellites sont posés
/** À appeler quand ce qui entoure le globe a changé. */
function touch() { settled = ''; globe.dirty = true; }
const VIEW = {
  onHover(hit, e) {
    const tip = $('tip');
    tip.hidden = !hit;
    if (!hit) return;
    const b = body(), x = b.biomes[hit.index];
    const sum = tally(inLayer(x ? ofBiome(b.name, x.name) : state.subjects.get(b.name)));
    const site = siteNear(e), hidden = isHidden(b, hit), relief = picture() === 'height' && surfaceOf(b.name, 'height'), meters = relief && altitudeAt(relief, hit.lon, hit.lat);
    tip.replaceChildren(...(site ? [el('b', { textContent: siteName(site) })] : []), el(site ? 'span' : 'b', { textContent: !hidden && x ? biomeName(x) : b.display }), ...(site ? [el('br')] : []),
      hidden ? t('notMapped')
        : relief ? (meters === null ? t('sea') : t('altitude', { n: num(Math.round(meters / 10) * 10) })) : picture() === 'ore' && x ? t('oreHere') : t('doneOf', tallyParams(sum)), el('br'),
      join([t(hit.lat < 0 ? 'latSouth' : 'latNorth', { n: Math.abs(hit.lat) }), t(hit.lon < 0 ? 'lonWest' : 'lonEast', { n: Math.abs(hit.lon) })]));
    placeTip(e);
  },
  onPick(hit, e) {
    const near = siteNear(e);
    if (near?.type) return showVessel(near, { x: e.clientX, y: e.clientY });
    if (!hit && !isFlat) {
      const r = globe.canvas.getBoundingClientRect(), { x, y, r: size } = globe.disc();
      const id = mode === 'progress' && $('rings').style.opacity > 0 && isNear() && ringAt(e.clientX - r.left - x, e.clientY - r.top - y, size, altitudes(), scaleOf(body()));
      if (id) return chooseAltitude(id);
    }
    const x = hit && !isHidden(body(), hit) && body().biomes[hit.index];
    select(x ? { biome: x.name } : null);
  },
  /** À chaque image : ce qui tourne avec le globe. Le reste seulement si le globe a changé de place ou de taille, ou après touch(). Ne rien mesurer dans la page ici : cela ferait refaire la mise en page à chaque image. */
  onView() {
    if (!globe.disc()) return; // page pas encore mise en place
    placeSites();
    if (isFlat) { $('orbits').style.clipPath = globe.clip(); placeTracks($('orbits'), globe.frame(), (lon, lat) => globe.project(lon, lat)); placeOverview(); return; }
    placeCrafts();
    placeAxis();
    placeMoons(!settled);
    const { x, y, r, w, h } = globe.disc(), now = [x, y, r, w, h].map((v) => v.toFixed(2)).join();
    if (now === settled) return;
    const fresh = !settled; // après touch() : tailles et images à relire ; pendant un zoom, non
    settled = now;
    placeAltitudes(fresh);
    placeOverview();
  },
};
/** Carte plane (2D) ou globe (3D), créés au besoin : le navigateur n'a pas à savoir faire de la 3D pour la vue 2D. */
const views = {};
function viewOf(flat) {
  if (flat) return (views.flat ??= new FlatMap($('flat'), VIEW));
  return (views.globe ??= new Globe($('globe'), VIEW));
}
let globe, isFlat;
function openView(flat) {
  let next;
  $('flat').hidden = !flat;
  $('globe').hidden = flat;
  try { next = viewOf(flat); } catch (error) {
    if (flat) throw error;
    console.warn(error); // pas de WebGL : la carte plane reste possible
    openView(true);
    return false;
  }
  globe?.sleep();
  [globe, isFlat] = [next, flat];
  document.body.classList.toggle('flat', flat);
  Object.assign($('altitudes').style, { opacity: '', visibility: '' });
  $('orbits').style.clipPath = '';
  $('to-flat').ariaPressed = String(flat);
  $('to-globe').ariaPressed = String(!flat);
  globe.wake();
  return true;
}
openView(!!store.flat);
function chooseView(flat) {
  if (flat === isFlat) return;
  const done = openView(flat);
  if (done) { store.flat = flat; persist(); } else info(() => t('no3D'), true);
  redrawView();
}
/** Redonne à la vue qui s'ouvre tout ce que l'autre affichait. */
function redrawView() {
  setInset();
  fillStage();
  globe.setMap(maps[current] ?? null);
  drawn = null;
  showMoons();
  showSites();
  render();
}
$('to-flat').addEventListener('click', () => chooseView(true));
$('to-globe').addEventListener('click', () => chooseView(false));
/** Grand écran : fiche à droite du globe. Sinon, elle glisse par-dessus. */
const wide = matchMedia('(min-width: 901px)');
const setInset = () => (wide.matches ? globe.setInset(80, 130) : globe.setInset(0, 0));
wide.addEventListener('change', () => { setInset(); enlarge(false); });
setInset();
/** Petit écran : la carte prend toute la hauteur, seule la ligne du nom de l'astre reste. */
const enlarged = () => document.body.classList.contains('enlarged');
const scaleOf = (b) => ringScale(b, ATMOSPHERE_TOP[b.name]);
/** Le globe laisse la place de ses anneaux : plus petit quand l'espace proche est vaste (Jool, Eve). */
const fillStage = () => globe.setFill(enlarged() && mode !== 'progress' ? 0.92 : Math.min(0.62, 0.94 / scaleOf(body()).outer));
function enlarge(on) {
  document.body.classList.toggle('enlarged', on);
  $('enlarge').setAttribute('aria-pressed', String(on));
  if (on) scrollTo(0, 0);
  fillStage();
}
// Un appui bascule ; glisser vers le bas agrandit, vers le haut réduit.
// Un glissement au doigt n'est suivi d'aucun clic, à la souris si : `swiped` évite de compter deux fois.
let pulled = 0;
let swiped = false;
$('enlarge').addEventListener('pointerdown', (e) => {
  pulled = e.clientY;
  swiped = false;
  $('enlarge').setPointerCapture(e.pointerId);
});
$('enlarge').addEventListener('pointerup', (e) => {
  const way = e.clientY - pulled;
  swiped = Math.abs(way) > 12;
  if (swiped) enlarge(way > 0);
});
$('enlarge').addEventListener('click', (e) => {
  if (!swiped || !e.detail) enlarge(!enlarged());
  swiped = false;
});

// ---- Altitudes ----
/** Altitudes de l'astre affiché, du sol vers l'espace. */
const altitudes = () => MAP_SITUATIONS.filter((id) => state.subjects.get(current).some((s) => s.sit === id));
/** `null` : toutes les altitudes. Choisir de nouveau la même altitude y revient aussi. */
function chooseAltitude(id) {
  situation = situation === id ? null : id;
  if (biome) biome = null, highlight();
  const focus = document.activeElement?.closest('#altitudes');
  render();
  if (focus) $('altitudes').querySelector(`[data-sit=${id ?? 'all'}]`)?.focus();
}
// Coupures permises dans les noms de situation et d'expérience, pour les colonnes et boutons étroits.
const SYLLABLES = ['Ge-landet', 'ge-landet', 'Welt-raum', 'flie-gend', 'Aterri-zado', 'Ameri-zado', 'Volan-do', 'espa-cio',
  'Material-untersuchung', 'Beschleunigungs-messer', 'Atmosphären-analyse'].map((w) => [w.replace('-', ''), w.replace('-', '\u00ad')]);
const soften = (text) => SYLLABLES.reduce((name, [word, cut]) => name.replace(word, cut), text);
const sitName = (id) => soften(t(`sit.${id}`));
/** Anneaux et boutons : vue Avancement seulement, les autres vues n'en dépendent pas. */
function renderAltitudes() {
  const b = body(), on = mode === 'progress', all = state.subjects.get(current);
  $('altitudes').hidden = !on;
  $('rings').style.display = on ? '' : 'none';
  if (!on) return;
  const sums = altitudes().map((id) => ({ id, ...tally(all.filter((s) => s.sit === id)) }));
  drawRings($('rings'), { levels: sums.map((s) => ({ id: s.id, ratio: s.done / s.total })), scale: scaleOf(b), selected: situation });
  const choice = (id, { done, total }, ...title) => {
    const button = el('button', { ariaPressed: String(id === situation), data: { sit: id ?? 'all' } }, ...title, el('span', { textContent: `${num(done)} / ${num(total)}` }));
    button.addEventListener('click', () => chooseAltitude(id));
    return button;
  };
  $('altitudes').replaceChildren(choice(null, tally(all), el('b', { textContent: t('layerEvery') })),
    ...sums.map((s) => choice(s.id, s, el('b', { textContent: sitName(s.id) }), el('span', { textContent: bandText(b, s.id) || t('onGround') }))));
  touch();
}
let tallest = 0; // hauteur de la plus haute étiquette d'altitude, mesurée une fois pour toutes les images d'un zoom
function placeAltitudes(fresh) {
  const disc = globe.disc();
  if (fresh) tallest = Math.max(0, ...[...$('altitudes').children].map((label) => label.offsetHeight));
  $('altitudes').style.opacity = wide.matches && disc ? nearness(disc, scaleOf(body())) : '';
  $('altitudes').style.visibility = $('altitudes').style.opacity === '0' ? 'hidden' : '';
  if (disc && mode === 'progress') placeRings($('rings'), disc, disc.room, scaleOf(body()), wide.matches ? [...$('altitudes').children] : [], tallest);
}

/** Zone masquée par le choix de ne pas dévoiler les biomes. */
const isHidden = (b, { lon, lat }) => visible(b)?.(lon, lat) === false;

// ---- Bases de Kerbin, sites cachés, drapeaux et repères de la partie ----
const siteName = (s) => (s.key ? t(s.key) : s.name || t(s.id)) + (s.n ? ` ${s.n}` : '');
const MARK_COLORS = { flags: '#c2570c', waypoints: '#6b3fc4', landed: '#0b6a9c' }; // comme dans style.css
/** Drapeaux, repères et véhicules de l'astre, sans les véhicules dépourvus d'instrument si le joueur l'a demandé. */
const wanted = (v) => !v.type || !store.sites?.scienceOnly || hasInstrument(v);
const marksHere = () => marksOf(store.save, current).filter(wanted);
const orbitersHere = () => orbitersOf(store.save, body()).filter(wanted);
const shownSites = () => [...marksHere(), ...knownSites(current, store.spoilers, state.veiled)].filter((s) => isShown(s, store.sites));
let siteWidths = {}; // largeur de chaque nom, mesurée une fois
document.fonts.ready.then(() => { siteWidths = {}; touch(); });
/** Points et étiquettes posés sur le globe, recalculés à chaque image dessinée. */
function placeSites() {
  $('sites').style.visibility = isNear() ? '' : 'hidden';
  const marks = [...$('sites').children].map((node) => ({ node, width: (siteWidths[node.textContent] ??= node.firstChild.offsetWidth), at: globe.project(Number(node.dataset.lon), Number(node.dataset.lat)) }));
  for (const { node, at } of marks) {
    node.hidden = !at;
    if (at) node.style.transform = `translate(${at.x}px, ${at.y}px)`;
  }
  const seen = marks.filter((m) => m.at);
  const sides = placeLabels(seen.map(({ at, width }) => ({ ...at, width })), { gap: 11, height: 18, right: globe.disc()?.w });
  seen.forEach(({ node }, i) => { node.classList.toggle('left', sides[i] < 0); node.classList.toggle('bare', !sides[i]); });
}
/** Globe assez grand pour lire ses repères et ses anneaux ; sinon, place aux satellites. */
const isNear = () => { if (isFlat) return true; const disc = globe.disc(); return !disc || nearness(disc, scaleOf(body())) > 0; };
const moonsOf = (b) => bodies.filter((x) => x.parent === b.name);
let steps = []; // rayons que montre le bouton de la vue éloignée, l'un après l'autre
let moons = []; // [{ here, body, node, canvas }], `here` étant la position en rayons du globe : satellites de l'astre affiché, puis l'astre lui-même, qui remplace le globe devenu trop petit
/** Vue éloignée de l'astre affiché. Un satellite ouvre sa page ; l'astre au centre ramène au globe. */
function showMoons() {
  const b = body(), list = moonsOf(b), scale = scaleOf(b), reach = reachOf(b, list, scale);
  const courses = list.map((m) => courseOf(m.orbit, b, store.save?.time ?? 0)); // sans partie : position au début du jeu
  const spots = drawSystem($('system-lines'), list, courses, scale, reach, !!b.soi);
  const button = (x, here, go) => {
    const canvas = el('canvas', { width: 96, height: 96 }), node = el('button', { hidden: true, title: x.display, ariaLabel: x.display }, canvas, el('span', { textContent: x.display }));
    node.addEventListener('click', go);
    return { here, body: x, node, canvas };
  };
  moons = [...list.map((m, i) => button(m, spots[i].here, () => openBody(m.name))), button(b, [0, 0, 0], () => globe.zoom(0))]; // l'astre en dernier
  $('system').replaceChildren(...moons.map((m) => m.node), el('p', { hidden: true, textContent: b.soi ? t('influence', { n: num(Math.round(b.soi / 1000)) }) : '' }));
  // Satellites serrés au centre d'une vaste sphère d'influence (Jool, Duna) : d'abord eux, puis toute la sphère.
  const family = Math.max(0, ...spots.map((spot) => spot.far)) * 1.15;
  steps = b.soi && family && family < reach / 3 ? [family, reach] : [reach];
  globe.setReach(reach);
  touch();
}
/** Axe de rotation, effacé quand le globe n'est plus qu'une pastille. */
function placeAxis() {
  const disc = globe.disc(), d = disc && disc.r > 2 * DOT ? globe.axis().map((run) => `M${run.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`).join('') : '';
  for (const path of $('axis').children) path.setAttribute('d', d);
}
/** Satellites là où ils sont dans la partie, tournant avec le globe. Ils apparaissent quand on recule : de près, ils cacheraient la carte. */
function placeMoons(fresh) {
  const disc = globe.disc();
  if (!disc || !moons.length) return;
  if (fresh) for (const { body: m, canvas } of moons) {
    canvas.getContext('2d').clearRect(0, 0, 96, 96);
    canvas.getContext('2d').drawImage(document.querySelector(`[data-body=${m.name}] canvas`), 0, 0, 96, 96);
  }
  const { x, y, r, w, h, room } = disc, b = body(), seen = 1 - nearness(disc, scaleOf(b));
  for (const id of ['system', 'system-lines']) Object.assign($(id).style, { opacity: seen, visibility: seen ? '' : 'hidden' });
  if (!seen) return;
  const facing = globe.facing(), view = viewFrom(...facing);
  placeSystem($('system-lines'), disc, facing);
  const note = $('system').lastChild, edge = globe.reach * r;
  note.hidden = !b.soi || edge > room || r * scaleOf(b).outer > edge * 0.8;
  note.style.transform = `translate(${x}px, ${y + edge - 26}px) translateX(-50%)`;
  const taken = note.hidden ? [] : [[x - 95, y + edge - 28, x + 95, y + edge - 6]], core = Math.max(r, 15); // rayon du globe, ou de la pastille qui le remplace
  const placed = moons.map(({ here, body: m, ...rest }) => {
    const self = m === b, [dx, dy, z] = view(here), size = self ? 30 : Math.max(24, Math.min(90, (2 * r * m.radius) / b.radius));
    return { ...rest, m, self, size, z, px: x + dx * r, py: y + dy * r, away: Math.hypot(dx, dy) * r };
  }).sort((p, q) => q.self - p.self || q.z - p.z); // l'astre, puis du plus proche de l'œil au plus lointain
  const shown = [];
  placed.forEach(({ m, self, node, canvas, size, z, px, py, away }, rank) => {
    const lost = self ? r > DOT : (z < 0 && away < core) || px < 0 || py < 0 || px > w || py > h || shown.some((o) => Math.hypot(o.px - px, o.py - py) < (o.size + size) * 0.3); // derrière le globe, hors du cadre, ou presque caché par un autre
    node.hidden = lost;
    if (lost) return;
    const half = Math.max(size / 2, m.display.length * 4) + 2, top = py + size / 2, name = [px - half, top, px + half, top + 20];
    const free = name[0] > 0 && name[2] < w && name[3] < h && !taken.some((o) => o[0] < name[2] && o[2] > name[0] && o[1] < name[3] && o[3] > name[1]);
    shown.push({ px, py, size });
    taken.push([px - size / 2, py - size / 2, px + size / 2, top], ...(free ? [name] : []));
    node.lastChild.hidden = !free;
    const width = `${size}px`;
    if (canvas.style.width !== width) canvas.style.width = canvas.style.height = width;
    node.style.zIndex = self ? 50 : z < 0 ? 49 - rank : 99 - rank;
    node.style.transform = `translate(${px}px, ${py}px) translate(-50%, -${5 + size / 2}px)`;
  });
}
function placeOverview() {
  const next = isFlat || nextStep(), label = t(isFlat ? 'wholeMap' : !next ? 'overviewBack' : next < globe.reach ? 'overviewMoons' : body().soi ? 'overviewInfluence' : 'overviewSystem');
  $('overview').ariaPressed = String(globe.isFar());
  if ($('overview').title !== label) Object.assign($('overview'), { title: label, ariaLabel: label });
}
/** Prochain recul du bouton, en rayons du globe ; 0 pour revenir au globe. */
const nextStep = () => { const { r, room } = globe.disc(); return steps.find((s) => s * r > room * 1.05) ?? 0; };
// La molette zoome aussi quand le pointeur est sur un astre ou un véhicule.
for (const id of ['system', 'orbits']) $(id).addEventListener('wheel', (e) => { e.preventDefault(); globe.canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
$('overview').addEventListener('click', () => globe.disc() && globe.zoom(isFlat ? 0 : nextStep()));
/** Orbites autour du globe, dans toutes les vues. Une altitude choisie estompe les véhicules qui n'y passent pas. */
let traces = []; // [{ v, group, course }] : orbites dessinées
const traceOf = (v) => traces.find((x) => x.v.name === v.name && x.v.sma === v.sma && x.v.ecc === v.ecc);
function showCrafts() {
  const b = body(), crafts = isShown({ id: 'orbiting' }, store.sites) ? orbitersHere() : [];
  const off = (v) => mode === 'progress' && !!situation && !situationsOf(v, b).includes(situation);
  const courses = crafts.map((v, i) => courseOf(v, b, store.save.time, i));
  const groups = drawOrbits($('orbits'), crafts.map((v, i) => ({ course: courses[i], sma: v.sma / 1000, ecc: v.ecc, icon: VESSEL_ICONS[v.type], off: off(v), works: gainsIn(v, b, state.subjects.get(current)) })), scaleOf(b));
  traces = groups.map((group, i) => ({ v: crafts[i], group, course: courses[i] }));
  groups.forEach((group, i) => {
    const v = crafts[i], badge = group.lastChild, tip = $('tip');
    badge.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      tip.hidden = false;
      tip.replaceChildren(el('b', { textContent: v.name || t('vessel') }), `${t(`vessel.${v.type}`)} · ${orbitText(v)}`, el('br'), ...tiltText(v).flatMap((x) => [x, el('br')]), join(situationsOf(v, b).map((id) => t(`sit.${id}`))));
      placeTip(e);
    });
    badge.addEventListener('pointerleave', () => { tip.hidden = true; });
    badge.addEventListener('click', (e) => { tip.hidden = true; showVessel(v, { x: e.clientX, y: e.clientY }); });
  });
  touch();
}
/** Teinte d'un relevé encore possible : la même dans la bulle de l'instrument et sur la portion d'orbite. Sans situation (SCANsat), toute l'orbite. */
const chanceTint = (sit) => (sit === 'InSpaceHigh' ? '#e8500a' : '#ff9a1f');
/** Fait clignoter les portions d'orbite où ces relevés se font ; sans relevé, tout s'éteint. */
function lightOrbit(v, lines = []) {
  for (const leg of document.querySelectorAll('#orbits .lit')) { leg.classList.remove('lit'); leg.style.removeProperty('--orbit'); }
  const trace = lines.length && traceOf(v);
  $('vessel').classList.toggle('lighting', !!trace); // le voile de la fiche ternirait la teinte
  for (const leg of trace ? trace.group.querySelectorAll('[data-leg]') : []) {
    const line = lines.find((l) => !l.sit || l.sit === leg.dataset.leg);
    if (line) { leg.classList.add('lit'); leg.style.setProperty('--orbit', chanceTint(line.sit)); }
  }
}
$('vessel').addEventListener('close', () => lightOrbit());
function placeCrafts() {
  const disc = globe.disc();
  if (disc) placeOrbits($('orbits'), disc, disc.room, scaleOf(body()), globe.facing());
}
function siteNear(e) {
  if (!isNear()) return null;
  const r = globe.canvas.getBoundingClientRect();
  const near = shownSites().map((s) => { const p = globe.project(s.lon, s.lat); return { s, d: p ? Math.hypot(p.x + r.left - e.clientX, p.y + r.top - e.clientY) : Infinity }; }).sort((a, b) => a.d - b.d)[0];
  return near?.d < 11 ? near.s : null;
}
function showSites() {
  $('sites').replaceChildren(...shownSites().map((s) => el('div', { className: `site ${s.kind ?? ''}`, data: { lon: s.lon, lat: s.lat } }, el('span', { textContent: siteName(s) }))));
  touch();
}
const altitude = (km) => num(Math.abs(km) < 100 ? km : Math.round(km));
/** Inclinaison, absente des parties lues avant qu'elle soit relevée. */
const tiltText = (v) => (Number.isFinite(v.inc) ? [t('inclination', { n: num(Math.round(v.inc * 10) / 10) })] : []);
const orbitText = (v) => `${altitude(v.low)} × ${altitude(v.high)} km`;
/** Dessin de chaque type de véhicule (attribut `d` d'un tracé, dans un carré de 24). */
const VESSEL_ICONS = {
  Station: 'M9 8h6v8H9zM9 12H7M17 12h-2M2 7h5v10H2zM17 7h5v10h-5zM12 8V4M12 20v-4',
  Ship: 'M12 2c3 2.5 4 6 4 9v6H8v-6c0-3 1-6.500 4-9zM8 12l-4 5v3l4-3M16 12l4 5v3l-4-3M12 20v2M12 8v2',
  Lander: 'M8 4h8l2 5v5H6V9zM6 13l-3 7M18 13l3 7M1.500 20h4M18.500 20h4M10 14l-1 4h6l-1-4M10 8h4',
  Base: 'M2 19h20M4 19v-4a8 8 0 0 1 16 0v4M10 19v-4h4v4M12 7V3',
  Rover: 'M3 11h15l3 4H3zM7 11V6h5M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  Plane: 'M12 2c1 1 1.500 2.500 1.500 4v3.500L22 14v2l-8.500-2v4l2.500 2v1.500L12 21l-4 .5V20l2.500-2v-4L2 16v-2l8.500-4.500V6c0-1.500.5-3 1.500-4z',
  Relay: 'M4 8a9 9 0 0 0 12 12zM10 14l5-5M15 9h.01M15 4a5 5 0 0 1 5 5M5 21h6',
  Probe: 'M9 9h6v6H9zM9 12H7M17 12h-2M2 9h5v6H2zM17 9h5v6h-5zM12 9V6M9 4a4 4 0 0 0 6 0M12 15v4',
};
/** Remplit la fiche d'un véhicule : équipage, instruments, science à bord. */
function fillVessel(v) {
  const part = (title, rows, none) => [el('h3', { textContent: title }), rows.length ? el('ul', {}, ...rows) : el('p', { textContent: none })];
  const row = (name, note) => el('li', {}, name, ...(note ? [el('span', { textContent: note })] : []));
  const gain = (n, note) => el('p', { className: 'gain' }, el('strong', { textContent: t('points', { n: Math.round(n * 10) / 10 }) }), el('span', { textContent: note }));
  const b = bodies.find((x) => x.name === v.body), map = maps[b.name], spot = v.kind === 'landed' && map ? b.biomes[map.data[pixelAt(map, v.lon, v.lat)]] : null, secret = v.kind === 'landed' && isHidden(b, v);
  const chances = new Map(chancesOf(v, b, state.subjects.get(b.name), spot?.name).map((c) => [c.source, c]));
  /** Ligne d'un instrument : orange, avec le détail en infobulle, s'il peut encore rapporter de la science ici. */
  const tool = (name, source, count = 1) => {
    const chance = chances.get(source), label = count > 1 ? `${name} × ${num(count)}` : name;
    if (!chance) return el('li', { textContent: label });
    const button = el('button', { type: 'button' }, label, el('span', { textContent: `+ ${t('points', { n: Math.round(chance.left * 10) / 10 })}` }));
    button.setAttribute('aria-describedby', 'vessel-tip');
    const show = () => {
      const tip = $('vessel-tip'), names = (list) => join(list.map((id) => biomeName(b.biomes.find((x) => x.name === id) ?? { display: id })));
      tip.replaceChildren(...chance.lines.map((l) => el('p', v.kind === 'orbiting' ? { className: 'leg', style: `--tint: ${chanceTint(l.sit)}` } : {}, el('b', { textContent: experimentName(l.exp) }),
        el('span', { textContent: [...(l.sit ? [sitLabel(b, l.sit)] : []), t('pointsLeft', pointsParams(l.left))].join(' · ') }), ...(l.biomes.length && !secret ? [names(l.biomes)] : []))));
      tip.hidden = false;
      if (v.kind === 'orbiting') lightOrbit(v, chance.lines);
      const r = button.getBoundingClientRect(), box = $('vessel').getBoundingClientRect(), beside = [box.right + 8, box.left - tip.offsetWidth - 8].find((x) => x >= 8 && x + tip.offsetWidth <= innerWidth - 8);
      // À côté de la fiche s'il y a la place, sinon sous la ligne, ou au-dessus.
      const top = beside !== undefined ? r.top : r.bottom + 4 + tip.offsetHeight < innerHeight ? r.bottom + 4 : r.top - tip.offsetHeight - 4;
      Object.assign(tip.style, { left: `${beside ?? Math.max(8, (innerWidth - tip.offsetWidth) / 2)}px`, top: `${Math.max(8, Math.min(top, innerHeight - tip.offsetHeight - 8))}px` });
    };
    const hide = () => { $('vessel-tip').hidden = true; lightOrbit(); };
    for (const type of ['pointerenter', 'focus', 'click']) button.addEventListener(type, show);
    for (const type of ['pointerleave', 'blur']) button.addEventListener(type, hide);
    return el('li', { className: 'can' }, button);
  };
  const tools = [...(v.gear ?? []).map((g) => tool(partName(g.part), g.part, g.count)), ...(chances.has('eva') ? [tool(t('kit.eva'), 'eva')] : []), ...(chances.has('crewReport') ? [tool(t('exp.crewReport'), 'crewReport')] : [])];
  $('vessel-tip').hidden = true;
  const trait = (id) => (hasText(`trait.${id}`) ? t(`trait.${id}`) : id);
  $('vessel-icon').firstElementChild.setAttribute('d', VESSEL_ICONS[v.type]);
  $('vessel-name').textContent = v.name || t('vessel');
  $('vessel-place').textContent = [t(`vessel.${v.type}`), v.kind === 'orbiting' ? `${t('inOrbit')} ${orbitText(v)}` : v.splashed ? t('sit.SrfSplashed') : t('onGround'), b.display].join(' · ');
  $('vessel-tilt').hidden = v.kind !== 'orbiting' || !Number.isFinite(v.inc);
  if (!$('vessel-tilt').hidden) {
    drawTilt($('vessel-tilt').firstElementChild, v.inc);
    $('vessel-inc').textContent = `${num(Math.round(v.inc * 10) / 10)}°`;
  }
  $('vessel-body').replaceChildren(...(v.crew ? [
    el('h3', { textContent: t('scienceAboard') }),
    ...(v.reports ? [gain(v.science, t('ifRecovered', { readings: t('readings', { n: v.reports }) }))] : []),
    ...(v.lab ? [gain(v.lab.science, t('labNote', { n: num(Math.round(v.lab.data)) }))] : []),
    ...(v.reports || v.lab ? [] : [el('p', { textContent: t('noScience') })]),
    ...part(`${t('crew')}${v.crew.length ? ` (${v.crew.length})` : ''}`, v.crew.map((k) => row(k.name, trait(k.trait))), t('noCrew')),
    ...part(t('instruments'), tools, t('noInstruments')),
    ...(chances.size ? [el('p', { className: 'hint', textContent: t('chanceHint') })] : []),
  ] : [el('p', { textContent: t('vesselReload') })]));
}
/** Ouvre la fiche. Épinglée, elle reste où elle est et change seulement de véhicule. */
function showVessel(v, at) {
  const dialog = $('vessel');
  shownVessel = v;
  fillVessel(v);
  if (!isPinned()) {
    Object.assign(dialog.style, { margin: '', left: '', top: '' });
    dialog.showModal();
    if (wide.matches) placeVessel(at.x + 14, at.y);
  }
  dialog.scrollTop = 0;
}
let shownVessel = null;
const isPinned = () => $('vessel').open && !$('vessel').matches(':modal');
/** Pose la fiche à ce point, ramenée dans la fenêtre. */
function placeVessel(x, y) {
  const dialog = $('vessel'), fit = (v, size, room) => `${Math.max(8, Math.min(v, room - size - 8))}px`;
  Object.assign(dialog.style, { margin: '0', left: fit(x, dialog.offsetWidth, innerWidth), top: fit(y, dialog.offsetHeight, innerHeight) });
}
/** Après un changement de partie, de réglage ou de langue : la fiche épinglée suit, ou se ferme si le véhicule n'existe plus. */
function refreshVessel() {
  if (!isPinned()) return;
  const { kind, name, type, body: home } = shownVessel, b = bodies.find((x) => x.name === home);
  const same = [...marksOf(store.save, home), ...orbitersOf(store.save, b)].filter((v) => v.kind === kind && v.name === name && v.type === type);
  const v = same.find((x) => x.sma === shownVessel.sma && x.lat === shownVessel.lat && x.lon === shownVessel.lon) ?? same[0];
  if (!v) return $('vessel').close();
  shownVessel = v;
  fillVessel(v);
}
/** Épinglée, la fiche n'est plus modale : on peut se servir du reste de la page. */
$('vessel-pin').addEventListener('click', () => {
  const dialog = $('vessel'), { left, top } = dialog.getBoundingClientRect(), scroll = dialog.scrollTop, pin = !isPinned();
  dialog.close();
  if (pin) dialog.show(); else dialog.showModal();
  $('vessel-pin').ariaPressed = String(pin);
  placeVessel(left, top);
  dialog.scrollTop = scroll;
  $('vessel-pin').focus();
});
$('vessel').addEventListener('close', () => { if (!$('vessel').open) $('vessel-pin').ariaPressed = 'false'; }); // l'évènement arrive après coup : la fiche a pu rouvrir
$('vessel').addEventListener('keydown', (e) => { if (e.key === 'Escape' && isPinned()) { e.stopPropagation(); $('vessel').close(); } });
{ // Déplacement par l'en-tête, à la souris ou au doigt.
  const head = $('vessel').querySelector('.head');
  let grip = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button')) return;
    const r = $('vessel').getBoundingClientRect();
    grip = [e.clientX - r.left, e.clientY - r.top];
    head.setPointerCapture(e.pointerId);
    $('vessel-tip').hidden = true;
    lightOrbit();
  });
  head.addEventListener('pointermove', (e) => { if (grip) placeVessel(e.clientX - grip[0], e.clientY - grip[1]); });
  for (const type of ['pointerup', 'pointercancel']) head.addEventListener(type, () => { grip = null; });
  addEventListener('resize', () => { if ($('vessel').open && $('vessel').style.margin) { const r = $('vessel').getBoundingClientRect(); placeVessel(r.left, r.top); } });
}
/** Dessins du menu « Artefacts », ceux des repères du globe (attribut `d` d'un tracé, dans un carré de 24). */
const KIND_ICONS = {
  sites: 'M18 12a6 6 0 1 1-12 0a6 6 0 0 1 12 0z',
  flags: 'M6 21V4h12l-3 4 3 4H6',
  waypoints: 'M12 4l8 8-8 8-8-8z',
  landed: 'M6 6h12v12H6z',
  orbiting: 'M15 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0zM2.9 16.2c1.3 2.5 6.5 1.7 11.5-1.2s8-6.7 6.7-9.2-6.5-1.7-11.5 1.2-8 6.7-6.7 9.2z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
};
function icon(d) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS(svg.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true })) svg.setAttribute(k, v);
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}
function showList(open) {
  $('sites-list').hidden = !open;
  $('list-toggle').ariaExpanded = String(open);
}
/** Menu « Artefacts » de l'astre affiché : bases ou sites cachés (en groupe, puis un par un), drapeaux, repères, véhicules. */
function renderSites() {
  const home = current === 'Kerbin', known = knownSites(current, store.spoilers, state.veiled), left = sitesOf(current).length - known.length;
  const marks = marksHere(), kinds = ['flags', 'waypoints', 'landed'].map((id) => ({ id, of: marks.filter((m) => m.id === id) }));
  const boxes = [], chips = [];
  const show = (ids, on) => { store.sites = { ...store.sites, ...Object.fromEntries(ids.map((id) => [id, on])) }; persist(); update(); showSites(); showCrafts(); };
  /** Case qui commande un ou plusieurs éléments ; à moitié cochée si certains seulement sont affichés. */
  const check = (ids, name = '') => {
    const input = el('input', { type: 'checkbox', disabled: !ids.length, ariaLabel: name || null }); // rien sur cet astre : case grisée, vide
    input.addEventListener('change', () => show(ids, input.checked));
    boxes.push({ input, ids });
    return input;
  };
  const box = (text, note, ids, look = '') => el('label', { className: look }, check(ids), el('span', {}, text, ...(note ? [' ', el('span', { className: 'auto', textContent: note })] : [])));
  /** Bouton d'un groupe dans la ligne du menu : montre ou masque tout le groupe, avec son nom en infobulle. */
  const kind = (id, name, ids, count) => {
    const button = el('button', { disabled: !ids.length, title: `${name} (${count})`, ariaLabel: `${name} (${count})` }, icon(KIND_ICONS[id]), ...(count ? [el('i', { textContent: count })] : []));
    button.addEventListener('click', () => show(ids, button.ariaPressed !== 'true'));
    chips.push({ button, ids });
    return button;
  };
  function update() {
    for (const { button, ids } of chips) {
      const on = ids.map((id) => isShown({ id }, store.sites));
      button.ariaPressed = on.length && on.every(Boolean) ? 'true' : on.some(Boolean) ? 'mixed' : 'false';
    }
    for (const { input, ids } of boxes) {
      const on = ids.map((id) => isShown({ id }, store.sites));
      input.checked = on.length > 0 && on.every(Boolean);
      input.indeterminate = !input.checked && on.some(Boolean);
    }
  }
  /** Base, drapeau, repère ou véhicule posé : un clic l'amène face à l'écran, et l'affiche s'il était masqué. Un véhicule ouvre aussi sa fiche. */
  const goTo = (m) => {
    const button = el('button', { className: 'go', textContent: siteName(m), title: t('turnTo', { name: siteName(m) }) });
    button.addEventListener('click', () => {
      if (!isShown(m, store.sites)) { store.sites = { ...store.sites, [m.id]: true }; persist(); update(); showSites(); }
      globe.turnTo(m.lon, m.lat);
      if (!wide.matches) showList(false); // sur téléphone, la liste cache le globe
      if (m.type) showVessel(m, { x: globe.canvas.getBoundingClientRect().left + ((isFlat && globe.project(m.lon, m.lat)) || globe.disc()).x + 10, y: besideList().y }); // à droite du véhicule, amené au centre du globe
    });
    return button;
  };
  /** Groupe replié au départ : la case commande tout le groupe, la flèche montre ou cache son contenu. */
  const group = (id, name, ids, count, content) => {
    const head = box(name, `(${count})`, ids);
    if (!content.length) return el('div', { className: 'group' }, head);
    const list = el('div', { id: `fold-${id}`, hidden: !unfolded.has(`menu.${id}`) }), arrow = el('button', { className: 'fold', ariaLabel: name, ariaExpanded: String(!list.hidden) });
    list.append(...content);
    arrow.setAttribute('aria-controls', list.id);
    arrow.addEventListener('click', () => {
      list.hidden = !list.hidden;
      arrow.ariaExpanded = String(!list.hidden);
      if (list.hidden) unfolded.delete(`menu.${id}`); else unfolded.add(`menu.${id}`);
    });
    return el('div', {}, el('div', { className: 'group' }, head, arrow), list);
  };
  const orbiters = orbitersHere(), besideList = () => { const r = $('sites-list').getBoundingClientRect(); return { x: r.right, y: r.top }; };
  const openOrbiter = (v) => {
    const button = el('button', { className: 'go', textContent: v.name || t('vessel') });
    button.addEventListener('click', () => {
      // Véhicule caché derrière l'astre : on tourne le globe jusqu'à lui, un peu de côté pour que son orbite reste lisible.
      const trace = traceOf(v);
      if (trace?.group.lastChild.style.display === 'none') { const { lon, lat } = groundAt(trace.course, trace.course.now); globe.turnTo(lon - 30, lat > 0 ? lat - 20 : lat + 20); }
      showVessel(v, besideList());
    });
    return button;
  };
  const ids = known.map((s) => s.id), veiled = left ? [el('p', { className: 'auto', textContent: t(home ? 'sitesVeiled' : 'hiddenVeiled', { n: left }) })] : [], present = [...kinds.filter((k) => k.of.length).map((k) => k.id), ...(orbiters.length ? ['orbiting'] : [])];
  /** Option des deux groupes de véhicules ; absente si l'astre n'en a aucun. */
  const only = [];
  if (marksOf(store.save, current).some((m) => m.type) || orbitersOf(store.save, body()).length) {
    const input = el('input', { type: 'checkbox', checked: !!store.sites?.scienceOnly });
    input.addEventListener('change', () => {
      store.sites = { ...store.sites, scienceOnly: input.checked };
      persist(); renderSites(); showSites(); showCrafts();
      $('sites-list').querySelector('.only input').focus();
    });
    only.push(el('label', { className: 'only' }, input, t('scienceOnly')));
  }
  const more = el('button', { id: 'list-toggle', title: t('artifactList'), ariaLabel: t('artifactList'), ariaExpanded: String(!$('sites-list').hidden) }, icon(KIND_ICONS.list));
  more.setAttribute('aria-controls', 'sites-list');
  more.addEventListener('click', () => showList($('sites-list').hidden));
  $('kinds').replaceChildren(kind('sites', t(home ? 'sites' : 'hiddenSites'), ids, ids.length),
    ...kinds.map(({ id, of }) => kind(id, t(id), of.length ? [id] : [], of.length)), kind('orbiting', t('orbiting'), orbiters.length ? ['orbiting'] : [], orbiters.length), more);
  $('sites-list').replaceChildren(
    ...(ids.length + present.length ? [box(t('sitesAll'), '', [...ids, ...present], 'all')] : []),
    ...(ids.length ? [group('sites', t(home ? 'sites' : 'hiddenSites'), ids, ids.length, [...known.map((s) => el('div', { className: 'one' }, check([s.id], siteName(s)), goTo(s), el('span', { className: 'auto', textContent: s.dlc ?? (home && s.hidden ? t('siteHidden') : '') }))), ...veiled])] : veiled),
    ...kinds.flatMap(({ id, of }) => [...(id === 'landed' ? only : []), group(id, t(id), of.length ? [id] : [], of.length, of.map((m) => el('div', { className: 'one' }, goTo(m), ...(m.type ? [el('span', { className: 'auto', textContent: t(`vessel.${m.type}`) })] : []))))]),
    group('orbiting', t('orbiting'), orbiters.length ? ['orbiting'] : [], orbiters.length, orbiters.map((v) => el('div', { className: 'one orbit' }, openOrbiter(v),
      el('span', { className: 'auto', textContent: `${t(`vessel.${v.type}`)} · ${orbitText(v)}` })))));
  update();
}

/** Pixels d'une image, réduite à `width` si elle est donnée. */
async function readImage(url, width) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = el('canvas', { width: width ?? image.width, height: width ? width / 2 : image.height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
async function loadMap(name) {
  const { width, height, data: rgba } = await readImage(`data/biomes/${name}.png`);
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4] >> 3; // gris = indice * 8 + 4
  maps[name] = { width, height, data };
}

async function openBody(name) {
  if (!bodies.some((b) => b.name === name)) name = 'Kerbin';
  if (name !== current && globe.isFar()) globe.zoom(0, true);
  current = name;
  biome = null;
  if (!state.subjects.get(name).some((s) => s.sit === situation)) situation = null; // pas de vol sans atmosphère
  renderSites();
  showSites();
  if (location.hash.slice(1) !== name + suffix) history.replaceState(null, '', `#${name}${suffix}`);
  const b = body();
  if (b.biomes.length && !maps[name]) await loadMap(name);
  if (current !== name) return;
  globe.setMap(maps[name] ?? null);
  drawn = null;
  render();
  if (!b.biomes.length) return;
  shapes[name] ??= (await (await fetch(`data/biomes/${name}.json`)).json()).features;
  if (current !== name) return;
  drawBorders();
}
const keepLines = () => visible(body());
const highlight = () => globe.setSelected(biome?.ksc ? null : shapes[current]?.find((f) => f.properties.name === biome?.biome), keepLines());
/** Limites de biomes, refaites seulement si ce qui est visible a changé. Aucune sur l'altimétrie ni le visuel. */
let drawn = null;
function drawBorders() {
  if (!shapes[current]) return;
  const now = [current, isSurface(picture()), veilBit(body()), store.save];
  if (drawn?.every((x, i) => x === now[i])) return;
  drawn = now;
  globe.setBorders(isSurface(picture()) ? [] : shapes[current], keepLines());
  highlight();
}

/** Légende des biomes : seulement ceux que la carte montre, donc aucun nom de zone voilée. */
let listed = null;
function renderBiomeLegend() {
  const b = body(), map = maps[b.name];
  $('biome-legend').hidden = picture() !== 'biomes' || !b.biomes.length || !map;
  if ($('biome-legend').hidden) return;
  const now = [b.name, veilBit(b), store.save, language().id];
  if (!listed?.every((x, i) => x === now[i])) {
    listed = now;
    const seen = new Set(), covered = visible(b);
    for (let i = 0; i < map.data.length; i++) {
      if (seen.has(map.data[i])) continue;
      const x = i % map.width, y = Math.floor(i / map.width);
      if (!covered || covered(((x + 0.5) / map.width) * 360 - 180, 90 - ((y + 0.5) / map.height) * 180)) seen.add(map.data[i]);
    }
    $('biome-list').replaceChildren(...b.biomes.filter((_, i) => seen.has(i)).map((x) => swatchStep(biomeName(x), x.color)));
  }
  $('biome-legend').hidden = !$('biome-list').children.length;
}

function select(target) {
  biome = target;
  highlight();
  renderDetail();
  document.querySelector('.sheet').scrollTop = 0;
  if (target && !wide.matches && !enlarged()) $('detail').scrollIntoView(); // la fiche est sous le globe
}

// ---- Affichage ----
function refresh() {
  state = buildState(bodies, { experiments: mergeDefinitions(store.definitions, store.names, language().id), save: store.save, manual: manual(), choices: choices(), spoilers: store.spoilers });
  renderSites();
  refreshVessel();
  showHint();
  $('mods').replaceChildren(...state.content.map(({ name, detected, on }) => {
    const box = el('input', { type: 'checkbox', checked: on }), auto = t(detected ? 'detected' : 'notDetected');
    box.addEventListener('change', () => {
      // Revenir à la valeur détectée rend la main à la détection automatique.
      if (box.checked === detected) delete choices()[name]; else choices()[name] = box.checked;
      persist();
      refresh();
      render();
    });
    return el('label', {}, box, modName(name), el('span', { className: 'auto', textContent: on === detected ? auto : t('manualChoice', { state: auto }) }));
  }));
  // Seul le nom des mods figure dans la sauvegarde, pas leurs expériences.
  $('mods-hint').hidden = store.complete || !store.save?.installed?.plugins?.length;
  const old = store.save?.version && !/^1\.12/.test(store.save.version);
  const game = t(state.mods.length ? 'withMods' : 'baseGame', { version: store.save?.version || '1.12', mods: state.mods.map(modName).join(' + ') });
  $('game').textContent = old ? t('oldVersion', { game }) : game;
}

const ABSENT = [120, 138, 144]; // astre sans la couche choisie, un vol sans atmosphère par exemple
/** Vue Visuel, ou sans sauvegarde. Dans ce cas, rien à montrer de la partie : la vignette prend le visuel de l'astre, sauf relevés cochés à la main ou biomes dévoilés. */
const showsVisual = (b) => mode === 'visual' || (!store.save && (mode === 'progress' ? !Object.keys(manual()).length : picture(mode, b) !== 'biomes'));
const small = {}; // visuels réduits, chargés au besoin
function loadSmall(b) { small[b.name] ??= readImage(`data/maps/${b.name}_visual.webp`, 256).then((image) => { small[b.name] = image; thumb(b); showParent(); }).catch(() => { delete small[b.name]; }); }
/** Vignette du visuel de l'astre ; rend faux s'il reste à charger. */
function drawVisual(canvas, b) {
  if (!b.biomes.length) return drawThumb(canvas, null, colorsFor(b, 'biomes')) ?? true;
  if (small[b.name]?.data) return drawThumb(canvas, null, [], { image: small[b.name] }) ?? true;
  loadSmall(b);
  return false;
}
/** Bouton de l'astre parent, avec l'astre affiché en orbite autour de lui ; rien pour Kerbol. */
function showParent() {
  const b = body(), above = bodies.find((x) => x.name === b.parent), button = $('parent-body');
  button.hidden = !above;
  Object.assign($('current-body'), { title: b.display, ariaLabel: b.display });
  drawSmall($('current-body').firstChild, b);
  showChildren(b);
  if (!above) return;
  const label = t('parentBody', { body: b.display, parent: above.display });
  Object.assign(button, { title: label, ariaLabel: label });
  button.lastChild.textContent = above.display;
  button.querySelectorAll('canvas').forEach((canvas, i) => {
    drawSmall(canvas, [above, b][i]);
  });
}
/** Petite image d'un astre, vide tant que son visuel n'est pas chargé. */
function drawSmall(canvas, b) {
  canvas.className = b.biomes.length ? 'dark' : '';
  if (!drawVisual(canvas, b)) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}
/** Satellites de l'astre affiché, à droite de son parent ; les planètes pour Kerbol. */
function showChildren(b) {
  const list = moonsOf(b), box = $('children');
  box.hidden = !list.length;
  if (box.dataset.of !== b.name) {
    box.dataset.of = b.name;
    box.replaceChildren(...list.map((m) => {
      const button = el('button', {}, el('canvas', { width: 38, height: 38 }), m.display);
      button.addEventListener('click', async () => { await openBody(m.name); $('parent-body').focus(); }); // ce bouton disparaît avec la liste
      return button;
    }));
  }
  list.forEach((m, i) => drawSmall(box.children[i].firstChild, m));
}
$('parent-body').addEventListener('click', () => openBody(body().parent));
function thumb(b) {
  const canvas = document.querySelector(`[data-body=${b.name}] canvas`);
  if (showsVisual(b) || isBare(b)) {
    touch();
    drawVisual(canvas, b);
    return;
  }
  const covered = visible(b);
  if (covered && !small[b.name]) loadSmall(b);
  const none = !inLayer(state.subjects.get(b.name)).length;
  drawThumb(canvas, maps[b.name], none ? [ABSENT] : colorsFor(b),
    { covered, levels: none ? null : levelsFor(b), ground: small[b.name]?.data ? small[b.name] : null });
  touch(); // la vue éloignée reprend ces vignettes
}

/** Altitudes d'une situation sur un astre, « 18–70 km » ; vide au sol. */
function bandText(b, sit) {
  const [from, to] = altitudeBand(b, sit) ?? [];
  if (from == null && to == null) return '';
  return `${from == null ? `<\u00a0${num(to)}` : to == null ? `>\u00a0${num(from)}` : `${num(from)}–${num(to)}`} km`;
}
const sitLabel = (b, sit) => t(`sit.${sit}`) + (bandText(b, sit) && ` (${bandText(b, sit)})`);
/** Vue affichée, avec sa couche SCANsat ou d'altitude s'il y a lieu. */
const viewName = (view) => (isBare(body(), view) ? t('layer.64') : view === 'scan' ? `${t('scansat')} · ${t(`layer.${layer}`)}` : view === 'progress' && situation ? `${t(view)} · ${t(`sit.${situation}`)}` : t(view));

/** Part scannée avec SCANsat, et renvoi vers l'option qui montre toute la carte. */
function renderCoverage(b, cover) {
  const bits = b.biomes.length && layerBit(), veiled = !!veilBit(b), known = scanned();
  $('layer').hidden = mode !== 'scan';
  for (const option of $('layer').options) option.textContent = t(`layer.${option.value}`) + (known ? ` · ${pct(cover?.percent[option.value] ?? 0)}` : '');
  const percent = bits && cover ? coveragePercent(cover.cells, bits) : 0;
  $('ore-note').hidden = !percent || picture() !== 'ore';
  $('veil-hint').hidden = !bits || !(veiled || known);
  if ($('veil-hint').hidden) return;
  const bare = isBare(b), text = bare ? `${t('nothingMapped', { body: b.display })} ${t('visualShown')}` : !known ? t('mapsVeiled') : percent ? t('surfaceMapped', { percent: pct(percent) }) : t('nothingMapped', { body: b.display });
  // Ressources et anomalies : rien à dévoiler. Visuel non scanné : déjà montré en entier.
  $('veil-hint').replaceChildren(text, ...(veiled && !maskOf(bits, true) && !(bare && mode === 'scan' && pictureOf(layer) === 'visual') ? [el('br'), t('mapsHint', { box: t(mode === 'scan' ? 'scansat' : 'biomes') })] : []));
}
/** Vues indisponibles : SCANsat sans le mod, et Biomes si en plus le joueur ne les a pas dévoilés. Retour à l'avancement si l'une d'elles était affichée. */
function limitModes() {
  const scan = state.mods.includes('SCANsat');
  for (const [m, on, why] of [['scan', scan, 'scanOff'], ['biomes', scan || store.mapSpoilers, 'biomesOff']]) {
    if (!on && mode === m) mode = 'progress';
    $(`mode-${m}`).disabled = !on;
    $(`mode-${m}`).title = on ? '' : t(why);
  }
}
function render() {
  touch();
  limitModes();
  const b = body();
  $('body-name').textContent = b.display;
  showParent();
  $('body-sum').textContent = t('bodySum', tallyParams(tally(state.subjects.get(current))));
  globe.setColors(colorsFor(b), levelsFor(b), mode === 'progress' ? palette().outline : undefined);
  const cover = coverageOf(store.save, current);
  veilGlobe();
  showSurface();
  drawBorders();
  renderCoverage(b, cover);
  renderRamp();
  renderBiomeLegend();
  renderAltitudes();
  showCrafts();
  fillStage();
  showMoons();
  $('pdf-current').textContent = `${b.display} · ${viewName(mode)}`;
  for (const m of MODES) $(`mode-${m}`).setAttribute('aria-pressed', mode === m);
  for (const button of document.querySelectorAll('[data-body]')) {
    const x = bodies.find((y) => y.name === button.dataset.body);
    button.setAttribute('aria-current', x.name === current);
    const sum = tally(inLayer(state.subjects.get(x.name)));
    button.querySelector('span').textContent = sum.total ? pct(Math.floor(sum.ratio * 100)) : '–';
    if (maps[x.name] || !x.biomes.length) thumb(x);
  }
  showSites();
  renderDetail();
  rememberView();
}
/** La vue est retrouvée à la prochaine visite. */
function rememberView() {
  const view = { mode, layer, situation: situation ?? '', body: current, projection: $('pdf-projection').value || store.view.projection };
  if (Object.keys(view).every((k) => view[k] === store.view[k])) return;
  store.view = view;
  if (!guest) persist();
}

function describe(s) {
  const parts = [experimentName(s.exp), t(`${s.exp.recovery ? 'recovery' : 'sit'}.${s.sit}`)];
  if (s.manual) parts.push(t('checked'));
  else if (s.done) parts.push(t('done'));
  else if (s.ratio) parts.push(t('partial', { percent: pct(Math.round(s.ratio * 100)) }));
  else parts.push(t('todo'));
  if (s.cap) parts.push(t('maxPoints', pointsParams(s.cap)));
  if (s.aboard) parts.push(!s.aboard.length ? t('keyAboard') : t('aboard', { vessels: join(s.aboard.map((v) => v || t('vessel'))) }));
  return join(parts);
}

function cell(s) {
  const text = describe(s);
  const button = el('button', {
    className: ['cell', s.done && 'done', s.manual && 'manual', s.aboard && !s.done && 'aboard'].filter(Boolean).join(' '),
    title: text, ariaLabel: text, ariaPressed: String(s.done), data: { id: s.id },
  });
  if (!s.done && s.ratio) button.style.setProperty('--fill', `${s.ratio * 100}%`);
  button.addEventListener('click', () => {
    if (readOnly() || (s.done && !s.manual)) return; // partie partagée, ou confirmé par la sauvegarde
    if (s.manual) delete manual()[s.id]; else manual()[s.id] = 1;
    persist();
    refresh();
    render();
    document.querySelector(`[data-id="${CSS.escape(s.id)}"]`)?.focus();
  });
  return button;
}

function grid(list) {
  const sits = SITUATIONS.filter((x) => list.some((s) => s.sit === x.id));
  const rows = [...new Map(list.map((s) => [s.exp.id, s.exp])).values()];
  const lit = (x) => (mode === 'progress' && x.id === situation ? 'lit' : ''); // colonne de l'altitude choisie
  return el('table', { className: 'grid' },
    el('thead', {}, el('tr', {}, el('th', { textContent: t('experiment'), scope: 'col' }), ...sits.map((x) => el('th', { className: lit(x), scope: 'col', data: { sit: x.id } }, sitName(x.id), ...(bandText(body(), x.id) ? [el('span', { className: 'band', textContent: bandText(body(), x.id) })] : []))))),
    el('tbody', {}, ...rows.map((e) => el('tr', {}, el('th', { textContent: soften(experimentName(e)), scope: 'row' }),
      ...sits.map((x) => {
        const s = list.find((y) => y.exp.id === e.id && y.sit === x.id);
        return el('td', { className: lit(x) }, ...(s ? [cell(s)] : []));
      })))));
}

function key() {
  const item = (cls, text, fill) => {
    const box = el('i', { className: `cell ${cls}` });
    if (fill) box.style.setProperty('--fill', fill);
    return el('span', {}, box, text);
  };
  return el('p', { className: 'key' }, item('done', t('keySaved')), item('done manual', t('keyManual')), item('', t('keyPartial'), '50%'), item('aboard', t('keyAboard')));
}

function progressRows(items) {
  return el('ul', { className: 'rows' }, ...items.map(({ label, color, list, target }) => {
    const sum = tally(list), bar = el('b');
    bar.style.width = `${sum.ratio * 100}%`;
    const swatch = el('i');
    if (color) swatch.style.background = `rgb(${color})`; else swatch.style.visibility = 'hidden';
    const button = el('button', {}, swatch, el('span', { textContent: label }), el('span', { className: 'bar' }, bar), el('span', { className: 'n', textContent: `${sum.done} / ${sum.total}` }));
    button.addEventListener('click', () => select(target));
    return el('li', {}, button);
  }));
}

/** Biomes à une altitude : un segment par relevé, rempli selon la science récoltée. */
function segmentRows(b, list) {
  return el('ul', { className: 'segments' }, ...b.biomes.filter((x) => !x.unreachable).map((x) => ({ x, of: list.filter((s) => s.biome === x.name && !s.ksc) })).filter(({ of }) => of.length).map(({ x, of }) => {
    const button = el('button', {}, el('span', { textContent: biomeName(x) }), el('span', { className: 'n', textContent: `${of.filter((s) => s.done).length} / ${of.length}` }),
      el('span', { className: 'parts' }, ...of.map((s) => {
        const part = el('i', { title: describe(s) });
        part.style.setProperty('--fill', `${s.done ? 100 : s.ratio * 100}%`);
        return part;
      })));
    button.addEventListener('click', () => select({ biome: x.name }));
    return el('li', {}, button);
  }));
}

/** Catégorie repliée au départ, sauf « Que faire à cette altitude ». L'état survit au réaffichage, qui a lieu à chaque case cochée et à chaque sauvegarde suivie. */
const unfolded = new Set(['plan']);
function section(id, title, items, ...content) {
  const sum = tally(items), count = `${num(sum.done)} / ${num(sum.total)}`;
  const node = el('details', { className: 'section', open: unfolded.has(id) },
    el('summary', {}, el('h3', { textContent: title }), el('span', { className: 'n', textContent: sum.ready >= 0.05 ? `${t('pointsReady', pointsParams(sum.ready))} · ${count}` : count })), ...content);
  node.addEventListener('toggle', () => { if (node.open) unfolded.add(id); else unfolded.delete(id); });
  return node;
}

/** Que faire à l'altitude choisie : expériences groupées selon ce qu'il faut emporter, avec la pièce ou le geste. */
function planSection(list) {
  return section('plan', t('plan'), list, ...planOf(list).flatMap(({ kit, rows }) => [
    el('h4', { textContent: t(`kit.${kit}`) }),
    ...(hasText(`kitNote.${kit}`) ? [el('p', { className: 'note', textContent: t(`kitNote.${kit}`) })] : []),
    el('ul', { className: 'list plan' }, ...rows.map((r) => {
      const over = r.done === r.total, need = `need.${r.exp.id}`;
      return el('li', { className: over ? 'over' : '' },
        el('span', { className: 'what' }, el('b', { textContent: experimentName(r.exp) }), ...(hasText(need) ? [el('span', { textContent: t(need) })] : [])),
        el('span', { className: 'points' }, ...(r.byBiome ? [el('span', { textContent: t('perBiome', { done: r.done, total: r.total }) })] : []), ...(!over && r.left >= 0.05 ? [el('span', { textContent: t('pointsLeft', pointsParams(r.left)) })] : [])),
        ...(r.byBiome ? [] : r.list.map(cell)));
    })),
  ]));
}

const veil = () => el('p', { className: 'note', textContent: t('veiled') });

function renderDetail() {
  const box = $('detail'), b = body(), all = state.subjects.get(current);
  const summary = (list) => {
    const sum = tally(list);
    return el('p', { className: 'meta', textContent: t(sum.aboard ? 'summaryAboard' : 'summary', tallyParams(sum)) });
  };
  if (biome) {
    const info = (biome.ksc ? KSC : b.biomes).find((x) => x.name === biome.biome);
    const list = biome.ksc ? ofKsc(biome.biome) : ofBiome(current, biome.biome);
    const back = el('button', { className: 'back', textContent: t('back', { body: b.display }) });
    back.addEventListener('click', () => select(null));
    box.replaceChildren(back, el('h2', { textContent: info.display ? biomeName(info) : kscName(state, info.name) }), summary(list));
    if (biome.ksc && state.veiled.has(info.name)) box.append(veil());
    if (list.length) box.append(grid(list), key());
    if (info.unreachable) box.append(el('p', { className: 'note', textContent: t('unreachable') }));
    else if (info.area === 0) box.append(el('p', { className: 'note', textContent: t('notOnMap') }));
    return;
  }
  const spaceCenter = () => section('ksc', t('spaceCenter'), all.filter((s) => s.ksc), progressRows(KSC.map((x) => ({ label: kscName(state, x.name), list: ofKsc(x.name), target: { biome: x.name, ksc: true } }))), ...(state.veiled.size ? [veil()] : []));
  if (mode === 'progress' && situation) {
    const here = inLayer(all);
    const title = el('h2', { className: 'altitude', textContent: t(`sit.${situation}`), data: { sit: situation } });
    box.replaceChildren(el('div', { className: 'chosen' }, title, el('span', { textContent: bandText(b, situation) || t('onGround') })), summary(here), planSection(here));
    if (here.some((s) => s.biome && !s.ksc)) box.append(el('h3', { className: 'by', textContent: t('progressByBiome') }), segmentRows(b, here));
    if (here.some((s) => s.ksc)) box.append(spaceCenter());
    box.append(key());
    return;
  }
  const global = all.filter((s) => !s.biome && !s.exp.mod && !s.exp.recovery);
  box.replaceChildren(el('h2', { textContent: t('collectedOn', { body: b.display }) }), ...(b.biomes.length ? [el('p', { className: 'meta scope', textContent: t('wholeBody') })] : []), summary(global), grid(global), key());
  if (b.biomes.length) {
    box.append(section('biomes', t('biomes'), all.filter((s) => s.biome && !s.ksc), progressRows(b.biomes.filter((x) => !x.unreachable).map((x) => ({
      label: biomeName(x), color: x.color, list: ofBiome(current, x.name), target: { biome: x.name },
    })))));
  }
  if (current === 'Kerbin') box.append(spaceCenter());
  const list = (items, label) => el('ul', { className: 'list' }, ...items.map((s) => {
    const what = el('span', { className: 'what', textContent: label(s) });
    if (s.coverage != null) {
      const bar = el('b');
      bar.style.width = `${s.coverage}%`;
      what.append(el('span', { className: 'scan' }, bar));
    }
    const points = s.ready >= 0.05 ? t('pointsReady', pointsParams(s.ready)) : s.coverage != null && !s.done ? t('percentMapped', { percent: pct(s.coverage) }) : s.cap ? `${num(s.sci)} / ${num(s.cap)}` : '';
    return el('li', {}, cell(s), what, el('span', { className: 'points', textContent: points }));
  }));
  // Une section par mod : liste si chaque expérience n'a qu'une situation, grille sinon.
  for (const mod of state.mods) {
    const items = all.filter((s) => s.exp.mod === mod && !s.biome);
    if (!items.length) continue;
    const { ready } = tally(items);
    box.append(section(`mod:${mod}`, modName(mod), items,
      ...(ready >= 0.05 ? [el('p', { className: 'ready', textContent: t('analyze', pointsParams(ready)) })] : []),
      new Set(items.map((s) => s.exp.id)).size === items.length ? list(items, (s) => experimentName(s.exp)) : grid(items)));
  }
  const returns = all.filter((s) => s.exp.recovery);
  box.append(section('recoveries', t('recoveries'), returns, el('p', { className: 'meta', textContent: t('recoveriesHelp') }), list(returns, (s) => t(`recovery.${s.sit}`))));
  if (state.extra.length) {
    box.append(el('details', { className: 'note' }, el('summary', { textContent: t('extra', { n: state.extra.length }) }),
      el('p', { textContent: state.extra.map((s) => s.id).join(', ') })));
  }
}

// ---- Sources ----
// Le message est une fonction : il est réécrit quand la langue change.
let status = () => '';
function info(message, error = false) {
  status = message;
  $('save-info').classList.toggle('error', error);
  showStatus();
}
/** Bouton qui attend un second clic, dans les 4 secondes, tant que `needed` est vrai. Son texte est la clé `data-i18n`. */
let armed = null;
function disarm() {
  if (!armed) return;
  clearTimeout(armed.timer);
  armed.button.textContent = t(armed.button.dataset.i18n);
  armed.button.classList.remove('ask');
  armed = null;
}
function onConfirm(button, message, needed, action) {
  button.addEventListener('click', () => {
    const sure = armed?.button === button || !needed();
    disarm();
    if (sure) return action();
    armed = { button, timer: setTimeout(disarm, 4000) };
    button.textContent = t(message);
    button.classList.add('ask');
  });
}
const hasGame = () => !!store.save; // partie du joueur, partagée ou d'exemple : en charger une autre la remplace
/** Bulle qui montre la prise : tant que rien n'est chargé ni coché, et qu'aucun panneau n'est ouvert à sa place. */
function showHint() {
  $('plug-hint').hidden = !!guest || hasGame() || !!Object.keys(manual()).length || Object.values(PANELS).some((id) => !$(id).hidden);
}
function showStatus() {
  disarm();
  $('save-title').textContent = store.example ? t('exampleGame') : store.save?.title || t('noSave');
  $('save-info').textContent = status();
  // Prise branchée en vert pour la partie du joueur, en orange pour un exemple ; débranchée pour une partie partagée.
  const loaded = !!store.save && !store.example && !readOnly();
  $('open').classList.toggle('on', loaded);
  $('open').classList.toggle('sample', store.example);
  $('open').title = $('open').ariaLabel = t(loaded || store.example ? 'openLoaded' : 'sourceTitle');
  $('open-save').dataset.i18n = loaded ? 'openOther' : 'open';
  $('open-save').textContent = t($('open-save').dataset.i18n);
  $('open-save').classList.toggle('main', !loaded);
  $('loaded-file').hidden = !loaded;
  if (loaded) {
    const { file, title, modified } = store.save;
    $('loaded-file').replaceChildren(`${t('loadedFile')} `, el('strong', { textContent: file || 'persistent.sfs' }), el('br'), [title, stamp(modified)].filter(Boolean).join(' · '));
  }
  $('save-date').textContent = store.example ? t('sampleData') : stamp(store.save?.modified);
  const drawn = loaded || store.example;
  $('kerbal-map').hidden = !drawn;
  $('kerbal-empty').hidden = drawn;
}
function showSource(note = null) {
  const count = store.save?.subjects.size;
  info(note ?? (() => (store.example ? t('exampleInfo') : store.save ? t('inSave', { count, readings: t('readings', { n: count }) }) : t('noSaveInfo'))));
}
/** `live` : nouvelle version d'une partie déjà suivie, et non un choix du joueur ; les options restent alors comme elles sont. */
function accept(text, { example = false, note = null, modified = 0, file = '', live = false } = {}) {
  const result = parseAny(text);
  if (readOnly()) leaveGuest(false); // ouvrir sa propre partie quitte la partie partagée
  if (result.experiments?.length) {
    // Le cache de ModuleManager est complet : il remplace tout ce qui a été chargé avant.
    const map = new Map(result.complete ? [] : store.definitions.map((d) => [d.id, d]));
    for (const d of result.experiments) map.set(d.id, d);
    store.definitions = [...map.values()];
    if (result.complete) store.complete = true;
  }
  if (result.names) {
    const wanted = new Set(store.definitions.map((d) => d.titleKey));
    for (const [k, v] of Object.entries(result.names)) {
      const old = store.names[k];
      if (wanted.has(k)) store.names[k] = { ...(typeof old === 'object' ? old : {}), ...v };
    }
  }
  if (result.kind === 'state') {
    if (example) delete store.choices[result.title]; // les cases suivent le contenu de l'exemple, pas un choix fait sur un autre
    store.save = { title: result.title, subjects: result.subjects, aboard: result.aboard, coverage: result.coverage, marks: result.marks, vessels: result.vessels, time: result.time, version: result.version, installed: result.installed, modified, file };
    store.example = example;
  }
  persist();
  refresh();
  render();
  showSource(result.kind === 'defs' ? () => t('defsLoaded', { n: result.experiments.length }) : result.kind === 'names' ? () => t('namesLoaded') : note);
  if (result.kind === 'state' && !live) closeOptions();
  return result.kind;
}
const fail = (e) => info(() => (e.key ? t(e.key, e.params) : e.message || String(e)), true);

function follow(handle) {
  let live = false;
  return sources.watch(handle, (text, file) => {
    if (readOnly()) return;
    accept(text, { modified: file.lastModified, file: file.name, live, note: () => t('live', { time: time(file.lastModified) }) });
    live = true;
  }, (e) => { if (e.name !== 'NotReadableError') { sources.stopWatching(); fail(e); } });
}

async function readFiles(files) {
  try {
    // Les traductions en dernier : elles ne servent qu'aux expériences déjà connues.
    const texts = await Promise.all(files.map(async (f) => ({ text: await f.text(), modified: f.lastModified, file: f.name })));
    texts.sort(({ text: a }, { text: b }) => /^\s*Localization/m.test(a.slice(0, 500)) - /^\s*Localization/m.test(b.slice(0, 500)));
    for (const { text, modified, file } of texts) {
      if (isConfig(text)) { openConfig(text); continue; }
      if (isGpl(text)) { addPalette(text); continue; }
      // Ajouter des définitions n'interrompt pas le suivi de la sauvegarde.
      if (accept(text, { modified, file }) === 'state') { sources.stopWatching(); sources.forgetHandle(); }
    }
  } catch (e) { fail(e); }
}

/** La prise, rouge ou verte, montre les options et met en évidence la source de données. */
$('open').addEventListener('click', () => {
  showPanel('more', true);
  $('source-block').classList.add('lit');
  $('source-block').scrollIntoView({ block: 'nearest' });
});
onConfirm($('open-save'), 'replaceConfirm', hasGame, () => pickSave());
async function pickSave() {
  if (!sources.canWatch) return $('file').click();
  try {
    const handle = await sources.pickHandle();
    if (readOnly()) leaveGuest(false);
    sources.rememberHandle(handle);
    await follow(handle);
  } catch (e) {
    if (e.name !== 'AbortError') fail(e);
    else if (!store.save || store.example) info(() => t('blocked'));
  }
}
for (const id of ['file', 'palette-file', 'config-file']) $(id).addEventListener('change', (e) => { readFiles([...e.target.files]); e.target.value = ''; });
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('drop'); if (e.dataTransfer.files.length) readFiles([...e.dataTransfer.files]); });

for (const button of document.querySelectorAll('[data-dialog]')) button.addEventListener('click', () => {
  const dialog = $(button.dataset.dialog);
  button.closest('dialog')?.close(); // d'une fenêtre à l'autre
  dialog.showModal();
  dialog.scrollTop = 0;
});
for (const dialog of document.querySelectorAll('dialog')) {
  // Un clic hors du cadre ferme la fenêtre (le fond a la fenêtre elle-même pour cible).
  dialog.addEventListener('click', (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });
}

const PANELS = { more: 'options', export: 'exports', share: 'sharing' };
/** Un seul panneau ouvert à la fois. */
function showPanel(id, open) {
  $('source-block').classList.remove('lit');
  for (const [button, panel] of Object.entries(PANELS)) {
    $(panel).hidden = button !== id || !open;
    $(button).setAttribute('aria-expanded', String(!$(panel).hidden));
  }
  showHint();
}
/** Partie ou exemple chargé : les options ont servi. Au clavier, on revient sur la prise. */
function closeOptions() {
  if ($('options').hidden) return;
  const inside = $('options').contains(document.activeElement);
  showPanel('more', false);
  if (inside) $('open').focus({ preventScroll: true });
}
for (const [id, panel] of Object.entries(PANELS)) $(id).addEventListener('click', () => showPanel(id, $(panel).hidden));
$('add-defs').addEventListener('click', () => $('file').click());
$('add-palette').addEventListener('click', () => $('palette-file').click());
const loadExample = async (name = 'example') => accept(await (await fetch(`data/${name}.txt`)).text(), { example: true });
for (const name of ['example', 'example-dlc', 'example-scansat', 'example-full']) onConfirm($(name), 'replaceConfirm', hasGame, () => { sources.stopWatching(); loadExample(name).catch(fail); });
onConfirm($('reset'), 'resetConfirm', () => true, () => {
  if (readOnly()) leaveGuest(false);
  sources.stopWatching();
  sources.forgetHandle();
  Object.assign(store, { manual: {}, definitions: [], names: {}, choices: {}, complete: false, save: null, example: false });
  persist();
  refresh();
  render();
  showSource();
});
for (const m of MODES) $(`mode-${m}`).addEventListener('click', () => {
  // Une couche vide ne montre qu'un globe voilé : à l'ouverture, préférer la première qui a des données ici.
  const percent = coverageOf(store.save, current)?.percent;
  if (m === 'scan' && mode !== 'scan' && percent && !percent[layer]) {
    layer = LAYERS.find((l) => percent[l.bit])?.bit ?? layer;
    $('layer').value = layer;
  }
  mode = m;
  render();
});
$('layer').append(...LAYERS.map((l) => el('option', { value: l.bit }))); // textes : voir renderCoverage
$('layer').addEventListener('change', () => { layer = Number($('layer').value); render(); });
addEventListener('hashchange', () => {
  const hash = location.hash.slice(1);
  if (hash === current + suffix) return;
  if (hash.includes('&')) location.reload(); else openBody(hash); // lien de partage collé dans la même page
});

function choosePalette(id) {
  store.palette = id;
  persist();
  mode = 'progress';
  applyPalette();
  render();
}
function addPalette(text) {
  const p = parseGpl(text);
  // Même fichier : la nouvelle version remplace l'ancienne et garde le nom choisi. `id` ne change jamais.
  p.name = store.palettes.find((x) => x.id === p.id)?.name ?? p.name;
  store.palettes = [...store.palettes.filter((x) => x.id !== p.id), p];
  choosePalette(p.id);
  renderPalettes();
  info(() => t(isSequential(p) ? 'paletteAdded' : 'paletteUneven', { name: p.name }));
}
function removePalette(p) {
  store.palettes = store.palettes.filter((x) => x !== p);
  choosePalette(palette().id);
  renderPalettes();
  $('palettes').querySelector('input:checked').focus();
}
/** Remplace le nom par un champ : Entrée ou sortie du champ valide, Échap ou champ vide annule. */
function renamePalette(p, row) {
  const input = el('input', { type: 'text', value: p.name, maxLength: 40, ariaLabel: t('paletteName') });
  let closed = false;
  const close = (save, focus) => {
    if (closed) return; // retirer le champ provoque une seconde sortie
    closed = true;
    const name = input.value.trim();
    if (save && name) { p.name = name; persist(); }
    renderPalettes();
    if (focus) $(`palette-${p.id}`).closest('.palette').querySelector('button').focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return; // saisie du chinois : Entrée valide d'abord les caractères
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); close(e.key === 'Enter', true); }
  });
  input.addEventListener('blur', () => close(true));
  row.querySelector('.name').replaceWith(input);
  for (const button of row.querySelectorAll('button')) button.hidden = true;
  input.select();
}
function renderPalettes() { $('palette-list').replaceChildren(...[...PALETTES, ...store.palettes].map((p) => {
  const radio = el('input', { type: 'radio', name: 'palette', id: `palette-${p.id}`, checked: p === palette() });
  const sample = el('span', { className: 'sample' }, ...CLASSES.map((_, level) => {
    const i = shown(level), box = el('i', { className: p.patterns ? `p${i}` : '' });
    if (!p.patterns) box.style.background = `rgb(${classColor(p, i)})`;
    return box;
  }));
  radio.addEventListener('change', () => choosePalette(p.id));
  const row = el('div', { className: 'palette' }, el('label', {}, radio, sample, el('span', { className: 'name', textContent: p.name ?? t(`palette.${p.id}`) })));
  if (p.name) {
    const remove = el('button', { textContent: t('paletteRemove'), ariaLabel: t('paletteRemoveName', { name: p.name }) });
    remove.addEventListener('click', () => removePalette(p));
    const rename = el('button', { textContent: t('paletteRename'), ariaLabel: t('paletteRenameName', { name: p.name }) });
    rename.addEventListener('click', () => renamePalette(p, row));
    row.append(el('div', { className: 'actions' }, rename, remove));
  }
  return row;
})); renderOrbitColors(); }
/** Couleur des trajectoires : automatique, d'après le jeu de couleurs, ou choisie. */
function renderOrbitColors() {
  const radio = (id, tint, className) => {
    const input = el('input', { type: 'radio', name: 'orbit-color', checked: store.orbitColor === id, className, style: `--tint: ${tint}` });
    input.addEventListener('change', () => { store.orbitColor = id; persist(); applyPalette(); });
    return input;
  };
  $('orbit-colors').replaceChildren(el('label', {}, radio(null, '', ''), el('i', { style: '--tint: var(--craft-auto)' }), t('orbitColor.auto')), ...Object.entries(ORBIT_COLORS).map(([id, color]) => {
    const input = radio(id, `rgb(${color})`, 'tint'), name = t(`orbitColor.${id}`);
    return Object.assign(input, { title: name, ariaLabel: name });
  }));
}
renderPalettes();
$('reversed').checked = store.reversed;
$('reversed').addEventListener('change', () => { store.reversed = $('reversed').checked; choosePalette(store.palette); renderPalettes(); });
$('spoilers').checked = store.spoilers;
$('spoilers').addEventListener('change', () => { store.spoilers = $('spoilers').checked; persist(); refresh(); render(); });
$('map-spoilers').checked = store.mapSpoilers;
$('scan-spoilers').checked = store.scanSpoilers;
$('scan-spoilers').addEventListener('change', () => { store.scanSpoilers = $('scan-spoilers').checked; persist(); render(); });
$('map-spoilers').addEventListener('change', () => { store.mapSpoilers = $('map-spoilers').checked; persist(); render(); });
$('language').append(...LANGUAGES.map((l) => el('option', { value: l.id, textContent: l.name, lang: l.id })));
$('language').value = language().id;
$('language').addEventListener('change', () => { store.lang = $('language').value; persist(); applyLanguage(); });
applyPalette();

// ---- Export ----
/** Mods de la partie : contenu compté, puis autres mods chargés d'après la sauvegarde. */
const modsUsed = () => [...new Set([...state.mods.filter((m) => m !== OTHER_MODS), ...(store.save?.installed?.plugins ?? [])])];
const gameName = () => (store.example ? t('exampleGame') : store.save?.title || t('noSave'));
const gameVersion = () => store.save?.version || '1.12';
function download(blob, name) {
  const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const [stem, extension] = name, file = `KSP ${stem} ${day}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') + extension;
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: file }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  info(() => t('exported', { file }));
}
async function runExport(action) {
  const buttons = [$('export-xlsx'), $('export-pdf')], before = status;
  for (const b of buttons) b.disabled = true;
  info(() => t('working'));
  try { await action(); } catch (e) { info(before); fail(e); } finally { for (const b of buttons) b.disabled = false; }
}
async function exportXlsx() {
  const about = { save: gameName(), date: longDate(Date.now()), version: gameVersion(), mods: modsUsed() };
  download(await makeXlsx(bodies.map((b) => bodySheet(b, state, about))), [gameName(), '.xlsx']);
}

async function mapPage(b, view, projection) {
  if (b.biomes.length && !maps[b.name]) await loadMap(b.name);
  const all = inLayer(state.subjects.get(b.name), view), sum = tally(all), science = gathered(all), p = palette(), covered = isBare(b, view) ? null : visible(b, view);
  const colors = colorsFor(b, view), levels = levelsFor(b, view), image = await loadSurface(b, picture(view, b));
  const ore = b.biomes.length && picture(view, b) === 'ore', plain = image || ore; // sans pastilles de biomes
  const surface = image && ((lon, lat) => { const at = pixelAt(image, lon, lat) * 4; return image.data.subarray(at, at + 3); });
  const count = (list) => { const x = tally(list); return `${num(x.done)} / ${num(x.total)}`; };
  const points = (list) => { const g = gathered(list); return `${num(g.sci)} / ${num(g.cap)}`; };
  const exps = new Map();
  for (const s of all) exps.set(s.exp.id, [...(exps.get(s.exp.id) ?? []), s]);
  const biomes = b.biomes.flatMap((x, i) => (x.unreachable ? [] : [{ label: biomeName(x), color: plain ? null : colors[i], level: levels?.[i], value: count(inLayer(ofBiome(b.name, x.name), view)) }]));
  if (all.some((s) => s.ksc)) biomes.push({ label: t('spaceCenter'), value: count(all.filter((s) => s.ksc)) });
  biomes.push({ label: t(b.biomes.length ? 'wholeShort' : 'possible'), value: count(all.filter((s) => !s.biome)) });
  const rows = [...exps.values()].map((list) => ({ label: experimentName(list[0].exp), value: points(list), list }));
  const cover = coverageOf(store.save, b.name), unmapped = pct(100 - (cover && covered ? coveragePercent(cover.cells, veilBit(b, view)) : 0));
  return drawMapSheet({
    name: b.display, radius: b.radius / 1000, num, scaleNotes: { equator: t('atEquator'), pole: t('atPole') }, save: gameName(), date: t('exportedOn', { date: longDate(Date.now()) }), version: gameVersion(),
    view: `${view === 'progress' && situation ? `${t(view)} · ${sitLabel(b, situation)}` : viewName(view)} · ${t(`projection.${projection.id}`)}`,
    mods: modsUsed(), modsLabel: t('modsLabel'), noMods: t('noMods'), sep: t('sep'),
    lines: [t('bodySum', tallyParams(sum)), t('gathered', { sci: num(science.sci), cap: num(science.cap) })],
    projection, sites: shownSites().map((s) => ({ label: siteName(s), color: MARK_COLORS[s.kind], at: projection.forward(s.lon, s.lat) })), map: maps[b.name], colors, levels, covered, surface,
    ramp: view === 'progress' ? rampSteps().map(({ label: text, index }) => ({ label: text, color: classColor(p, index), level: p.patterns ? index : null }))
      : [...(image?.scale ? heightLegend(image) : ore ? oreLegend() : []), ...(covered ? [{ label: `${t('notMapped')} (${unmapped})`, color: [214, 219, 219] }] : [])],
    biomeTitle: t('progressByBiome'), biomes, swatches: b.biomes.length > 0 && !plain,
    expTitle: t('scienceByExp'), exps: rows, rest: (left) => ({ label: t('others'), value: points(left.flatMap((r) => r.list)) }),
  });
}
/** L'export PDF reprend l'affichage en cours : astre, vue et couche. Seule la projection se choisit. */
async function exportPdf() {
  const b = body(), projection = PROJECTIONS.find((p) => p.id === $('pdf-projection').value);
  const page = await mapPage(b, mode, projection);
  const name = [gameName(), b.display, viewName(mode), t(`projection.${projection.id}`)].join(' ');
  download(makePdf([page], `KSP ${name}`), [name, '.pdf']);
}
$('pdf-projection').append(...PROJECTIONS.map((p) => label('option', `projection.${p.id}`, { value: p.id })));
$('pdf-projection').value = PROJECTIONS.some((p) => p.id === store.view.projection) ? store.view.projection : PROJECTIONS[0].id;
$('pdf-projection').addEventListener('change', rememberView);
$('export-xlsx').addEventListener('click', () => runExport(exportXlsx));
$('export-pdf').addEventListener('click', () => runExport(exportPdf));

// ---- Partage ----
const PUBLIC = 'https://kazemar.github.io/ksp-science-globe/'; // une adresse locale ne servirait à personne d'autre
async function shareUrl() {
  const progress = $('share-progress').checked && {
    bodies, state, experiments: mergeDefinitions(store.definitions, store.names, language().id),
    title: store.example ? '' : store.save?.title ?? '', version: gameVersion(), example: store.example,
  };
  const local = sources.hasServer || ['localhost', '127.0.0.1'].includes(location.hostname);
  return `${local ? PUBLIC : location.origin + location.pathname}#${current}${await encodeShare({ mode, layer, situation, lang: language().id, palette: palette(), reversed: store.reversed }, progress || null)}`;
}
$('share-progress').addEventListener('change', () => { $('share-warn').hidden = !$('share-progress').checked; $('link').hidden = true; });
$('copy-link').addEventListener('click', async () => {
  try {
    const url = await shareUrl();
    $('link').value = url;
    $('link').hidden = false;
    try { await navigator.clipboard.writeText(url); info(() => t('linkCopied')); } catch { $('link').select(); info(() => t('linkReady')); }
  } catch (e) { fail(e); }
});
$('config-save').addEventListener('click', () => download(new Blob([makeConfig(store)], { type: 'application/json' }), [`${gameName()} config`, '.json']));
$('config-load').addEventListener('click', () => $('config-file').click());

function openConfig(text) {
  const data = parseConfig(text);
  sources.stopWatching();
  suffix = '';
  enterGuest('file', data);
  showStore();
}
/** Retour aux données du visiteur. `restart` : reprendre aussi le suivi de sa sauvegarde. */
function leaveGuest(restart = true) {
  if (!guest) return;
  Object.assign(store, guest.own);
  guest = null;
  suffix = '';
  showStore();
  if (restart) startSources();
}
/** Réaffiche tout d'après `store`, après un changement complet. */
function showStore() {
  restoreView();
  $('language').value = useLanguage().id;
  if (!!store.flat !== isFlat) { openView(!!store.flat); setInset(); globe.setMap(maps[current] ?? null); drawn = null; showMoons(); }
  $('reversed').checked = store.reversed;
  $('spoilers').checked = store.spoilers;
  $('map-spoilers').checked = store.mapSpoilers;
  $('scan-spoilers').checked = store.scanSpoilers;
  $('layer').value = layer;
  if (store.view.projection) $('pdf-projection').value = store.view.projection;
  $('link').hidden = true;
  applyLanguage();
  renderGuest();
  showSource();
  openBody(store.view.body || current);
}
function renderGuest() {
  $('guest').hidden = !guest;
  if (!guest) return;
  $('guest-text').textContent = t({ view: 'guestView', link: 'guestLink', file: 'guestFile' }[guest.kind], { save: gameName() });
  $('guest-adopt').hidden = guest.kind !== 'file';
}
$('guest-leave').addEventListener('click', () => leaveGuest());
$('guest-adopt').addEventListener('click', () => {
  guest = null;
  sources.forgetHandle(); // l'ancien fichier suivi remplacerait aussitôt cette partie
  $('resume')?.remove();
  persist();
  renderGuest();
  info(() => t('adopted'));
});

// ---- Démarrage ----
$('biome-legend').open = wide.matches; // repliée sur petit écran, où elle couvrirait le globe
$('layer').value = layer;
refresh();
/** Frise des astres, masquée au départ. Sur petit écran elle couvre le globe et se referme après un choix. */
function showBodies(open) {
  $('bodies').hidden = !open;
  $('bodies-toggle').setAttribute('aria-expanded', String(open));
}
function closeBodies() {
  showBodies(false);
  $('bodies-toggle').focus();
}
/** Menus du haut : côte à côte, chacun se replie ; sans la place, ce sont des onglets et ouvrir l'un ferme l'autre. Même limite que dans style.css. */
const tabbed = matchMedia('(max-width: 1570px)'), tabs = [...document.querySelectorAll('.menus .tab')];
function openMenu(tab, open) {
  tab.ariaExpanded = String(open);
  $(tab.getAttribute('aria-controls')).hidden = !open;
}
for (const tab of tabs) tab.addEventListener('click', () => {
  const open = tab.ariaExpanded !== 'true';
  if (open && tabbed.matches) for (const other of tabs) openMenu(other, false);
  openMenu(tab, open);
});
const layMenus = () => tabs.forEach((tab) => openMenu(tab, !tabbed.matches || tab.getAttribute('aria-controls') === 'views'));
tabbed.addEventListener('change', layMenus);
layMenus();
$('bodies-toggle').addEventListener('click', () => showBodies($('bodies').hidden));
$('north').addEventListener('click', () => globe.faceNorth());
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('dialog:modal')) return;
  if (!$('sites-list').hidden && $('sites-list').offsetParent) { showList(false); $('list-toggle').focus(); } else if (!$('bodies').hidden) closeBodies();
});
const bodyButtons = new Map(bodies.map((b) => {
  const moon = b.parent && b.parent !== 'Sun', size = moon ? 34 : 48;
  const canvas = el('canvas', { width: size * 2, height: size * 2 });
  canvas.style.width = canvas.style.height = `${size}px`;
  const button = el('button', { className: moon ? 'moon' : 'planet', data: { body: b.name } }, canvas, b.display, el('span'));
  button.addEventListener('click', () => { openBody(b.name); if (!wide.matches) showBodies(false); });
  return [b, button];
}));
/** Une famille par planète, avec ses lunes ; le Soleil seul en tête. */
$('bodies').append(...bodies.filter((b) => !b.parent || b.parent === 'Sun').map((b) => {
  const list = [b, ...(b.parent ? moonsOf(b) : [])], family = el('div', { className: 'family' }, ...list.map((x) => bodyButtons.get(x)));
  family.style.setProperty('--size', list.length);
  return family;
}));
await openBody(opened.body || store.view.body || 'Kerbin');
showSource();
renderGuest();

let last = '', followSaves = null;
async function startSources() {
  if (sources.hasServer) startServer(); else await startFile();
}
function startServer() {
  last = '';
  if (followSaves) return followSaves();
  let known = [];
  const load = async (save, live = false) => {
    try { const text = await sources.serverSave(save.name); if (!readOnly()) accept(text, { modified: save.modified, file: `${save.name}/persistent.sfs`, live, note: () => t('live', { time: time(save.modified) }) }); } catch (e) { fail(e); }
  };
  followSaves = (saves = known) => {
    known = saves;
    if (readOnly()) return;
    const list = $('saves'), chosen = saves.find((s) => s.name === list.value) ?? saves[0];
    list.replaceChildren(...saves.map((s) => el('option', { value: s.name, textContent: s.name })));
    $('saves-row').hidden = !saves.length;
    if (!chosen) return info(() => t('noServerSave'), true);
    list.value = chosen.name;
    list.onchange = () => { last = ''; load(saves.find((s) => s.name === list.value)); };
    const stamp = chosen.name + chosen.modified;
    if (stamp !== last) { last = stamp; load(chosen, true); }
  };
  sources.followServer(followSaves);
}
async function startFile() {
  const handle = await sources.recallHandle();
  if (handle && (await handle.queryPermission({ mode: 'read' })) === 'granted') follow(handle);
  else if (handle) {
    $('resume')?.remove();
    const resume = label('button', 'resume', { id: 'resume' });
    resume.addEventListener('click', async () => {
      if ((await handle.requestPermission({ mode: 'read' })) !== 'granted') return;
      if (readOnly()) leaveGuest(false);
      resume.remove();
      follow(handle);
    });
    $('open').parentElement.after(resume);
  }
}
if (!readOnly()) await startSources();
if (opened.error) fail(opened.error); // en dernier : le message d'une source le remplacerait

countVisit();

// Vignettes : chargées après le premier globe pour l'afficher au plus vite.
for (const b of bodies) if (b.biomes.length && !maps[b.name]) { await loadMap(b.name); thumb(b); }
