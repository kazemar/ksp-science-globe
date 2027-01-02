// Langue de l'interface : textes, pluriels, nombres et heures. Aucune dépendance au DOM.
import en from './locales/en.js';
import fr from './locales/fr.js';
import de from './locales/de.js';
import es from './locales/es.js';
import zh from './locales/zh.js';
import biomes from './locales/biomes.js';
import parts from './locales/parts.js';

export const DEFAULT_LANGUAGE = 'en';
// `locale` règle nombres, heures et pluriels.
export const LANGUAGES = [
  { id: 'en', name: 'English', locale: 'en-US', texts: en },
  { id: 'fr', name: 'Français', locale: 'fr-FR', texts: fr },
  { id: 'de', name: 'Deutsch', locale: 'de-DE', texts: de },
  { id: 'es', name: 'Español', locale: 'es-ES', texts: es },
  { id: 'zh', name: '中文（简体）', locale: 'zh-CN', texts: zh },
];

/** Première langue traduite parmi celles du navigateur (« fr-CA » vaut « fr »), sinon l'anglais. */
export const preferredLanguage = (wanted) => (wanted ?? []).map((x) => String(x).toLowerCase().split('-')[0]).find((id) => LANGUAGES.some((l) => l.id === id)) ?? DEFAULT_LANGUAGE;

let current, numbers, percents, plurals;
export function setLanguage(id) {
  current = LANGUAGES.find((l) => l.id === id) ?? LANGUAGES.find((l) => l.id === DEFAULT_LANGUAGE);
  numbers = new Intl.NumberFormat(current.locale, { maximumFractionDigits: 1 });
  percents = new Intl.NumberFormat(current.locale, { style: 'percent', maximumFractionDigits: 1 });
  plurals = new Intl.PluralRules(current.locale);
  return current;
}
setLanguage(DEFAULT_LANGUAGE);

export const language = () => current;
/** Nom d'un biome dans la langue courante ; l'anglais si le jeu ne le traduit pas. */
export const biomeName = (biome) => biomes[biome.display]?.[current.id] ?? biome.display;
/** Nom d'un instrument ; pour une pièce de mod inconnue, son identifiant. */
export const partName = (part) => (Object.hasOwn(parts, part) ? parts[part][current.id] : part);
export const num = (n) => numbers.format(n);
/** Pourcentage déjà sur 100. */
export const pct = (n) => percents.format(n / 100);
export const time = (d) => new Date(d).toLocaleTimeString(current.locale, { hour: '2-digit', minute: '2-digit' });
/** Date courte, « 30/12/26 - 14:05 », la même dans toutes les langues ; vide si elle est inconnue. */
export function stamp(d) {
  const x = new Date(d || NaN), two = (n) => String(n % 100).padStart(2, '0');
  return Number.isNaN(x.getTime()) ? '' : `${two(x.getDate())}/${two(x.getMonth() + 1)}/${two(x.getFullYear())} - ${two(x.getHours())}:${two(x.getMinutes())}`;
}
export const longDate = (d) => new Date(d).toLocaleDateString(current.locale, { dateStyle: 'long' });

/** Texte dans la langue courante, sinon en anglais. `{x}` est remplacé par params.x ; un texte décliné
 *  ({ one, other… }) est choisi d'après params.n. */
export function t(key, params = {}) {
  let text = current.texts[key] ?? en[key] ?? key;
  if (typeof text === 'object') text = text[plurals.select(params.n)] ?? text.other;
  return text.replace(/\{(\w+)\}/g, (_, k) => (typeof params[k] === 'number' ? num(params[k]) : params[k]));
}

/** Certains textes sont facultatifs, comme la pièce d'une expérience de mod. */
export const hasText = (key) => key in en;

/** Nom d'une expérience : le nôtre si elle est connue, sinon celui fourni par le mod. */
export function experimentName(exp) {
  const key = exp.feature ? `roc.${exp.feature}` : `exp.${exp.id}`;
  return key in en ? t(key) : exp.label ?? exp.id;
}

/** Nom d'un bâtiment ou d'un site de Kerbin ; « ??? » pour une base secrète pas encore atteinte (`veiled`, voir model.js). */
export const kscName = (state, name) => (state.veiled.has(name) ? '???' : t(`ksc.${name}`));

/** Valeurs d'un total pour les phrases de synthèse : nombres seuls et groupes déjà accordés, chaque langue prend ce qui lui convient. */
export const tallyParams = (x) => ({
  done: x.done, count: x.total, readings: t('readings', { n: x.total }), percent: pct(Math.floor(x.ratio * 100)),
  left: Math.round(x.left), points: t('points', { n: Math.round(x.left) }),
  aboardCount: x.aboard, aboard: t('readings', { n: x.aboard }),
});
/** Nombre de points, seul et accordé. */
export const pointsParams = (n) => ({ n, points: t('points', { n }) });
