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
