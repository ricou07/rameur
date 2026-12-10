// Puissance : watts cibles des blocs et bande de puissance.

export const POWER_TOLERANCE = 0.05;   // dans la cible à ± 5 %

// Watts cibles d'un bloc : watts fixes (test) ou pourcentage de la référence du profil.
export function blockWatts(block, ftp) {
  if (block.watts != null) return block.watts;
  return ftp && block.pct ? Math.round((ftp * block.pct) / 100) : null;
}

export function inPowerTarget(watts, target) {
  return Math.abs(watts - target) <= POWER_TOLERANCE * target;
}

// Watts qui remplissent toute la hauteur de la bande.
export function powerScale(ftp) {
  return ftp ? 1.5 * ftp : 400;
}

export function powerHeightPct(watts, scale) {
  return Math.min(Math.max(watts, 0) / scale, 1) * 100;
}

// Courbe de puissance d'un bloc en barres d'une seconde (repère x = secondes, y = 0..100).
export function powerPaths(samples, target, scale) {
  const ok = [];
  const ko = [];
  for (const s of samples) {
    const y = +(100 - powerHeightPct(s.power, scale)).toFixed(2);
    (target != null && inPowerTarget(s.power, target) ? ok : ko).push(`M${+s.x.toFixed(2)} 100V${y}h1V100Z`);
  }
  return { ok: ok.join(' '), ko: ko.join(' ') };
}

// Bloc de force : la référence (mesurée molette 5) ne s'y applique pas bien.
export function isForceBlock(w, block) {
  return w.knob >= 8 || block.spm <= 22;
}

export function wattsRange(w, ftp) {
  if (!ftp) return null;
  const all = w.blocks.map((b) => blockWatts(b, ftp)).filter((x) => x != null);
  return all.length ? `${Math.min(...all)}–${Math.max(...all)} W` : null;
}

// Ajustement de la référence après une séance : compare les watts tenus dans les blocs durs finis
// (≥ 95 %, hors force) à la cible. Renvoie la nouvelle référence, ou null si elle ne change pas.
// history[i] = [{ x, power }] pour le bloc i ; endT = temps actif à la fin.
export function adjustReference(w, ftp, history, endT) {
  if (w.kind === 'test' || !ftp) return null;
  const ratios = [];
  let end = 0;
  w.blocks.forEach((blk, i) => {
    end += blk.seconds;
    const samples = history[i] || [];
    if (!(blk.pct >= 95) || isForceBlock(w, blk) || end > endT || !samples.length) return;
    const avg = samples.reduce((a, s) => a + s.power, 0) / samples.length;
    ratios.push(avg / blockWatts(blk, ftp));
  });
  if (!ratios.length) return null;
  const mean = ratios.reduce((a, r) => a + r, 0) / ratios.length;
  if (mean >= 1.02 && ratios.every((r) => r >= 0.97)) return Math.round(ftp * 1.02);
  if (mean < 0.93) return Math.round(ftp * 0.98);
  return null;
}
