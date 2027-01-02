// Lien de partage et fichier de configuration. Aucune dépendance au DOM.
// Un lien ou un fichier peut venir de n'importe qui : tout est relu champ par champ, rien n'est repris tel quel.
import { DEFAULT_EXPERIMENTS } from './experiments.js';
import { bodySubjects, mergeDefinitions } from './model.js';
import { ORBIT_COLORS } from './palettes.js';
import { VEHICLES } from './sfs.js';
import { deflate } from './xlsx.js';

const FORMAT = 'ksp-science-globe-config';
const MAX = 4e6; // taille maximale d'une progression décompressée
const failure = (key, message) => Object.assign(new Error(message), { key });

// ---- Relecture ----
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const number = (v) => (Number.isFinite(v) ? v : 0);
const list = (v) => (Array.isArray(v) ? v : []);
const entries = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : []);
const table = (v, clean) => Object.fromEntries(entries(v).map(([k, x]) => [k, clean(x)]));

const cleanDefinition = (d) => ({
  id: text(d?.id), label: text(d?.label) || null, titleKey: text(d?.titleKey) || null, cap: number(d?.cap), sit: number(d?.sit), biome: number(d?.biome),
  atmosphere: d?.atmosphere === true, noAtmosphere: d?.noAtmosphere === true, ...(d && 'mod' in d && { mod: text(d.mod) || null }),
});
const cleanStops = (stops) => list(stops).slice(0, 256).filter((c) => Array.isArray(c) && c.length === 3 && c.every((x) => Number.isInteger(x) && x >= 0 && x <= 255));
const cleanPalettes = (palettes) => list(palettes).map((p) => ({
  id: `gpl:${text(p?.id).replace(/^gpl:/, '')}`, name: text(p?.name, 40) || 'GPL', stops: cleanStops(p?.stops), ...(Number.isInteger(p?.outline) && { outline: p.outline }),
})).filter((p) => p.stops.length >= 3);
const cleanView = (v) => ({ mode: text(v?.mode), layer: number(v?.layer), situation: text(v?.situation, 20), body: text(v?.body), projection: text(v?.projection) });
const cleanSave = (s) => (s && typeof s === 'object' ? {
  title: text(s.title), version: text(s.version, 20), modified: number(s.modified), file: text(s.file),
  subjects: new Map(list(s.subjects).filter((e) => typeof e?.[0] === 'string').map(([id, x]) => [id, { sci: number(x?.sci), cap: number(x?.cap), mult: number(x?.mult) }])),
  aboard: new Map(list(s.aboard).filter((e) => typeof e?.[0] === 'string').map(([id, v]) => [id, list(v).map((x) => text(x))])),
  coverage: new Map(list(s.coverage).filter((e) => typeof e?.[0] === 'string' && typeof e[1] === 'string')),
  ...(Number.isFinite(s.time) && { time: s.time }),
  marks: list(s.marks).filter((m) => ['flags', 'waypoints'].includes(m?.kind)).map((m) => ({ kind: m.kind, body: text(m.body), name: text(m.name), lat: number(m.lat), lon: number(m.lon) })),
  vessels: list(s.vessels).filter((v) => ['landed', 'orbiting'].includes(v?.kind) && VEHICLES.includes(v.type)).map((v) => ({
    kind: v.kind, type: v.type, body: text(v.body), name: text(v.name), ...(v.kind === 'landed' ? { lat: number(v.lat), lon: number(v.lon), ...(v.splashed === true && { splashed: true }) } : { sma: number(v.sma), ecc: number(v.ecc), ...(Number.isFinite(v.inc) && { inc: v.inc }), ...(v.turn && { turn: { lan: number(v.turn.lan), lpe: number(v.turn.lpe), mean: number(v.turn.mean), epoch: number(v.turn.epoch) } }) }),
    ...(Array.isArray(v.crew) && { // absent des fichiers plus anciens
      crew: v.crew.map((k) => ({ name: text(k?.name), trait: text(k?.trait, 40) })), gear: list(v.gear).map((g) => ({ part: text(g?.part), count: number(g?.count) })).filter((g) => g.part),
      reports: number(v.reports), science: number(v.science), ...(v.lab && { lab: { science: number(v.lab.science), data: number(v.lab.data) } }),
    }),
  })),
  installed: Object.fromEntries(entries(s.installed).flatMap(([k, v]) => (typeof v === 'boolean' ? [[k, v]] : k === 'plugins' ? [[k, list(v).map((x) => text(x))]] : []))),
} : null);

