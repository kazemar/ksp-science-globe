// Lecture des fichiers de KSP (ConfigNode) et de l'export JSON du plugin. Aucune dépendance au DOM.

/**
 * Parcourt un ConfigNode ligne à ligne sans construire l'arbre complet : une sauvegarde
 * peut dépasser 50 Mo. `onClose(nom, valeurs, pile)` est appelé à la fermeture des nœuds voulus.
 */
export function scan(text, wanted, onClose) {
  const stack = [];
  let pending = '';
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    let line = text.slice(start, end).trim();
    start = end + 1;
    const comment = line.indexOf('//');
    if (comment === 0 || (comment > 0 && line[comment - 1] !== ':')) line = line.slice(0, comment).trim();
    if (!line) continue;
    if (line.endsWith('{')) {
      stack.push({ name: line.slice(0, -1).trim() || pending, values: {} });
      pending = '';
    } else if (line === '}') {
      const node = stack.pop();
      if (node && wanted.has(node.name)) onClose(node.name, node.values, stack);
    } else {
      const eq = line.indexOf('=');
      if (eq < 0) pending = line;
      else if (stack.length) {
        const { values } = stack[stack.length - 1];
        const key = line.slice(0, eq).trim();
        if (!(key in values)) values[key] = line.slice(eq + 1).trim();
      }
    }
  }
}

/** Erreur à montrer : `key` est la clé du texte traduit, le message français sert aux journaux et aux tests. */
const failure = (key, message) => Object.assign(new Error(message), { key });

const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);

// Numéro d'un astre (REF) dans les sauvegardes qui n'écrivent pas encore son nom (IDENT).
const BODY_NUMBERS = ['Sun', 'Kerbin', 'Mun', 'Minmus', 'Moho', 'Eve', 'Duna', 'Ike', 'Jool', 'Laythe', 'Vall', 'Bop', 'Tylo', 'Gilly', 'Pol', 'Dres', 'Eeloo'];
const bodyOf = (orbit) => orbit.IDENT?.split('/').at(-1) || BODY_NUMBERS[orbit.REF];
/** Types de véhicules du jeu, dans l'ordre d'affichage. Le reste (débris, astéroïdes, kerbals en AEV, science déployée) n'en est pas. */
export const VEHICLES = ['Station', 'Ship', 'Lander', 'Base', 'Rover', 'Plane', 'Relay', 'Probe'];
/** Véhicule posé ou en orbite ; null s'il vole, quitte l'astre ou n'est pas un véhicule. `sma` en mètres, depuis le centre de l'astre. */
function vesselAt({ type, sit, name, lat, lon }, orbit) {
  if (!VEHICLES.includes(type)) return null;
  const body = bodyOf(orbit), sma = parseFloat(orbit.SMA), ecc = parseFloat(orbit.ECC);
  if (['LANDED', 'SPLASHED', 'PRELAUNCH'].includes(sit)) { const mark = markAt('landed', body, name, lat, lon); return mark && { ...mark, type }; }
  return sit === 'ORBITING' && body && sma > 0 && ecc >= 0 && ecc < 1 ? { kind: 'orbiting', body, name: name || '', type, sma, ecc } : null;
}
/** Drapeau ou repère de navigation ; null si la position est illisible. Longitude ramenée entre -180 et 180. */
function markAt(kind, body, name, lat, lon) {
  const [y, x] = [parseFloat(lat), parseFloat(lon)];
  return body && Number.isFinite(x) && Math.abs(y) <= 90 ? { kind, body, name: name || '', lat: y, lon: ((((x + 180) % 360) + 360) % 360) - 180 } : null;
}

/** Sauvegarde .sfs vers { title, subjects: Map(id vers {sci, cap, mult}), aboard: Map(id vers [vaisseaux]),
 *  coverage: Map(astre vers carte SCANsat encodée), marks: [{ kind: 'flags' ou 'waypoints', body, name, lat, lon }], vessels: véhicules posés ({ kind: 'landed', type, body, name, lat, lon }) ou en orbite ({ kind: 'orbiting', type, body, name, sma, ecc }), version, installed: contenu détecté (voir detect) } */
