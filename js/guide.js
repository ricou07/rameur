// Déroulé d'une séance guidée selon le temps actif (secondes) : où on en est, et ce qu'il faut annoncer.

import { workoutSeconds } from './workouts.js';

export function positionAt(w, t) {
  const total = workoutSeconds(w);
  const tt = Math.min(Math.max(t, 0), total);
  let blockStart = 0;
  let index = 0;
  while (index < w.blocks.length - 1 && tt >= blockStart + w.blocks[index].seconds) {
    blockStart += w.blocks[index].seconds;
    index++;
  }
  const block = w.blocks[index];
  const blockElapsed = tt - blockStart;
  return {
    index,
    block,
    next: w.blocks[index + 1] ?? null,
    blockStart,
    blockElapsed,
    blockRemaining: block.seconds - blockElapsed,
    total,
    totalRemaining: total - tt,
    done: t >= total,
  };
}

// Tous les moments à annoncer de la séance, triés.
function timeline(w) {
  const total = workoutSeconds(w);
  const evs = [{ type: 'start', at: 0 }];
  let start = 0;
  w.blocks.forEach((blk, i) => {
    if (i > 0) {
      if (w.blocks[i - 1].seconds >= 20) evs.push({ type: 'soon', at: start - 10, index: i });
      evs.push({ type: 'block', at: start, index: i });
    }
    start += blk.seconds;
  });
  evs.push({ type: 'half', at: total / 2 });
  if (total >= 180) evs.push({ type: 'lastMinute', at: total - 60 });
  evs.push({ type: 'end', at: total });
  return evs.sort((a, b) => a.at - b.at);
}

// Événements dont l'instant e vérifie t0 < e <= t1.
export function eventsBetween(w, t0, t1) {
  return timeline(w).filter((e) => e.at > t0 && e.at <= t1);
}

// ---------- affichage de la bande ----------

export const TOLERANCE = 2; // coups/min : dans la cible si |cadence - cible| ≤ 2

// Défilement de la bande (en secondes de séance masquées à gauche) : la position actuelle reste au
// quart de la fenêtre visible, sans laisser de vide à droite en fin de séance.
export function bandOffset(t, total, window, lead = 0.25) {
  return Math.max(0, Math.min(t - lead * window, total - window));
}

// Hauteur en % de la bande pour une cadence (0 → 0 %, 42 coups/min et plus → 100 %).
export function heightPct(spm) {
  return Math.min(Math.max(spm, 0) / 42, 1) * 100;
}

// Courbe de cadence d'un bloc en barres d'une seconde, dans un repère x = secondes, y = 0..100.
export function cadencePaths(samples, target) {
  const ok = [];
  const ko = [];
  for (const s of samples) {
    const y = +(100 - heightPct(s.spm)).toFixed(2);
    (Math.abs(s.spm - target) <= TOLERANCE ? ok : ko).push(`M${+s.x.toFixed(2)} 100V${y}h1V100Z`);
  }
  return { ok: ok.join(' '), ko: ko.join(' ') };
}

// Cadence du métronome au début d'un bloc : passe progressivement de `from` à la cible en `duration` s.
export const RAMP_SECONDS = 10;
export function rampSpm(from, to, elapsed, duration = RAMP_SECONDS) {
  if (from == null || elapsed >= duration) return to;
  return from + ((to - from) * Math.max(elapsed, 0)) / duration;
}
