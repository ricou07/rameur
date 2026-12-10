// Test de puissance par paliers : 3 min d'échauffement, puis la cible monte de 15 W chaque minute
// jusqu'à ce qu'on ne la tienne plus. Référence = 75 % de la meilleure minute.

import { positionAt } from './guide.js';

export const TEST_ID = 'test-puissance';
export const TEST_KNOB = 5;
export const WARMUP = 180;
export const START_WATTS = 50;
export const STEP_WATTS = 15;
export const STEP_SECONDS = 60;
export const MAX_STEPS = 40;
export const FTP_FACTOR = 0.75;

const STOP_WINDOW = 15;     // s
const STOP_MIN_SAMPLES = 12;
const STOP_RATIO = 0.95;

export function buildTestWorkout() {
  return {
    id: TEST_ID,
    kind: 'test',
    name: 'Test de puissance',
    family: 'test',
    level: 'moyen',
    knob: TEST_KNOB,
    description: 'Paliers d\'une minute de plus en plus forts, jusqu\'à ce que tu décroches.',
    blocks: [
      { seconds: WARMUP, spm: null, watts: null, pct: null },
      ...Array.from({ length: MAX_STEPS }, (_, i) => (
        { seconds: STEP_SECONDS, spm: null, watts: START_WATTS + STEP_WATTS * i, pct: null })),
    ],
  };
}

// samples = [{ t, power }] en temps actif (secondes sans données absentes) ;
// since = temps actif de la dernière reprise ou du départ.
export function shouldStopTest(w, samples, t, since) {
  const p = positionAt(w, t);
  if (p.index === 0 || p.blockElapsed < STOP_WINDOW) return false;
  const win = samples.filter((s) => s.t > t - STOP_WINDOW && s.t <= t && s.t >= since && s.t >= p.blockStart);
  if (win.length < STOP_MIN_SAMPLES) return false;
  const avg = win.reduce((a, s) => a + s.power, 0) / win.length;
  return avg < STOP_RATIO * p.block.watts;
}

// samples = [{ t, power, spm }] ; endT = temps actif à l'arrêt. null si le test est incomplet.
export function analyzeTest(w, samples, endT) {
  let steps = 0;
  let lastStepWatts = null;
  let end = w.blocks[0].seconds;
  for (const blk of w.blocks.slice(1)) {
    end += blk.seconds;
    if (end > endT) break;
    steps++;
    lastStepWatts = blk.watts;
  }
  // Une seule mesure par seconde (le chrono peut enregistrer deux fois la même seconde).
  const byT = new Map();
  for (const x of samples) if (x.t >= WARMUP && x.t < endT) byT.set(x.t, x);
  const s = [...byT.values()].sort((a, b) => a.t - b.t);
  let best = null;
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum += s[i].power;
    if (i >= 60) sum -= s[i - 60].power;
    if (i >= 59 && s[i].t - s[i - 59].t === 59) best = Math.max(best ?? 0, sum / 60);
  }
  if (steps < 2 || best == null) return null;
  const bestMinuteWatts = Math.round(best);
  return {
    bestMinuteWatts,
    lastStepWatts,
    steps,
    avgSpm: Math.round(s.reduce((a, x) => a + (x.spm || 0), 0) / s.length),
    knob: TEST_KNOB,
    ftp: Math.round(FTP_FACTOR * bestMinuteWatts),
  };
}
