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