// ---- Fichier de configuration ----
/** Réglages et partie vers objet JSON : les Map deviennent des listes. */
export const serialize = (store) => ({ ...store, save: store.save && { ...store.save, subjects: [...store.save.subjects], aboard: [...store.save.aboard], coverage: [...store.save.coverage] } });
export const makeConfig = (store) => JSON.stringify({ format: FORMAT, version: 1, ...serialize(store) });
export const isConfig = (content) => /^\s*\{\s*"format"\s*:\s*"ksp-science-globe-config"/.test(content.slice(0, 200));
export function parseConfig(content) {
  let c;
  try { c = JSON.parse(content); } catch { throw failure('errConfig', 'Fichier de configuration illisible.'); }
  if (c?.version !== 1) throw failure('errConfig', 'Version de configuration inconnue.');
  return {
    lang: text(c.lang, 10), palette: text(c.palette), palettes: cleanPalettes(c.palettes), reversed: c.reversed === true, orbitColor: Object.hasOwn(ORBIT_COLORS, c.orbitColor) ? c.orbitColor : null, flat: c.flat === true, spoilers: c.spoilers === true, mapSpoilers: c.mapSpoilers === true,
    scanSpoilers: (c.scanSpoilers ?? c.mapSpoilers) === true, // les fichiers plus anciens n'ont qu'un choix pour les deux vues
    view: cleanView(c.view),
    manual: table(c.manual, (x) => table(x, () => 1)), choices: table(c.choices, (x) => table(x, (on) => on === true)),
    definitions: list(c.definitions).map(cleanDefinition).filter((d) => d.id), names: table(c.names, (x) => (typeof x === 'string' ? text(x) : table(x, (y) => text(y)))),
    sites: table(c.sites, (on) => on === true), complete: c.complete === true, save: cleanSave(c.save), example: c.example === true,
  };
}

// ---- Lien ----
const toBase64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function inflate(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), decoder = new TextDecoder();
  let out = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.length;
    if (size > MAX) { reader.cancel().catch(() => {}); throw new Error('trop grand'); } // contre les données piégées
    out += decoder.decode(value, { stream: true });
  }
}
const hex = (stops) => stops.map((c) => c.map((x) => x.toString(16).padStart(2, '0')).join('')).join('');

const capsOf = (bodies, experiments) => new Map(bodies.flatMap((b) => bodySubjects(b, experiments).map((s) => [s.id, s.cap])));

/** Progression vers texte : un en-tête JSON, puis les relevés commencés, groupés par expérience et situation.
 *  Ligne : « Midlands 54 ac12.5 » = biome, pourcentage (absent si 100), a pour à bord, m pour coché à la main, c et plafond si le catalogue ne le connaît pas. */
function packProgress(bodies, state, experiments, { title, version, example }) {
  const base = new Map(DEFAULT_EXPERIMENTS.map((e) => [e.id, e])), on = new Set(state.mods);
  const own = experiments.filter((e) => (!e.mod || on.has(e.mod)) && !['cap', 'sit', 'biome'].every((k) => e[k] === base.get(e.id)?.[k]))
    .map((e) => ({ id: e.id, label: e.label, cap: e.cap, sit: e.sit, biome: e.biome, ...(e.atmosphere && { atmosphere: true }), ...(e.noAtmosphere && { noAtmosphere: true }), ...(e.mod && { mod: e.mod }) }));
  const caps = capsOf(bodies, mergeDefinitions(own.map(cleanDefinition))), groups = new Map();
  for (const s of [...state.subjects.values()].flat()) {
    if (!s.ratio && !s.aboard) continue;
    const cut = s.biome || s.ksc ? s.id.indexOf(s.sit) + s.sit.length : s.id.length, head = s.id.slice(0, cut);
    const percent = s.manual || s.ratio >= 1 ? 100 : Math.max(s.ratio ? 1 : 0, Math.floor(s.ratio * 100 + 1e-9)), known = caps.get(s.id);
    const odd = s.cap && (!known || Math.abs(known - s.cap) > Math.max(0.05, known * 0.005));
    const flags = (s.aboard ? 'a' : '') + (s.manual ? 'm' : '') + (odd ? `c${Math.round(s.cap * 100) / 100}` : '');
    if (!groups.has(head)) groups.set(head, []);
    groups.get(head).push([s.id.slice(cut), percent < 100 || flags ? percent : '', flags].join(' ').trimEnd());
  }
  const content = state.content.map((c) => [c.name, c.on]);
  return [JSON.stringify({ t: title, v: version, e: example ? 1 : 0, c: content, x: own }), ...[...groups].flatMap(([head, rows]) => [`>${head}`, ...rows])].join('\n');
}

