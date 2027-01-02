// Catalogue des relevés possibles et calcul de l'avancement. Aucune dépendance au DOM.
import { BREAKING_GROUND, DEFAULT_EXPERIMENTS, INSTRUMENTS, KITS, KSC, RECOVERY, SCANSAT, SITUATIONS, kitOf, rocBody } from './experiments.js';
import { LAYERS, coveragePercent, decodeCoverage, readyPoints } from './scansat.js';

// Identifiant conservé dans les choix enregistrés ; le nom affiché vient de src/locales/.
export const OTHER_MODS = 'Autres mods';

/** « Northern Basin », « NorthernBasin » et « northernbasin » désignent le même biome. */
export const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const DONE = 0.95; // KSP n'atteint le plafond qu'asymptotiquement

const SURFACE_LESS = new Set(['Sun', 'Jool']);

/** Remplace les valeurs par défaut par les définitions du jeu et des mods. `names` traduit les clés #autoLOC dans la langue `lang`. */
export function mergeDefinitions(definitions = [], names = {}, lang = 'en') {
  const map = new Map(DEFAULT_EXPERIMENTS.map((e) => [e.id, e]));
  for (const d of definitions) {
    const old = map.get(d.id);
    // Astéroïdes et comètes : un relevé par objet, pas une grille astre x situation.
    if (/^(asteroid|comet)Sample/i.test(d.id)) continue;
    // Masque nul : le mod choisit lui-même la situation. Sans règle connue, seuls les relevés
    // présents dans la sauvegarde peuvent être montrés (voir buildState).
    const own = !d.sit;
    if (own && !old) { map.set(d.id, { ...d, label: labelOf(d, names, lang), mod: d.mod ?? OTHER_MODS, dynamic: true }); continue; }
    const e = { ...old, ...d, label: labelOf(d, names, lang), mod: old ? old.mod : 'mod' in d ? d.mod : OTHER_MODS, defined: true };
    if (own) Object.assign(e, { sit: old.sit, biome: old.biome });
    // evaScience : le fichier annonce 63 mais le kit ne sert que posé ou dans l'espace.
    if (d.id === 'evaScience') e.sit = 49;
    if (d.id.startsWith('ROCScience_')) {
      Object.assign(e, { roc: true, mod: BREAKING_GROUND, body: old?.body || rocBody(d.id) });
      if (!e.body) continue;
    }
    map.set(d.id, e);
  }
  return [...map.values()];
}

/** Nom lisible : titre, traduction, ou identifiant découpé (« dmImagingPlatform » devient « Dm Imaging Platform »). */
export function labelOf(d, names = {}, lang = 'en') {
  const known = names[d.titleKey];
  // Texte simple : enregistré par une version précédente, qui ne gardait qu'une langue.
  const text = d.label || (typeof known === 'object' ? known[lang] ?? known.en ?? Object.values(known)[0] : known);
  if (text) return text;
  const words = d.id.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return words[0].toUpperCase() + words.slice(1);
}

/** Tous les relevés d'un astre : { id, key, exp, sit, biome, ksc, cap, rare } */
export function bodySubjects(body, experiments) {
  const list = [];
  const add = (exp, sit, biome, extra = {}) => {
    const suffix = biome ? biome.name.replace(/ /g, '') : '';
    const mult = body.multipliers[sit.id];
    list.push({
      id: `${exp.id}@${body.name}${sit.id}${suffix}`,
      key: `${exp.id}@${body.name}${sit.id}${norm(suffix)}`,
      alt: biome?.display && !extra.ksc ? `${exp.id}@${body.name}${sit.id}${norm(biome.display)}` : null,
      exp, sit: sit.id, biome: biome?.name ?? null,
      cap: exp.cap == null ? null : exp.cap * mult * (exp.halfWithoutTerrain && SURFACE_LESS.has(body.name) ? 0.5 : 1),
      ...extra,
    });
  };
  for (const exp of experiments) {
    if (exp.dynamic) continue;
    if (exp.body && exp.body !== body.name) continue;
    if (exp.atmosphere && !body.atmosphere) continue;
    if (exp.noAtmosphere && body.atmosphere) continue;
    for (const sit of SITUATIONS) {
      if (!(exp.sit & sit.bit)) continue;
      if (sit.bit <= 2 && SURFACE_LESS.has(body.name)) continue;
      if (sit.id === 'SrfSplashed' && !body.ocean) continue;
      if (sit.id.startsWith('Flying') && (!body.atmosphere || body.name === 'Sun')) continue;
      const byBiome = exp.biome & sit.bit && body.biomes.length;
      if (!byBiome) add(exp, sit, null);
      else {
        for (const biome of body.biomes) {
          if (biome.unreachable) continue;
          add(exp, sit, biome, { rare: sit.id === 'SrfSplashed' && !biome.wet });
        }
        if (body.name === 'Kerbin' && sit.id === 'SrfLanded') for (const k of KSC) add(exp, sit, k, { ksc: true });
      }
    }
  }
  return [...list, ...recoveries(body)];
}

