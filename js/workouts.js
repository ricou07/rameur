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

  // ---------- cardio (molette 5) ----------
  {
    id: 'cardio-decouverte', name: 'Cardio découverte', family: 'cardio', level: 'facile', knob: 5,
    description: '6 fois 1 minute un peu plus vite, 2 minutes tranquilles.',
    blocks: [b(4, 22, 55), ...rep(6, [b(1, 27, 85), b(2, 23, 60)]), b(3, 20, 50)],
  },
  {
    id: 'vagues', name: 'Vagues de cadence', family: 'cardio', level: 'facile', knob: 5,
    description: '4 vagues : 2 minutes à 26 coups, 2 minutes à 23.',
    blocks: [b(4, 22, 55), ...rep(4, [b(2, 26, 80), b(2, 23, 65)]), b(3, 20, 50)],
  },
  {
    id: 'cardio-express', name: 'Cardio express', family: 'cardio', level: 'moyen', knob: 5,
    description: '15 minutes : 5 fois 1 minute à 30 coups.',
    blocks: [b(3, 22, 55), ...rep(5, [b(1, 30, 100), b(1, 22, 55)]), b(2, 20, 50)],
  },
  {
    id: 'trente-trente', name: '30-30', family: 'cardio', level: 'moyen', knob: 5,
    description: '30 secondes vite, 30 secondes cool, en deux séries.',
    blocks: [b(5, 22, 55), ...rep(10, [b(0.5, 32, 110), b(0.5, 22, 55)]), b(3, 24, 70),
      ...rep(6, [b(0.5, 34, 115), b(0.5, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'pyramide-express', name: 'Pyramide express', family: 'cardio', level: 'moyen', knob: 5,
    description: '1, 2, 3, 2, 1 minute de plus en plus vite, puis retour.',
    blocks: [b(4, 22, 55), b(1, 28, 95), b(1, 22, 55), b(2, 30, 100), b(1, 22, 55), b(3, 32, 105),
      b(1, 22, 55), b(2, 30, 100), b(1, 22, 55), b(1, 28, 95), b(3, 20, 50)],
  },
  {
    id: 'montee-cadence', name: 'Montée en cadence', family: 'cardio', level: 'moyen', knob: 5,
    description: '2 coups de plus toutes les 2 minutes, de 24 à 34.',
    blocks: [b(4, 22, 55), b(2, 24, 75), b(2, 26, 85), b(2, 28, 95), b(2, 30, 100), b(2, 32, 105),
      b(2, 34, 110), b(2, 22, 55), b(3, 20, 50)],
  },
  {
    id: 'fartlek', name: 'Fartlek', family: 'cardio', level: 'moyen', knob: 5,
    description: 'Accélérations de durées variées au milieu d\'un rythme facile.',
    blocks: [b(4, 22, 55), b(1, 30, 95), b(3, 24, 70), b(2, 28, 90), b(2, 24, 70), b(1.5, 32, 105),
      b(3, 24, 70), b(1, 34, 115), b(2, 24, 70), b(3, 20, 50)],
  },
  {
    id: 'fractionne-2min', name: 'Fractionné 2 minutes', family: 'cardio', level: 'dur', knob: 5,
    description: '5 fois 2 minutes vite, 1 minute 30 de récupération.',
    blocks: [b(5, 22, 55), ...rep(5, [b(2, 32, 110), b(1.5, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'blocs-seuil', name: 'Blocs au seuil', family: 'cardio', level: 'dur', knob: 5,
    description: '3 fois 4 minutes à ta puissance de référence.',
    blocks: [b(5, 22, 55), ...rep(3, [b(4, 28, 100), b(2, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'echelle-descendante', name: 'Échelle descendante', family: 'cardio', level: 'dur', knob: 5,
    description: '4, 3, 2 puis 1 minute, de plus en plus vite.',
    blocks: [b(4, 22, 55), b(4, 28, 95), b(1, 22, 55), b(3, 30, 100), b(1, 22, 55), b(2, 32, 110),
      b(1, 22, 55), b(1, 34, 120), b(1, 22, 55), b(3, 20, 50)],
  },

  // ---------- endurance (molette 5) ----------
  {
    id: 'fond-express', name: 'Fond express', family: 'endurance', level: 'facile', knob: 5,
    description: '10 minutes régulières à 24 coups.',
    blocks: [b(3, 22, 55), b(10, 24, 70), b(2, 20, 50)],
  },
  {
    id: 'fond-25', name: 'Fond 25 minutes', family: 'endurance', level: 'facile', knob: 5,
    description: '18 minutes régulières à 24 coups.',
    blocks: [b(4, 22, 55), b(18, 24, 70), b(3, 20, 50)],
  },
  {
    id: 'alternance-douce', name: 'Alternance douce', family: 'endurance', level: 'facile', knob: 5,
    description: '4 fois 3 minutes à 24 coups et 2 minutes à 26.',
    blocks: [b(4, 22, 55), ...rep(4, [b(3, 24, 70), b(2, 26, 78)]), b(3, 20, 50)],
  },
  {
    id: 'tempo-continu', name: 'Tempo continu', family: 'endurance', level: 'moyen', knob: 5,
    description: '15 minutes soutenues à 26 coups.',
    blocks: [b(5, 22, 55), b(15, 26, 80), b(5, 20, 50)],
  },
  {
    id: 'progressif', name: 'Progressif', family: 'endurance', level: 'moyen', knob: 5,
    description: '4 paliers de 5 minutes, un coup de plus à chaque fois.',
    blocks: [b(4, 22, 55), b(5, 23, 65), b(5, 24, 70), b(5, 25, 75), b(5, 26, 80), b(3, 20, 50)],
  },
  {
    id: 'blocs-tempo', name: 'Blocs tempo', family: 'endurance', level: 'moyen', knob: 5,
    description: '3 fois 5 minutes à 26 coups, 2 minutes plus calmes.',
    blocks: [b(4, 22, 55), ...rep(3, [b(5, 26, 82), b(2, 23, 62)]), b(3, 20, 50)],
  },
  {
    id: 'cadence-basse', name: 'Endurance cadence basse', family: 'endurance', level: 'moyen', knob: 5,
    description: '16 minutes à 21 coups, en appuyant bien sur les jambes.',
    blocks: [b(4, 22, 55), b(16, 21, 72), b(3, 20, 50)],
  },
  {
    id: 'deuxieme-moitie', name: 'Deuxième moitié plus forte', family: 'endurance', level: 'moyen', knob: 5,
    description: '8 minutes à 24 coups puis 8 minutes à 26.',
    blocks: [b(4, 22, 55), b(8, 24, 70), b(8, 26, 82), b(3, 20, 50)],
  },
  {
    id: 'grand-fond', name: 'Grand fond 30', family: 'endurance', level: 'moyen', knob: 5,
    description: '22 minutes stables : la séance longue.',
    blocks: [b(5, 22, 55), b(22, 24, 72), b(3, 20, 50)],
  },
  {
    id: 'zone-soutenue', name: 'Zone soutenue', family: 'endurance', level: 'dur', knob: 5,
    description: '2 fois 8 minutes juste sous ta référence.',
    blocks: [b(5, 22, 55), ...rep(2, [b(8, 26, 88), b(3, 23, 60)]), b(3, 20, 50)],
  },

  // ---------- musculation (molette 8) ----------
  {
    id: 'force-express', name: 'Force express', family: 'muscu', level: 'facile', knob: 8,
    description: '15 minutes : 5 fois 1 minute lourde.',
    blocks: [b(3, 22, 55), ...rep(5, [b(1, 20, 85), b(1, 22, 55)]), b(2, 20, 50)],
  },
  {
    id: 'mini-pyramide-force', name: 'Mini-pyramide de force', family: 'muscu', level: 'facile', knob: 8,
    description: '1, 2, 3, 2, 1 minute lourdes à 20 coups.',
    blocks: [b(4, 22, 55), b(1, 20, 75), b(1, 22, 55), b(2, 20, 80), b(1, 22, 55), b(3, 20, 85),
      b(1, 22, 55), b(2, 20, 80), b(1, 22, 55), b(1, 20, 75), b(3, 20, 50)],
  },
  {
    id: 'force-90', name: 'Force 90 secondes', family: 'muscu', level: 'moyen', knob: 8,
    description: '6 fois 1 minute 30 lourde à 20 coups.',
    blocks: [b(4, 22, 55), ...rep(6, [b(1.5, 20, 95), b(1.5, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'escalier-force', name: 'Escalier de force', family: 'muscu', level: 'moyen', knob: 8,
    description: '4 marches de 2 minutes de plus en plus fortes.',
    blocks: [b(4, 22, 55), b(2, 20, 80), b(1, 22, 55), b(2, 20, 88), b(1, 22, 55), b(2, 20, 95),
      b(1, 22, 55), b(2, 20, 100), b(1, 22, 55), b(3, 20, 50)],
  },
  {
    id: 'lent-et-lourd', name: 'Lent et lourd', family: 'muscu', level: 'moyen', knob: 8,
    description: '12 minutes à 18 coups : chaque coup en force.',
    blocks: [b(4, 22, 55), b(12, 18, 85), b(3, 20, 50)],
  },
  {
    id: 'endurance-force', name: 'Endurance de force', family: 'muscu', level: 'moyen', knob: 8,
    description: '4 fois 4 minutes lourdes, 1 minute de récupération.',
    blocks: [b(4, 22, 55), ...rep(4, [b(4, 20, 85), b(1, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'coups-puissants', name: 'Coups puissants', family: 'muscu', level: 'dur', knob: 8,
    description: '8 fois 30 secondes à fond, 1 minute de récupération.',
    blocks: [b(4, 22, 55), ...rep(8, [b(0.5, 24, 115), b(1, 20, 55)]), b(3, 20, 50)],
  },
  {
    id: 'force-longue', name: 'Force longue', family: 'muscu', level: 'dur', knob: 8,
    description: '3 fois 4 minutes très lourdes.',
    blocks: [b(5, 22, 55), ...rep(3, [b(4, 20, 95), b(2, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'force-vitesse', name: 'Force et vitesse', family: 'muscu', level: 'dur', knob: 8,
    description: '1 minute 30 lourde puis 1 minute rapide, 5 fois.',
    blocks: [b(4, 22, 55), ...rep(5, [b(1.5, 20, 100), b(1, 26, 90), b(1, 22, 55)]), b(3, 20, 50)],
  },
  {
    id: 'departs-explosifs', name: 'Départs explosifs', family: 'muscu', level: 'dur', knob: 8,
    description: '10 fois 30 secondes explosives, 1 minute calme.',
    blocks: [b(5, 22, 55), ...rep(10, [b(0.5, 26, 120), b(1, 20, 55)]), b(3, 20, 50)],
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