function unpackProgress(bodies, content) {
  const [first, ...lines] = content.split('\n'), h = JSON.parse(first);
  const title = text(h.t), definitions = list(h.x).map((d) => cleanDefinition(d)).filter((d) => d.id);
  const caps = capsOf(bodies, mergeDefinitions(definitions)), subjects = new Map(), aboard = new Map(), manual = {};
  let head = '';
  for (const line of lines) {
    if (line.startsWith('>')) { head = line.slice(1); continue; }
    const [, biome, percent, flags] = line.match(/^(\S*)(?: (\d+))?(?: ([amc\d.]+))?$/) ?? [];
    if (biome === undefined) continue;
    const id = head + biome, ratio = Math.min(100, Number(percent ?? 100)) / 100;
    const cap = Number(flags?.match(/c([\d.]+)/)?.[1]) || caps.get(id) || 0;
    if (flags?.includes('a')) aboard.set(id, []); // le nom des vaisseaux n'est pas partagé
    if (flags?.includes('m')) manual[id] = 1;
    else if (ratio) subjects.set(id, cap ? { sci: ratio * cap, cap, mult: 1 } : { sci: ratio, cap: 1, mult: 1 });
  }
  return {
    definitions, names: {}, complete: true, example: h.e === 1,
    manual: { [title]: manual }, choices: { [title]: Object.fromEntries(list(h.c).filter((c) => typeof c?.[0] === 'string').map(([k, on]) => [k, on === true])) },
    save: { title, version: text(h.v, 20), subjects, aboard, coverage: new Map(), installed: {}, partial: true },
  };
}

/** Partie de l'adresse après l'astre. `progress` : { bodies, state, experiments, title, version, example }, ou null pour l'affichage seul. */
export async function encodeShare({ mode, layer, situation, lang, palette, reversed }, progress = null) {
  const q = new URLSearchParams({ share: 1, view: mode, lang });
  if (mode === 'scan') q.set('layer', layer);
  if (mode === 'progress' && situation) q.set('situation', situation);
  if (palette.id.startsWith('gpl:')) { q.set('colors', hex(palette.stops)); q.set('name', palette.name); } else q.set('palette', palette.id);
  if (reversed) q.set('reversed', 1);
  if (progress) q.set('p', toBase64(await deflate(new TextEncoder().encode(packProgress(progress.bodies, progress.state, progress.experiments, progress)), 'deflate-raw')));
  return `&${q}`;
}

/** Adresse vers { body, suffix, view, data } ; `data` est null sans progression, `view` est null pour une adresse ordinaire. */
export async function decodeShare(hash, bodies) {
  const [body, ...rest] = hash.replace(/^#/, '').split('&'), q = new URLSearchParams(rest.join('&'));
  if (q.get('share') !== '1') return { body, suffix: '', view: null, data: null };
  const view = {
    lang: text(q.get('lang'), 10), palette: text(q.get('palette')), palettes: [], reversed: q.get('reversed') === '1',
    view: { mode: text(q.get('view')), layer: Number(q.get('layer')) || 0, situation: text(q.get('situation'), 20), body, projection: '' },
  };
  const colors = q.get('colors') ?? '';
  if (/^(?:[0-9a-f]{6}){3,256}$/.test(colors)) {
    const stops = colors.match(/.{6}/g).map((c) => c.match(/../g).map((x) => parseInt(x, 16)));
    view.palettes = cleanPalettes([{ id: 'gpl:share', name: q.get('name'), stops }]);
    view.palette = 'gpl:share';
  }
  let data = null;
  if (q.get('p')) {
    try { data = unpackProgress(bodies, await inflate(fromBase64(q.get('p')))); } catch { throw failure('errLink', 'Lien de partage incomplet ou abîmé.'); }
  }
  return { body, suffix: `&${rest.join('&')}`, view, data };
}
