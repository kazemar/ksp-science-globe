// Noms affichés de ce qui peut être un spoiler : « ??? » tant que la partie ne l'a pas atteint (voir `veiled` dans model.js).
import { experimentName, t } from './i18n.js';

const VEIL = '???';
export const isVeiled = (state, body, place) => state.veiled.has(`${body}@${place}`);
export const biomeName = (state, body, biome) => (isVeiled(state, body.name, biome.name) ? VEIL : biome.display);
export const kscName = (state, place) => (isVeiled(state, 'Kerbin', place.name) ? VEIL : t(`ksc.${place.name}`));
export const expName = (state, exp) => (state.veiled.has(exp.id) ? VEIL : experimentName(exp));
