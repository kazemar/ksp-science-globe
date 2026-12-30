// Contenu du classeur Excel : une feuille par astre, sur le modèle des listes papier « KSP Science Checklists ». Aucune dépendance au DOM.
import { KSC, SITUATIONS } from './experiments.js';
import { num, t, tallyParams } from './i18n.js';
import { OTHER_MODS, gathered, tally } from './model.js';
import { biomeName, expName, kscName } from './names.js';
import { ref } from './xlsx.js';

const DONE = '✓';
const BAND = 'C9DAF8';
const STYLES = {
  title: { bold: true, size: 18 }, section: { bold: true, size: 14 }, note: { color: '55686D' },
  head: { bold: true, border: true, align: 'center', wrap: true, fill: 'E4EAE4' }, sub: { size: 9, border: true, align: 'center', wrap: true, fill: 'F5F6F1' },
};
const LOOK = {
  done: { fill: 'A9D3AE', color: '1B5E2C', bold: true }, manual: { fill: 'E2F0DD', color: '1B5E2C', bold: true },
  partial: { fill: 'FFF2CC', format: '0%' }, aboard: { fill: 'F8C48F', format: '0%' }, none: { fill: '7F8C8C' }, todo: {},
};

function mark(s) {
  if (!s) return [undefined, 'none'];
  if (s.done) return [DONE, s.manual ? 'manual' : 'done'];
  if (s.aboard) return [s.ratio || '●', 'aboard'];
  return s.ratio ? [s.ratio, 'partial'] : [undefined, 'todo'];
}
const box = (v, extra = {}) => ({ v, s: { border: true, ...extra } });

