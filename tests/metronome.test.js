import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBeats } from '../js/metronome.js';

const r = (beats) => beats.map((b) => `${b.kind}@${b.at.toFixed(3)}`);

test('30 coups/min : un tic toutes les 2 s, à l\'attaque seulement', () => {
  const { beats, nextCatch } = planBeats(10, 13, 30);
  assert.deepEqual(r(beats), ['catch@10.000', 'catch@12.000']);
  assert.equal(nextCatch, 14);
});

test('rien à planifier avant l\'horizon', () => {
  const { beats, nextCatch } = planBeats(20, 19.9, 24);
  assert.deepEqual(beats, []);
  assert.equal(nextCatch, 20);
});

test('changement de cadence : le prochain coup suit la nouvelle cadence', () => {
  let p = planBeats(0, 0.1, 20);           // un coup à 0, suivant à 3 s
  assert.equal(p.nextCatch, 3);
  p = planBeats(p.nextCatch, 3.1, 30);     // à 3 s, nouvelle cadence 30 : suivant à 5 s
  assert.equal(p.nextCatch, 5);
});

import { phaseAt } from '../js/metronome.js';

test('phaseAt : position dans le coup en cours d\'après les tics planifiés', () => {
  const catches = [{ at: 10, period: 2 }, { at: 12, period: 2 }, { at: 14, period: 2.5 }];
  assert.equal(phaseAt(catches, 9), null);       // avant le premier tic
  assert.equal(phaseAt(catches, 10), 0);
  assert.equal(phaseAt(catches, 11), 0.5);
  assert.equal(phaseAt(catches, 13.5), 0.75);
  assert.equal(phaseAt(catches, 15.25), 0.5);    // tic planifié à 14 : période 2,5
  assert.ok(phaseAt(catches, 30) < 1);           // plus de tic : reste en fin de coup
});
