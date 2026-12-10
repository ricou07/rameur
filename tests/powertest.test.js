import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTestWorkout, shouldStopTest, analyzeTest, TEST_ID } from '../js/powertest.js';
import { workoutSeconds, validateWorkout, findWorkout, listByFamily } from '../js/workouts.js';

const w = buildTestWorkout();
// Un échantillon par seconde de `from` à `to` (inclus), puissance f(t).
const ramp = (from, to, f) => Array.from({ length: to - from + 1 }, (_, i) => ({ t: from + i, power: f(from + i), spm: 26 }));
const stepWatts = (t) => (t < 180 ? 40 : 50 + 15 * Math.floor((t - 180) / 60));

test('buildTestWorkout : échauffement puis 40 paliers de +15 W, molette 5', () => {
  assert.equal(w.blocks.length, 41);
  assert.equal(w.blocks[3].watts, 80);
  assert.equal(workoutSeconds(w), 2580);
  assert.equal(w.knob, 5);
  assert.deepEqual(validateWorkout(w), []);
  assert.equal(findWorkout(TEST_ID).id, TEST_ID);
  assert.ok(!listByFamily().some((f) => f.workouts.some((x) => x.id === TEST_ID)));
});

test('shouldStopTest : arrêt sous 95 % de la cible pendant 15 s', () => {
  assert.equal(shouldStopTest(w, ramp(150, 170, () => 0), 170, 0), false);          // échauffement
  assert.equal(shouldStopTest(w, ramp(186, 200, () => 40), 200, 0), true);
  assert.equal(shouldStopTest(w, ramp(186, 200, () => 48), 200, 0), false);
  assert.equal(shouldStopTest(w, ramp(181, 190, () => 40), 190, 0), false);         // 10 s de palier
});

test('shouldStopTest : pas d\'arrêt juste après une reprise ou sans données', () => {
  assert.equal(shouldStopTest(w, ramp(186, 200, () => 40), 200, 195), false);
  const trous = ramp(186, 200, () => 40).filter((s) => s.t % 2 === 0);              // 8 sur 15
  assert.equal(shouldStopTest(w, trous, 200, 0), false);
});

test('analyzeTest : meilleure minute, référence à 75 %', () => {
  const r = analyzeTest(w, ramp(0, 479, stepWatts), 480);
  assert.equal(r.steps, 5);
  assert.equal(r.lastStepWatts, 110);
  assert.equal(r.bestMinuteWatts, 110);
  assert.equal(r.ftp, 83);
  assert.equal(r.avgSpm, 26);
  assert.equal(r.knob, 5);
});

test('analyzeTest : test incomplet', () => {
  assert.equal(analyzeTest(w, ramp(0, 279, stepWatts), 280), null);                  // 1 palier fini
  const trous = ramp(0, 479, stepWatts).filter((s) => s.t % 60 >= 5);                 // jamais 60 s d'affilée
  assert.equal(analyzeTest(w, trous, 480), null);
});

test('analyzeTest : une seconde enregistrée deux fois ne fait pas rater le test', () => {
  const s = ramp(0, 479, stepWatts);
  const doubles = s.flatMap((x) => (x.t % 37 === 0 ? [x, { ...x }] : [x]));
  const r = analyzeTest(w, doubles, 480);
  assert.ok(r);
  assert.equal(r.bestMinuteWatts, 110);
});