export function bodySheet(b, state, { save, date, version, mods }) {
  const all = state.subjects.get(b.name), sum = tally(all), science = gathered(all);
  const rows = [], merges = [], heights = {};
  const push = (row = [], height) => { if (height) heights[rows.length] = height; return rows.push(row) - 1; };

  /** Fin de ligne : faits, total, pourcentage (recalculés si l'on coche dans Excel), points pris et plafond. */
  const totals = (row, y, list, band) => {
    const last = row.length - 1, x = tally(list), g = gathered(list), fill = band && { fill: BAND };
    row.push({ ...box(x.done, { align: 'center', ...fill }), f: `COUNTIF(${ref(1, y)}:${ref(last, y)},"${DONE}")` }, box(x.total, { align: 'center', ...fill }),
      { ...box(x.ratio, { align: 'center', format: '0%', ...fill }), f: `${ref(last + 1, y)}/${ref(last + 2, y)}` },
      box(g.sci, { format: '#,##0.0', ...fill }), box(g.cap, { format: '#,##0.0', ...fill }));
  };
  const TOTALS = ['colDone', 'colTotal', 'colPercent', 'colPoints', 'colMax'];
  const line = (label, items, list, i) => {
    const band = i % 2 === 0, y = rows.length, row = [box(label, { ...(band && { fill: BAND }), wrap: true })];
    for (const s of items) {
      const [v, look] = mark(s);
      row.push(box(v, { align: 'center', ...(band && look === 'todo' && { fill: BAND }), ...LOOK[look] }));
    }
    totals(row, y, list, band);
    push(row);
  };

  /** Une ligne par biome, une colonne par expérience et situation. */
  const byPlace = (title, places) => {
    const items = places.flatMap((p) => p.list);
    if (!items.length) return;
    push();
    push([{ v: title, s: STYLES.section }], 22);
    const exps = [...new Map(items.map((s) => [s.exp.id, s.exp])).values()];
    const cols = exps.flatMap((e) => SITUATIONS.filter((x) => items.some((s) => s.exp.id === e.id && s.sit === x.id)).map((x) => ({ e, sit: x.id })));
    const y = rows.length;
    const cell = (v, s) => ({ v, s });
    push([cell(t('colBiome'), STYLES.head), ...cols.map((c, i) => cell(cols[i - 1]?.e === c.e ? undefined : expName(state, c.e), STYLES.head)), ...TOTALS.map((k) => cell(t(k), STYLES.head))], 48);
    push([cell(undefined, STYLES.head), ...cols.map((c) => cell(t(`sit.${c.sit}`), STYLES.sub)), ...TOTALS.map(() => cell(undefined, STYLES.head))], 28);
    for (const x of [0, ...TOTALS.map((_, i) => cols.length + 1 + i)]) merges.push(`${ref(x, y)}:${ref(x, y + 1)}`);
    for (const e of exps) {
      const from = cols.findIndex((c) => c.e === e), n = cols.filter((c) => c.e === e).length;
      if (n > 1) merges.push(`${ref(from + 1, y)}:${ref(from + n, y)}`);
    }
    places.forEach((p, i) => line(p.label, cols.map((c) => p.list.find((s) => s.exp.id === c.e.id && s.sit === c.sit)), p.list, i));
  };
  /** Une ligne par expérience, une colonne par situation. */
  const byExperiment = (title, items) => {
    if (!items.length) return;
    push();
    push([{ v: title, s: STYLES.section }], 22);
    const sits = SITUATIONS.filter((x) => items.some((s) => s.sit === x.id));
    push([t('experiment'), ...sits.map((x) => t(`sit.${x.id}`)), ...TOTALS.map((k) => t(k))].map((v) => ({ v, s: STYLES.head })), 32);
    [...new Map(items.map((s) => [s.exp.id, s.exp])).values()].forEach((e, i) => {
      const list = items.filter((s) => s.exp.id === e.id);
      line(expName(state, e), sits.map((x) => list.find((s) => s.sit === x.id)), list, i);
    });
  };

  push([{ v: t('sheetTitle', { body: b.display }), s: STYLES.title }], 28);
  push([{ v: `${save} · ${t('exportedOn', { date })}`, s: STYLES.note }]);
  push([{ v: `KSP ${version} · ${mods.length ? t('modsUsed', { mods: mods.join(t('sep')) }) : t('noMods')}`, s: STYLES.note }]);
  push([{ v: `${t('bodySum', tallyParams(sum))} ${t('gathered', { sci: num(science.sci), cap: num(science.cap) })}`, s: { bold: true } }]);

  byPlace(t('biomes'), b.biomes.filter((x) => !x.unreachable).map((x) => ({ label: biomeName(state, b, x), list: all.filter((s) => s.biome === x.name && !s.ksc) })));
  if (b.name === 'Kerbin') byPlace(t('spaceCenter'), KSC.map((k) => ({ label: kscName(state, k), list: all.filter((s) => s.ksc && s.biome === k.name) })));
  const global = all.filter((s) => !s.biome && !s.exp.recovery);
  byExperiment(t(b.biomes.length ? 'wholeBody' : 'possible'), global.filter((s) => !s.exp.mod));
  for (const mod of state.mods) byExperiment(mod === OTHER_MODS ? t('otherMods') : mod, global.filter((s) => s.exp.mod === mod));

  const returns = all.filter((s) => s.exp.recovery);
  push();
  push([{ v: t('recoveries'), s: STYLES.section }], 22);
  push([undefined, ...['colDone', 'colPoints', 'colMax'].map((k) => t(k))].map((v) => ({ v, s: STYLES.head })));
  returns.forEach((s, i) => {
    const [v, look] = mark(s), g = gathered([s]), fill = i % 2 === 0 && { fill: BAND };
    push([box(t(`recovery.${s.sit}`), fill || {}), box(v, { align: 'center', ...fill, ...LOOK[look] }), box(g.sci, { format: '#,##0.0', ...fill }), box(g.cap, { format: '#,##0.0', ...fill })]);
  });

  push();
  push([{ v: t('legend'), s: STYLES.section }], 22);
  for (const [v, look, key] of [[DONE, 'done', 'keySaved'], [DONE, 'manual', 'keyManual'], [0.5, 'partial', 'keyPartial'], ['●', 'aboard', 'keyAboard'], [undefined, 'none', 'keyNone']]) {
    push([{ v: t(key) }, box(v, { align: 'center', ...LOOK[look] })]);
  }
  const width = Math.max(...rows.map((r) => r.length));
  return { name: b.display.slice(0, 31), cols: [32, ...Array(width - 1).fill(13.5)], rows, merges, heights };
}
