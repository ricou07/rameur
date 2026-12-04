// Les séances guidées. Pour en ajouter une : ajouter un objet à WORKOUTS, rien d'autre.
// Un bloc = { seconds, spm (cadence cible, coups/min), knob (molette du rameur, 1 à 10) }.

export const FAMILIES = { cardio: 'Cardio', endurance: 'Endurance', muscu: 'Musculation' };
export const LEVELS = { facile: 'Facile', moyen: 'Moyen', dur: 'Dur' };

const b = (min, spm, knob) => ({ seconds: Math.round(min * 60), spm, knob });
const rep = (n, blocks) => Array.from({ length: n }, () => blocks).flat();

export const WORKOUTS = [
  {
    id: 'pyramide-cadence', name: 'Pyramide de cadence', family: 'cardio', level: 'moyen',
    description: 'Alternance 25 coups / 30 puis 35 coups, comme un fartlek.',
    blocks: [
      b(4, 22, 4),
      b(2, 25, 5), b(1.5, 30, 5), b(2, 25, 5), b(1.5, 30, 5),
      b(2, 25, 5), b(1.5, 35, 5), b(2, 25, 5), b(1.5, 35, 5),
      b(3, 30, 5),
      b(4, 20, 3),
    ],
  },
  {
    id: 'fractionne-minute', name: 'Fractionné minute', family: 'cardio', level: 'dur',
    description: '8 fois 1 minute vite, 1 minute tranquille.',
    blocks: [b(5, 22, 4), ...rep(8, [b(1, 32, 6), b(1, 22, 4)]), b(3, 20, 3)],
  },
  {
    id: 'long-regulier', name: 'Long régulier', family: 'endurance', level: 'facile',
    description: '20 minutes stables à 24 coups pour le fond.',
    blocks: [b(5, 22, 4), b(20, 24, 5), b(5, 20, 3)],
  },
  {
    id: 'paliers-endurance', name: "Paliers d'endurance", family: 'endurance', level: 'moyen',
    description: '3 fois 5 minutes à 24 coups et 1 minute à 27.',
    blocks: [b(4, 22, 4), ...rep(3, [b(5, 24, 5), b(1, 27, 5)]), b(4, 20, 3)],
  },
  {
    id: 'force-lente', name: 'Force lente', family: 'muscu', level: 'moyen',
    description: '6 fois 2 minutes lourdes à 20 coups, molette 9.',
    blocks: [b(5, 22, 4), ...rep(6, [b(2, 20, 9), b(1, 24, 4)]), b(3, 20, 3)],
  },
  {
    id: 'pyramide-resistance', name: 'Pyramide de résistance', family: 'muscu', level: 'dur',
    description: 'Molette de 5 à 10 puis retour, 2 minutes par palier.',
    blocks: [
      b(4, 22, 4),
      ...[5, 6, 7, 8, 9, 10, 9, 8, 7].flatMap((k, i) => (i ? [b(0.5, 22, 4), b(2, 20, k)] : [b(2, 20, k)])),
      b(3, 20, 3),
    ],
  },
];

export function workoutSeconds(w) {
  return w.blocks.reduce((s, x) => s + x.seconds, 0);
}

export function findWorkout(id) {
  return WORKOUTS.find((w) => w.id === id);
}

export function validateWorkout(w) {
  const errors = [];
  if (!w.id || !w.name) errors.push('id ou nom manquant');
  if (!(w.family in FAMILIES)) errors.push(`famille inconnue : ${w.family}`);
  if (!(w.level in LEVELS)) errors.push(`niveau inconnu : ${w.level}`);
  if (!Array.isArray(w.blocks) || w.blocks.length === 0) errors.push('aucun bloc');
  (w.blocks || []).forEach((x, i) => {
    if (!(x.seconds > 0)) errors.push(`bloc ${i + 1} : durée`);
    if (!(x.spm >= 10 && x.spm <= 50)) errors.push(`bloc ${i + 1} : cadence`);
    if (!(Number.isInteger(x.knob) && x.knob >= 1 && x.knob <= 10)) errors.push(`bloc ${i + 1} : molette`);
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