const RETURN = { id: 'recovery', recovery: true };
function recoveries(body) {
  const home = body.name === 'Kerbin';
  return RECOVERY.filter((r) => (home ? !['FlewBy', 'Surfaced'].includes(r.id) : r.id !== 'Flew'))
    .filter((r) => r.id !== 'Surfaced' || !SURFACE_LESS.has(body.name))
    .map((r) => {
      // Depuis Kerbin, l'orbite vaut plus que le suborbital ; ailleurs c'est l'inverse.
      const base = home && r.id === 'Orbited' ? 12 : home && r.id === 'SubOrbited' ? 9.6 : r.cap;
      const id = `recovery@${body.name}${r.id}`;
      return { id, key: id, alt: null, exp: RETURN, sit: r.id, biome: null, cap: base * body.multipliers.Recovery };
    });
}

const decoded = new Map(); // carte encodée vers { cells, percent } : le décodage est coûteux
/** Couverture SCANsat d'un astre, ou null. */
export function coverageOf(save, body) {
  const map = save?.coverage?.get(body);
  if (!map) return null;
  if (!decoded.has(map)) {
    try {
      const cells = decodeCoverage(map);
      decoded.set(map, { cells, percent: Object.fromEntries(LAYERS.map((l) => [l.bit, coveragePercent(cells, l.bit)])) });
    } catch { decoded.set(map, null); }
  }
  return decoded.get(map);
}

const split = (id) => { const at = id.indexOf('@'); return at < 0 ? null : [id.slice(0, at), id.slice(at + 1)]; };

/** Croise le catalogue avec une sauvegarde et les cases cochées à la main. 
 *  Sans indice de DLC ni de mod, seul le jeu de base est compté. `choices` : { contenu: true ou false } imposé.
 *  Sans `spoilers`, `veiled` liste les bases dont le nom est à cacher. */
export function buildState(bodies, { experiments = mergeDefinitions(), save = null, manual = {}, choices = {}, spoilers = true } = {}) {
  const saved = new Map();
  for (const [id, s] of save?.subjects ?? []) {
    const parts = split(id);
    if (parts) saved.set(`${parts[0]}@${normTail(parts[1], bodies)}`, { id, ...s });
  }
  const aboard = new Map();
  for (const [id, vessels] of save?.aboard ?? []) {
    const parts = split(id);
    if (parts) aboard.set(`${parts[0]}@${normTail(parts[1], bodies)}`, vessels);
  }
  // La sauvegarde décrit la partie : elle l'emporte sur les définitions, qui décrivent l'installation.
  const detected = {};
  for (const mod of [BREAKING_GROUND, SCANSAT]) detected[mod] = save?.installed?.[mod] ?? experiments.some((e) => e.mod === mod && e.defined);
  for (const e of experiments) if (e.mod) detected[e.mod] ??= true;
  const isOn = (mod) => !mod || (choices[mod] ?? detected[mod] ?? true);
  const active = experiments.filter((e) => isOn(e.mod));
  const byId = new Map(experiments.map((e) => [e.id, e]));
  const matched = new Set();
  const result = new Map();
  for (const body of bodies) {
    const catalogue = bodySubjects(body, active);
    const known = new Set(catalogue.flatMap((s) => [s.key, s.alt]));
    // Relevés de mods absents du catalogue : la sauvegarde suffit à les placer.
    for (const key of new Set([...saved.keys(), ...aboard.keys()])) {
      if (known.has(key)) continue;
      const s = fromSave(key, saved.get(key)?.id, body, byId);
      if (!s) continue;
      if (s.exp.mod) detected[s.exp.mod] ??= true;
      if (isOn(s.exp.mod)) catalogue.push(s);
      else matched.add(key);
    }
    const coverage = coverageOf(save, body.name);
    const kept = [];
    for (const s of catalogue) {
      const key = saved.has(s.key) || aboard.has(s.key) || !s.alt ? s.key : s.alt;
      const hit = saved.get(key);
      if (hit) matched.add(key);
      if (s.rare && !hit && !manual[s.id]) continue; // amerrissage en biome terrestre : montré s'il existe
      const cap = hit?.cap || s.cap;
      const ratio = manual[s.id] ? 1 : hit?.cap ? Math.min(1, hit.sci / hit.cap) : 0;
      const item = { ...s, cap, ratio, sci: hit?.sci ?? 0, manual: !!manual[s.id], aboard: aboard.get(key) ?? null, done: ratio >= DONE };
      const layer = LAYERS.find((l) => l.exp === s.exp.id);
      // Un lien de partage ne contient pas la couverture : ne pas annoncer 0 %.
      if (layer && !save?.partial) {
        item.coverage = coverage?.percent[layer.bit] ?? 0;
        item.ready = item.done ? 0 : readyPoints(item.coverage, cap, item.sci);
      }
      kept.push(item);
    }
    result.set(body.name, kept);
  }
  const extra = [...saved].filter(([k]) => !matched.has(k)).map(([, s]) => s);
  const content = Object.keys(detected).sort((a, b) => a.localeCompare(b)).map((name) => ({ name, detected: detected[name], on: isOn(name) }));
  return { subjects: result, veiled: spoilers ? new Set() : veiledNames(result.get('Kerbin')), extra, content, mods: content.filter((c) => c.on).map((c) => c.name) };
}

