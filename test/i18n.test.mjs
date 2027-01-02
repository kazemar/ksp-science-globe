import test from 'node:test';
import { LAYERS } from '../src/scansat.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_LANGUAGE, LANGUAGES, biomeName, experimentName, language, pct, preferredLanguage, setLanguage, stamp, t, tallyParams } from '../src/i18n.js';
import biomes from '../src/locales/biomes.js';
import parts from '../src/locales/parts.js';
import { DEFAULT_EXPERIMENTS, INSTRUMENTS, KITS, KSC, RECOVERY, SITUATIONS } from '../src/experiments.js';
import { VEHICLES } from '../src/sfs.js';
import { PALETTES } from '../src/palettes.js';

const en = LANGUAGES.find((l) => l.id === 'en').texts;
const forms = (text) => (typeof text === 'string' ? [text] : Object.values(text));
const values = (text) => new Set(forms(text).flatMap((x) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1])));
// Valeurs toujours fournies ensemble : une langue peut prendre le nombre seul plutôt que le groupe accordé.
const SAME = { readings: ['count'], points: ['n', 'left'], aboard: ['aboardCount'] };

test("anglais par défaut, y compris pour une langue inconnue", () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  assert.equal(setLanguage('xx').id, 'en');
  assert.equal(language().id, 'en');
});

for (const { id, texts, locale } of LANGUAGES) {
  test(`${id} : mêmes clés, mêmes valeurs et mêmes noms de fichiers que l'anglais`, () => {
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(en).sort());
    for (const [key, text] of Object.entries(texts)) {
      const allowed = new Set([...values(en[key])].flatMap((v) => [v, ...(SAME[v] ?? [])]));
      for (const v of values(text)) assert.ok(allowed.has(v), `${key} : {${v}}`);
      for (const f of forms(text)) assert.ok(f.trim() && f.split('`').length % 2 === 1, key);
      if (typeof text === 'object') assert.ok(text.other, key);
      assert.equal(forms(text)[0].split('`').length, forms(en[key])[0].split('`').length, key);
    }
    assert.ok(Intl.NumberFormat.supportedLocalesOf(locale).length);
  });
}

test('chaque identifiant du catalogue et de la page a un nom', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [
    ...DEFAULT_EXPERIMENTS.map((e) => (e.feature ? `roc.${e.feature}` : `exp.${e.id}`)), ...KSC.map((k) => `ksc.${k.name}`),
    ...VEHICLES.map((v) => `vessel.${v}`), 'landed', 'orbiting', ...KITS.map((k) => `kit.${k}`), ...DEFAULT_EXPERIMENTS.filter((x) => !x.roc).map((x) => `need.${x.id}`),
    ...SITUATIONS.map((s) => `sit.${s.id}`), ...RECOVERY.map((r) => `recovery.${r.id}`),
    ...LAYERS.map((l) => `layer.${l.bit}`), ...PALETTES.map((p) => `palette.${p.id}`),
    ...[...html.matchAll(/data-i18n(?:-label|-title)?="([^"]+)"/g)].map((m) => m[1]),
  ];
  for (const key of keys) assert.ok(key in en, key);
});

test('instruments : un nom dans chaque langue', () => {
  const known = new Set(DEFAULT_EXPERIMENTS.map((e) => e.id));
  for (const [part, exps] of Object.entries(INSTRUMENTS)) assert.ok(part in parts && exps.every((id) => known.has(id)), part);
  for (const [id, names] of Object.entries(parts)) { assert.deepEqual(Object.keys(names), ['en', 'fr', 'de', 'es', 'zh'], id); assert.ok(Object.values(names).every(Boolean), id); }
});

test('biomes : un nom dans chaque langue, anglais pour un biome inconnu du jeu', () => {
  const all = JSON.parse(readFileSync(new URL('../public/data/bodies.json', import.meta.url))).flatMap((b) => b.biomes);
  for (const x of all) assert.deepEqual(Object.keys(biomes[x.display] ?? {}), ['fr', 'de', 'es', 'zh'], x.display);
  setLanguage('fr');
  assert.deepEqual([biomeName({ display: 'Grasslands' }), biomeName({ display: 'Moddé' })], ['Prairies', 'Moddé']);
  setLanguage('en');
  assert.equal(biomeName({ display: 'Grasslands' }), 'Grasslands');
});

test('langue du navigateur : première langue traduite, sinon anglais', () => {
  assert.equal(preferredLanguage(['fr-CA', 'en']), 'fr');
  assert.equal(preferredLanguage(['it-IT', 'de', 'en']), 'de');
  assert.equal(preferredLanguage(['zh-Hans-CN']), 'zh');
  for (const none of [['it', 'pt-BR'], [], undefined]) assert.equal(preferredLanguage(none), 'en');
});

test('pluriels, nombres et synthèse selon la langue', () => {
  const sum = { done: 1, total: 1234, ratio: 0.5, left: 1, aboard: 2 };
  const text = (id) => { setLanguage(id); return t('bodySum', tallyParams(sum)); };
  assert.equal(text('en'), '1 of 1,234 reports, or 50%. 1 point left.');
  assert.match(text('fr'), /^1 sur 1\s234 relevés, soit 50\s%\. Reste 1 point\.$/);
  for (const { id } of LANGUAGES) assert.doesNotMatch(text(id), /undefined|[{}]/);
  setLanguage('de');
  assert.match(pct(12.5), /^12,5\s%$/);
  setLanguage('en');
});

test('expérience de mod : son propre nom, ou son identifiant', () => {
  assert.equal(experimentName({ id: 'dmTest', label: 'Mon relevé' }), 'Mon relevé');
  assert.equal(experimentName({ id: 'crewReport', label: 'x' }), 'Crew report');
});

test('date de la sauvegarde : jj/mm/aa - hh:mm, vide si inconnue', () => {
  assert.equal(stamp(new Date(2026, 1, 3, 4, 5).getTime()), '03/02/26 - 04:05');
  assert.deepEqual([stamp(0), stamp(undefined), stamp('x')], ['', '', '']);
});
