// Comptage anonyme des visites avec GoatCounter (open source, serveurs en Finlande et en Allemagne). Aucun script extérieur :
// un seul appel à l'ouverture, avec l'adresse fixe du site, la page d'origine et la largeur de l'écran.
// Rien de la partie, des réglages ou de ce qui suit le `#` (lien partagé) n'y entre.
const ENDPOINT = 'https://kartographic-science-progress.goatcounter.com/count';
const HOST = 'kazemar.github.io', PATH = '/ksp-science-globe/';

/** Adresse à appeler, ou null : bêta, version locale, Docker et copies du site ne comptent pas. */
export function visitUrl({ hostname, pathname }, referrer = '', width = 0) {
  if (hostname !== HOST || ![PATH, `${PATH}index.html`].includes(pathname)) return null;
  const query = new URLSearchParams({ p: PATH, s: width });
  let from = null;
  try { from = new URL(referrer); } catch { /* visite directe */ }
  if (from && from.hostname !== HOST) query.set('r', from.origin + from.pathname); // sans les paramètres de la page d'origine
  return `${ENDPOINT}?${query}`;
}

export function countVisit() {
  const url = visitUrl(location, document.referrer, screen.width);
  if (!url || navigator.webdriver || window.self !== window.top) return;
  // Une image : ni cookie ni réponse à lire. Bloquée ou hors ligne, la page marche pareil.
  Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: `${url}&rnd=${Math.random().toString(36).slice(2, 7)}` });
}
