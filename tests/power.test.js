import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockWatts, inPowerTarget, powerScale, powerHeightPct, powerPaths, isForceBlock, wattsRange } from '../js/power.js';
import { findWorkout } from '../js/workouts.js';

test('blockWatts : pourcentage de la référence, ou watts fixes du test', () => {
  assert.equal(blockWatts({ pct: 110 }, 150), 165);
  assert.equal(blockWatts({ pct: 110 }, null), null);
  assert.equal(blockWatts({ watts: 80, pct: null }, 150), 80);
});

test('inPowerTarget : à 5 % près', () => {
  assert.ok(inPowerTarget(143, 150));
  assert.ok(!inPowerTarget(142, 150));
  assert.ok(!inPowerTarget(142, 135));
});

test('powerScale et powerHeightPct : 150 % de la référence en haut, borné', () => {
  assert.equal(powerScale(150), 225);
  assert.equal(powerScale(null), 250);
  assert.equal(powerHeightPct(225, 225), 100);
  assert.equal(powerHeightPct(450, 225), 100);
  assert.equal(powerHeightPct(0, 225), 0);
});

test('powerPaths : vert dans la cible, rouge en dehors, tout rouge sans cible', () => {
  const s = [{ x: 0, power: 150 }, { x: 1, power: 100 }];
  assert.deepEqual(powerPaths(s, 150, 300), { ok: 'M0 100V50h1V100Z', ko: 'M1 100V66.67h1V100Z' });
  assert.equal(powerPaths(s, null, 300).ok, '');
});

test('isForceBlock : séance à molette 8 ou plus, ou cadence de 22 et moins', () => {
  assert.ok(isForceBlock({ knob: 5 }, { spm: 20 }));
  assert.ok(!isForceBlock({ knob: 5 }, { spm: 32 }));
  assert.ok(isForceBlock({ knob: 8 }, { spm: 24 }));
});

test('wattsRange : plage des watts de la séance', () => {
  assert.equal(wattsRange(findWorkout('fractionne-minute'), 150), '75–165 W');
  assert.equal(wattsRange(findWorkout('fractionne-minute'), null), null);
});

import { adjustReference } from '../js/power.js';
import { workoutSeconds } from '../js/workouts.js';
import { buildTestWorkout } from '../js/powertest.js';

// Historique seconde par seconde : power(bloc) pour chaque bloc.
const hist = (w, power) => w.blocks.map((b) => Array.from({ length: b.seconds }, (_, x) => ({ x, power: power(b) })));
const frac = findWorkout('fractionne-minute');
const end = (w) => workoutSeconds(w);

test('adjustReference : +2 % si les blocs durs sont largement tenus', () => {
  assert.equal(adjustReference(frac, 150, hist(frac, (b) => (b.pct === 110 ? 172 : 80)), end(frac)), 153);
});

test('adjustReference : pas de hausse si un bloc dur a craqué', () => {
  let n = 0;
  const h = hist(frac, (b) => (b.pct === 110 ? (n++ < 60 ? 158 : 175) : 80));
  assert.equal(adjustReference(frac, 150, h, end(frac)), null);
});

test('adjustReference : -2 % si les blocs durs sont nettement manqués, rien entre les deux', () => {
  assert.equal(adjustReference(frac, 150, hist(frac, (b) => (b.pct === 110 ? 150 : 80)), end(frac)), 147);
  assert.equal(adjustReference(frac, 150, hist(frac, (b) => (b.pct === 110 ? 160 : 80)), end(frac)), null);
});

test('adjustReference : seulement les blocs durs finis, hors force et hors test', () => {
  assert.equal(adjustReference(frac, 150, hist(frac, () => 172), 350), null);
  const force = findWorkout('force-lente');
  assert.equal(adjustReference(force, 150, hist(force, (b) => (b.pct >= 95 ? 0 : 80)), end(force)), null);
  const lent = findWorkout('long-regulier');
  assert.equal(adjustReference(lent, 150, hist(lent, () => 300), end(lent)), null);
  const t = buildTestWorkout();
  assert.equal(adjustReference(t, 150, hist(t, () => 300), 2580), null);
});