export function parseSave(text) {
  const subjects = new Map();
  const aboard = new Map();
  let title = '';
  const coverage = new Map();
  const marks = [], vessels = [];
  let scanScenario = false;
  let deployed = false; // scénario DeployedScience présent : KSP 1.7.1 ou plus
  let seismic = false;
  let loaded = null;
  let version = '';
  let isSave = false;
  scan(text, new Set(['GAME', 'Science', 'ScienceData', 'SCENARIO', 'Body', 'ENTRY', 'LoaderInfo', 'ORBIT', 'WAYPOINT']), (name, v, stack) => {
    if (name === 'GAME') {
      isSave = true;
      version = v.version || '';
      title = (v.Title || '').replace(/\s*\((CAREER|SCIENCE|SANDBOX)[^)]*\)\s*$/, '');
    } else if (name === 'Science' && v.id) {
      subjects.set(v.id, { sci: num(v.sci), cap: num(v.cap), mult: num(v.sbv) });
    } else if (name === 'SCENARIO') {
      if (v.name === 'SCANcontroller') scanScenario = true;
      if (v.name === 'DeployedScience') deployed = true;
    } else if (name === 'ENTRY') {
      // Le jeu écrit toujours DeployedScience, mais ne le remplit que si le fichier de réglages de
      // Breaking Ground (Serenity/Resources/DeployedScience.cfg) est installé, même sur une partie neuve.
      if (v.BodyName && stack.at(-1)?.name === 'SEISMICENERGY') seismic = true;
    } else if (name === 'ORBIT') {
      const vessel = stack.at(-1); // un drapeau planté est un « vaisseau », et seule son orbite nomme l'astre
      if (vessel?.name === 'VESSEL' && vessel.values.type === 'Flag') marks.push(markAt('flags', bodyOf(v), vessel.values.name, vessel.values.lat, vessel.values.lon));
      else if (vessel?.name === 'VESSEL') vessels.push(vesselAt(vessel.values, v));
    } else if (name === 'WAYPOINT') {
      if (stack.at(-1)?.values.name === 'ScenarioCustomWaypoints') marks.push(markAt('waypoints', v.celestialName, v.name, v.latitude, v.longitude));
    } else if (name === 'LoaderInfo') {
      loaded = v; // dossiers et DLL vus par le jeu : True = chargé au dernier lancement
    } else if (name === 'Body') {
      if (v.Name && v.Map && stack.some((n) => n.values.name === 'SCANcontroller')) coverage.set(v.Name, v.Map);
    } else if (name === 'ScienceData' && v.subjectID) {
      const vessel = stack.find((n) => n.name === 'VESSEL')?.values.name || '';
      if (!aboard.has(v.subjectID)) aboard.set(v.subjectID, new Set());
      aboard.get(v.subjectID).add(vessel);
    }
  });
  if (!isSave) throw failure('errNotSave', "Ce fichier n'est pas une sauvegarde KSP (nœud GAME absent).");
  return { title, subjects, aboard: new Map([...aboard].map(([k, s]) => [k, [...s]])), coverage, marks: marks.filter(Boolean), vessels: vessels.filter(Boolean), version, installed: detect() };

  /** true = présent, false = absent, clé manquante = la sauvegarde ne permet pas de savoir. */
  function detect() {
    const ids = [...subjects.keys()];
    const on = (value) => value === 'True';
    const scan = ids.some((id) => id.startsWith('SCANsat')) || (loaded && 'SCANsat' in loaded ? on(loaded.SCANsat) : scanScenario);
    const dlc = seismic || ids.some((id) => /^(deployed|ROCScience_)/.test(id));
    const plugins = Object.keys(loaded ?? {}).filter((k) => on(loaded[k]) && !/ v|^ModuleManager|^SCAN(sat|mechjeb)/.test(k));
    return { ...(dlc || deployed ? { 'Breaking Ground': dlc } : {}), SCANsat: scan, plugins };
  }
}

