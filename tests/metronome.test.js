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
