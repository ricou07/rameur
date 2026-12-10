// Les séances guidées. Pour en ajouter une : ajouter un objet à WORKOUTS, rien d'autre.
// Une séance a une seule molette (knob, 1 à 10), réglée avant le départ.
// Un bloc = { seconds, spm (cadence cible, coups/min), pct (puissance cible, en % de la référence) }.

import { buildTestWorkout, TEST_ID } from './powertest.js';

export const FAMILIES = { cardio: 'Cardio', endurance: 'Endurance', muscu: 'Musculation' };
export const LEVELS = { facile: 'Facile', moyen: 'Moyen', dur: 'Dur' };

const b = (min, spm, pct) => ({ seconds: Math.round(min * 60), spm, pct });
const rep = (n, blocks) => Array.from({ length: n }, () => blocks).flat();

export const WORKOUTS = [
  {
    id: 'pyramide-cadence', name: 'Pyramide de cadence', family: 'cardio', level: 'moyen', knob: 5,
    description: 'Alternance 25 coups / 30 puis 35 coups, comme un fartlek.',
    blocks: [
      b(4, 22, 55),
      b(2, 25, 75), b(1.5, 30, 90), b(2, 25, 75), b(1.5, 30, 90),
      b(2, 25, 75), b(1.5, 35, 115), b(2, 25, 75), b(1.5, 35, 115),
      b(3, 30, 90),
      b(4, 20, 50),
    ],
  },
  {
    id: 'fractionne-minute', name: 'Fractionné minute', family: 'cardio', level: 'dur', knob: 5,
    description: '8 fois 1 minute vite, 1 minute tranquille.',
    blocks: [b(5, 22, 55), ...rep(8, [b(1, 32, 110), b(1, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'long-regulier', name: 'Long régulier', family: 'endurance', level: 'facile', knob: 5,
    description: '20 minutes stables à 24 coups pour le fond.',
    blocks: [b(5, 22, 55), b(20, 24, 70), b(5, 20, 50)],
  },
  {
    id: 'paliers-endurance', name: "Paliers d'endurance", family: 'endurance', level: 'moyen', knob: 5,
    description: '3 fois 5 minutes à 24 coups et 1 minute à 27.',
    blocks: [b(4, 22, 55), ...rep(3, [b(5, 24, 75), b(1, 27, 85)]), b(4, 20, 50)],
  },
  {
    id: 'force-lente', name: 'Force lente', family: 'muscu', level: 'moyen', knob: 8,
    description: '6 fois 2 minutes lourdes à 20 coups.',
    blocks: [b(5, 22, 55), ...rep(6, [b(2, 20, 95), b(1, 24, 55)]), b(3, 20, 50)],
  },
  {
    id: 'pyramide-force', name: 'Pyramide de force', family: 'muscu', level: 'dur', knob: 8,
    description: '2 minutes à 20 coups de plus en plus fort, puis retour.',
    blocks: [
      b(4, 22, 55),
      ...[80, 85, 90, 95, 100, 95, 90, 85, 80].flatMap((pct, i) => (i ? [b(0.5, 24, 55), b(2, 20, pct)] : [b(2, 20, pct)])),
      b(3, 20, 50),
    ],
  },
];

export function workoutSeconds(w) {
  return w.blocks.reduce((s, x) => s + x.seconds, 0);
}

export function findWorkout(id) {
  if (id === TEST_ID) return buildTestWorkout();
  return WORKOUTS.find((w) => w.id === id);
}

export function validateWorkout(w) {
  const errors = [];
  if (!w.id || !w.name) errors.push('id ou nom manquant');
  const isTest = w.kind === 'test';
  if (!(w.family in FAMILIES) && !isTest) errors.push(`famille inconnue : ${w.family}`);
  if (!(w.level in LEVELS)) errors.push(`niveau inconnu : ${w.level}`);
  if (!(Number.isInteger(w.knob) && w.knob >= 1 && w.knob <= 10)) errors.push('molette');
  if (!Array.isArray(w.blocks) || w.blocks.length === 0) errors.push('aucun bloc');
  (w.blocks || []).forEach((x, i) => {
    if (!(x.seconds > 0)) errors.push(`bloc ${i + 1} : durée`);
    if (isTest) {
      if (x.spm != null || !(x.watts == null || x.watts > 0)) errors.push(`bloc ${i + 1} : palier`);
      return;
    }
    if (!(x.spm >= 10 && x.spm <= 50)) errors.push(`bloc ${i + 1} : cadence`);
    if (!(Number.isInteger(x.pct) && x.pct >= 30 && x.pct <= 150)) errors.push(`bloc ${i + 1} : puissance`);
  });
  return errors;
}

const LEVEL_RANK = { facile: 0, moyen: 1, dur: 2 };

export function listByFamily() {
  return Object.entries(FAMILIES).map(([family, label]) => ({
    family,
    label,
    workouts: WORKOUTS.filter((w) => w.family === family)
      .sort((a, c) => LEVEL_RANK[a.level] - LEVEL_RANK[c.level] || workoutSeconds(a) - workoutSeconds(c)),
  }));
}
