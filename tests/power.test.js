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
  assert.equal(powerScale(null), 400);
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
