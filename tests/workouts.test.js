import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUTS, workoutSeconds, findWorkout, validateWorkout, listByFamily } from '../js/workouts.js';

test('toutes les séances sont valides et ont un id unique', () => {
  for (const w of WORKOUTS) {
    assert.deepEqual(validateWorkout(w), [], w.id);
    assert.ok(Number.isInteger(w.knob), w.id);
    for (const b of w.blocks) {
      assert.ok(Number.isInteger(b.pct) && b.pct >= 30 && b.pct <= 150, w.id);
      assert.equal(b.knob, undefined, w.id);   // une seule molette, pour toute la séance
    }
  }
  assert.equal(new Set(WORKOUTS.map((w) => w.id)).size, WORKOUTS.length);
});

test('durées des séances de départ', () => {
  const attendu = {
    'pyramide-cadence': 1500, 'fractionne-minute': 1440, 'long-regulier': 1800,
    'paliers-endurance': 1560, 'force-lente': 1560, 'pyramide-force': 1740,
  };
  for (const [id, s] of Object.entries(attendu)) assert.equal(workoutSeconds(findWorkout(id)), s, id);
});

test('validateWorkout refuse les séances mal écrites', () => {
  const ok = { id: 'x', name: 'X', family: 'cardio', level: 'facile', knob: 5, description: '', blocks: [{ seconds: 60, spm: 24, pct: 70 }] };
  assert.deepEqual(validateWorkout(ok), []);
  const avec = (b) => ({ ...ok, blocks: [{ ...ok.blocks[0], ...b }] });
  assert.ok(validateWorkout({ ...ok, knob: 11 }).length);
  assert.ok(validateWorkout({ ...ok, knob: undefined }).length);
  assert.ok(validateWorkout(avec({ pct: undefined })).length);
  assert.ok(validateWorkout(avec({ pct: 200 })).length);
  assert.ok(validateWorkout(avec({ spm: 5 })).length);
  assert.ok(validateWorkout(avec({ seconds: 0 })).length);
  assert.ok(validateWorkout({ ...ok, blocks: [] }).length);
  assert.ok(validateWorkout({ ...ok, family: 'yoga' }).length);
  assert.ok(validateWorkout({ ...ok, level: 'extreme' }).length);
});

test('listByFamily : familles dans l\'ordre, tri par niveau puis durée', () => {
  const l = listByFamily();
  assert.deepEqual(l.map((f) => f.family), ['cardio', 'endurance', 'muscu']);
  const rang = { facile: 0, moyen: 1, dur: 2 };
  for (const f of l) {
    for (let i = 1; i < f.workouts.length; i++) {
      const a = f.workouts[i - 1]; const b = f.workouts[i];
      assert.ok(rang[a.level] < rang[b.level] || (a.level === b.level && workoutSeconds(a) <= workoutSeconds(b)));
    }
  }
});

test('molette : 5 en cardio et endurance, 8 en musculation', () => {
  for (const w of WORKOUTS) assert.equal(w.knob, w.family === 'muscu' ? 8 : 5, w.id);
});

test('12 séances par domaine, toutes entre 15 et 30 minutes', () => {
  for (const f of ['cardio', 'endurance', 'muscu']) {
    assert.equal(WORKOUTS.filter((w) => w.family === f).length, 12, f);
  }
  for (const w of WORKOUTS) {
    const s = workoutSeconds(w);
    assert.ok(s >= 900 && s <= 1800, `${w.id} : ${s} s`);
  }
});