/** Base secrète de Kerbin : son nom est caché tant qu'aucun relevé n'y est commencé. */
const SECRET = ['Baikerbanur', 'BaikerbanurLaunchpad'];
const veiledNames = (kerbin = []) => new Set(kerbin.some((s) => SECRET.includes(s.biome) && (s.done || s.sci > 0 || s.aboard)) ? [] : SECRET);

function fromSave(key, id, body, byId) {
  const [expId, tail] = split(key);
  if (!tail.startsWith(body.name)) return null;
  const sit = SITUATIONS.find((s) => tail.slice(body.name.length).startsWith(s.id));
  if (!sit) return null;
  const suffix = tail.slice(body.name.length + sit.id.length);
  const same = (x) => norm(x.name) === suffix || (x.display && norm(x.display) === suffix);
  const biome = suffix ? body.biomes.find(same) : null;
  const ksc = suffix && !biome && body.name === 'Kerbin' ? KSC.find(same) : null;
  if (suffix && !biome && !ksc) return null;
  const def = byId.get(expId);
  const exp = def && !def.dynamic && !def.mod
    ? def : { ...def, id: expId, label: def?.label ?? labelOf({ id: expId }), mod: def?.mod ?? OTHER_MODS };
  return { id: id ?? key, key, alt: null, exp, sit: sit.id, biome: (biome ?? ksc)?.name ?? null, cap: def?.cap ? def.cap * body.multipliers[sit.id] : null, ...(ksc && { ksc: true }) };
}

function normTail(tail, bodies) {
  const body = bodies.map((b) => b.name).filter((n) => tail.startsWith(n)).sort((a, b) => b.length - a.length)[0];
  if (!body) return tail;
  const rest = tail.slice(body.length);
  const sit = SITUATIONS.find((s) => rest.startsWith(s.id));
  return sit ? body + sit.id + norm(rest.slice(sit.id.length)) : tail;
}

export function tally(list) {
  const t = { total: list.length, done: 0, sci: 0, left: 0, aboard: 0, ready: 0 };
  for (const s of list) {
    if (s.done) t.done++;
    else {
      if (s.cap) t.left += s.cap * (1 - s.ratio);
      if (s.aboard) t.aboard++;
      t.ready += s.ready ?? 0;
    }
    t.sci += s.sci;
  }
  t.ratio = t.total ? t.done / t.total : 0;
  return t;
}