/** Export du plugin (voir plugin/README.md) */
export function parseExport(text) {
  const data = JSON.parse(text);
  if (data.format !== 'ksp-science-export') throw failure('errNotExport', "Ce JSON n'est pas un export du plugin KspScienceExport.");
  return {
    title: String(data.save ?? ''),
    subjects: new Map(data.subjects.map((s) => [String(s.id), { sci: num(s.sci), cap: num(s.cap), mult: num(s.mult) }])),
    aboard: new Map(),
    coverage: new Map(),
    experiments: data.experiments?.map(fromDefinition),
  };
}

function fromDefinition(d) {
  const flag = (x) => String(x).toLowerCase() === 'true';
  return {
    id: String(d.id),
    label: d.title && !String(d.title).startsWith('#') ? String(d.title) : null,
    titleKey: String(d.title ?? '').startsWith('#') ? String(d.title) : null,
    cap: num(d.scienceCap),
    sit: num(d.situationMask),
    biome: num(d.biomeMask),
    atmosphere: flag(d.requireAtmosphere),
    noAtmosphere: flag(d.requireNoAtmosphere),
  };
}

/** Dossier d'origine dans GameData vers nom affiché ; null pour le jeu de base. */
function modFromPath(path) {
  if (/^Squad\//i.test(path)) return null;
  if (/^SquadExpansion\/Serenity\//i.test(path)) return 'Breaking Ground';
  return path.split('/')[path.startsWith('SquadExpansion/') ? 1 : 0];
}

/**
 * ScienceDefs.cfg d'un mod, ou GameData/ModuleManager.ConfigCache qui rassemble ceux de tous les mods
 * après application des correctifs. Dans le cache, chaque nœud est rangé sous UrlConfig { parentUrl = ... }.
 */
export function parseScienceDefs(text) {
  const list = [];
  scan(text, new Set(['EXPERIMENT_DEFINITION']), (_, v, stack) => {
    if (!v.id) return;
    const origin = stack.find((n) => n.name === 'UrlConfig')?.values.parentUrl;
    list.push({ ...fromDefinition(v), ...(origin && { mod: modFromPath(origin) }) });
  });
  if (!list.length) throw failure('errNoExperiment', 'Aucune expérience trouvée dans ce fichier.');
  return list;
}

// Langues de KSP vers les nôtres.
const GAME_LANGUAGES = { 'en-us': 'en', 'fr-fr': 'fr', 'de-de': 'de', 'es-es': 'es', 'es-mx': 'es', 'zh-cn': 'zh' };

/** Fichiers de traduction (Localization) : clé vers { langue: texte }. */
export function parseNames(text, keys = null) {
  const names = {};
  scan(text, new Set(Object.keys(GAME_LANGUAGES)), (language, values) => {
    for (const [key, value] of Object.entries(values)) {
      if (keys && !keys.has(key)) continue;
      const entry = (names[key] ??= {}), lang = GAME_LANGUAGES[language];
      if (language === 'es-mx' && entry.es) continue; // l'espagnol d'Espagne l'emporte
      entry[lang] = value.replace(/<<.*?>>/g, '').trim();
    }
  });
  return names;
}

/** Reconnaît le type de fichier d'après son contenu */
export function parseAny(text) {
  if (/^\s*\{/.test(text.slice(0, 200).replace(/^\uFEFF/, ''))) return { kind: 'state', ...parseExport(text) };
  if (/^\s*GAME\s*\{/m.test(text.slice(0, 2000))) return { kind: 'state', ...parseSave(text) };
  if (text.includes('EXPERIMENT_DEFINITION')) {
    const experiments = parseScienceDefs(text);
    const names = parseNames(text, new Set(experiments.map((e) => e.titleKey).filter(Boolean)));
    return { kind: 'defs', experiments, names, complete: /\bUrlConfig\b/.test(text) };
  }
  if (/\bLocalization\s*\{/.test(text)) return { kind: 'names', names: parseNames(text) };
  return { kind: 'state', ...parseSave(text) };
}
