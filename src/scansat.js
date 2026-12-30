// Couverture cartographique de SCANsat, lue dans le SCENARIO SCANcontroller de la sauvegarde.
// Format vérifié dans KSPModStewards/SCANsat (SCANdata.cs, SCAN_CLZF2, SCANexperiment.cs).
// Grille 360 x 180, rangée par longitude (depuis -180) puis latitude (depuis le sud), un masque de bits par case.

export const LAYERS = [
  { bit: 1, label: 'Altimétrie radar (basse résolution)', exp: 'SCANsatAltimetryLoRes' },
  { bit: 2, label: 'Altimétrie SAR (haute résolution)', exp: 'SCANsatAltimetryHiRes' },
  { bit: 8, label: 'Biomes', exp: 'SCANsatBiomeAnomaly' },
  { bit: 64, label: 'Visuel haute résolution', exp: 'SCANsatVisual' },
  { bit: 256, label: 'Ressources haute résolution', exp: 'SCANsatResources' },
  { bit: 4, label: 'Visuel basse résolution' },
  { bit: 128, label: 'Ressources basse résolution' },
  { bit: 16, label: 'Anomalies' },
];
const CELLS = 360 * 180;

/** Décompression LZF : séquences littérales et rappels vers des octets déjà écrits. */
export function unLzf(input, size) {
  const out = new Uint8Array(size);
  let i = 0, o = 0;
  while (i < input.length && o < size) {
    const ctrl = input[i++];
    if (ctrl < 32) {
      for (let n = ctrl + 1; n && o < size; n--) out[o++] = input[i++];
    } else {
      let length = ctrl >> 5;
      if (length === 7) length += input[i++];
      let from = o - ((ctrl & 31) << 8) - input[i++] - 1;
      if (from < 0) throw new Error('Carte SCANsat illisible.');
      for (let n = length + 2; n && o < size; n--) out[o++] = out[from++];
    }
  }
  return out.subarray(0, o);
}

/** Champ « Map » vers Uint16Array de masques, indice = colonne * 180 + ligne. */
export function decodeCoverage(map) {
  const binary = atob(map.replace(/-/g, '/').replace(/_/g, '='));
  const bytes = unLzf(Uint8Array.from(binary, (c) => c.charCodeAt(0)), CELLS * 4 + 64);
  // Enveloppe .NET BinaryFormatter : en-tête (17 octets), type, identifiant, longueur (int32), type des éléments.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = bytes.length > 27 && bytes[17] === 15 ? view.getInt32(22, true) : 0;
  const step = length / CELLS; // 2 octets par case, 4 avant SCANsat 19
  if ((step !== 2 && step !== 4) || bytes.length < 27 + length) throw new Error('Carte SCANsat illisible.');
  const cells = new Uint16Array(CELLS);
  for (let i = 0; i < CELLS; i++) cells[i] = view.getUint16(27 + i * step, true);
  return cells;
}

export function isCovered(cells, bit, lon, lat) {
  const x = Math.min(359, Math.max(0, Math.floor(lon + 180))), y = Math.min(179, Math.max(0, Math.floor(lat + 90)));
  return (cells[x * 180 + y] & bit) !== 0;
}

/** Pourcentage de surface couverte, pondéré par la latitude comme dans SCANsat. */
export function coveragePercent(cells, bit) {
  let covered = 0, total = 0;
  for (let y = 0; y < 180; y++) {
    const weight = Math.cos(((y - 90) * Math.PI) / 180);
    for (let x = 0; x < 360; x++) {
      total += weight;
      if (cells[x * 180 + y] & bit) covered += weight;
    }
  }
  return (covered / total) * 100;
}

/** Points que « Analyze Data » donnerait maintenant : rien sous 30 %, tout au-dessus de 97,5 %. */
export function readyPoints(percent, cap, sci) {
  const share = percent > 97.5 ? 1 : percent < 30 ? 0 : percent / 100;
  return Math.max(0, share * cap - sci);
}