/** Ce qu'on peut faire avec ces relevés : une ligne par expérience, groupées selon le matériel ; celles qui sont finies en dernier. */
export function planOf(list) {
  const rows = [...new Map(list.filter((s) => !s.exp.recovery).map((s) => [s.exp.id, s.exp])).values()].map((exp) => {
    const of = list.filter((s) => s.exp.id === exp.id);
    return { exp, kit: kitOf(exp), list: of, byBiome: of.some((s) => s.biome), ...tally(of) };
  });
  const over = (r) => r.done === r.total;
  return KITS.map((kit) => ({ kit, rows: rows.filter((r) => r.kit === kit).sort((a, b) => over(a) - over(b)) })).filter((g) => g.rows.length);
}

/** Situations que traverse un véhicule posé ou en orbite (`low` et `high` en km). */
export function situationsOf(v, body) {
  if (v.kind !== 'orbiting') return [v.splashed ? 'SrfSplashed' : 'SrfLanded'];
  const limit = body.spaceAltitude / 1000;
  return [...(v.low < limit ? ['InSpaceLow'] : []), ...(v.high > limit ? ['InSpaceHigh'] : [])];
}
const canWork = (v) => (v.crew ?? []).some((k) => k.trait !== 'Tourist');
const byHand = (part) => part === 'evaScienceKit' || part.startsWith('Deployed'); // à sortir de la soute par un kerbal
const measures = (part, exp) => (part.startsWith('RobotArmScanner') ? exp.roc : INSTRUMENTS[part]?.includes(exp.id));
/** Situations de l'orbite où un instrument du véhicule sert, que la science y soit déjà prise ou non.
 *  Un laboratoire ne fait pas de relevé ; l'instrument d'un mod inconnu est supposé servir partout. */
export function equippedFor(v, body, subjects) {
  const parts = (v.gear ?? []).map(({ part }) => part).filter((part) => part !== 'lab' && (canWork(v) || !byHand(part)));
  const serves = (part, sit) => (!INSTRUMENTS[part] && !part.startsWith('RobotArmScanner')) || subjects.some((s) => (s.exp.mod === SCANSAT || s.sit === sit) && measures(part, s.exp));
  return situationsOf(v, body).filter((sit) => parts.some((part) => serves(part, sit)));
}
/** Science qu'un véhicule peut encore prendre là où il est : [{ source, left, lines: [{ exp, sit, biomes, left }] }].
 *  `source` : pièce, ou 'eva' et 'crewReport' si un kerbal est à bord (un touriste ne fait pas de relevé). `biome` : celui où il est posé.
 *  Un relevé déjà à bord d'un véhicule ne compte plus. SCANsat mesure depuis toute orbite, sans situation (`sit` nul). */
export function chancesOf(v, body, subjects, biome = null) {
  const landed = v.kind !== 'orbiting', sits = situationsOf(v, body), able = canWork(v);
  const here = subjects.filter((s) => !s.done && !s.aboard && !s.ksc && !s.exp.recovery && (s.exp.mod === SCANSAT ? !landed : sits.includes(s.sit) && (!landed || !s.biome || s.biome === biome)));
  const find = (source, wanted) => {
    const lines = new Map();
    for (const s of here) {
      const left = (s.cap ?? 0) * (1 - s.ratio);
      if (!wanted(s.exp) || left < 0.05) continue;
      const sit = s.exp.mod === SCANSAT ? null : s.sit, key = `${s.exp.id}@${sit}`;
      if (!lines.has(key)) lines.set(key, { exp: s.exp, sit, biomes: [], left: 0 });
      const line = lines.get(key);
      line.left += left;
      if (s.biome) line.biomes.push(s.biome);
    }
    return { source, left: [...lines.values()].reduce((sum, l) => sum + l.left, 0), lines: [...lines.values()] };
  };
  return [
    ...(v.gear ?? []).filter(({ part }) => able || !byHand(part)).map(({ part }) => find(part, (exp) => measures(part, exp))),
    ...(able ? [find('eva', (exp) => ['evaReport', 'surfaceSample'].includes(exp.id)), find('crewReport', (exp) => exp.id === 'crewReport')] : []),
  ].filter((c) => c.lines.length);
}

/** Points obtenus et plafond d'une liste. Un relevé coché à la main n'a pas de valeur connue : il compte pour son plafond. */
export function gathered(list) {
  const g = { sci: 0, cap: 0 };
  for (const s of list) {
    g.sci += s.manual ? Math.max(s.sci, s.cap ?? 0) : s.sci;
    g.cap += Math.max(s.cap ?? 0, s.sci);
  }
  return g;
}
