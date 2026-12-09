import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positionAt, eventsBetween } from '../js/guide.js';

const w = { blocks: [{ seconds: 60, spm: 22, knob: 4 }, { seconds: 30, spm: 30, knob: 6 }, { seconds: 15, spm: 20, knob: 3 }] };

test('positionAt au début, au milieu, à la fin et au-delà', () => {
  let p = positionAt(w, 0);
  assert.equal(p.index, 0); assert.equal(p.total, 105); assert.equal(p.blockRemaining, 60);
  assert.equal(p.next, w.blocks[1]); assert.equal(p.done, false);
  p = positionAt(w, 70);
  assert.equal(p.index, 1); assert.equal(p.blockStart, 60); assert.equal(p.blockElapsed, 10);
  assert.equal(p.blockRemaining, 20); assert.equal(p.totalRemaining, 35);
  p = positionAt(w, 100);
  assert.equal(p.index, 2); assert.equal(p.next, null);
  p = positionAt(w, 200);
  assert.equal(p.done, true); assert.equal(p.index, 2); assert.equal(p.totalRemaining, 0);
});

const types = (evs) => evs.map((e) => `${e.type}${e.index ?? ''}@${e.at}`);

test('eventsBetween : départ, annonces, changements et fin', () => {
  assert.deepEqual(types(eventsBetween(w, -1, 0)), ['start@0']);
  assert.deepEqual(types(eventsBetween(w, 0, 60)), ['soon1@50', 'half@52.5', 'block1@60']);
  // bloc 1 dure 30 s ≥ 20 : annonce du bloc 2 à 80 ; le bloc 2 dure 15 s : pas de « soon » derrière.
  assert.deepEqual(types(eventsBetween(w, 60, 105)), ['soon2@80', 'block2@90', 'end@105']);
  assert.deepEqual(eventsBetween(w, 105, 200), []);
});

test('pas de doublon sur des intervalles successifs', () => {
  const all = [];
  for (let t = -1; t < 120; t++) all.push(...eventsBetween(w, t, t + 1));
  assert.deepEqual(types(all), types(eventsBetween(w, -1, 200)));
});

test('pas de « soon » après un bloc de moins de 20 s, dernière minute si total ≥ 180', () => {
  const v = { blocks: [{ seconds: 120, spm: 22, knob: 4 }, { seconds: 15, spm: 30, knob: 6 }, { seconds: 60, spm: 20, knob: 3 }] };
  const t = types(eventsBetween(v, -1, 1000));
  assert.ok(t.includes('soon1@110'));
  assert.ok(!t.some((x) => x.startsWith('soon2')));
  assert.ok(t.includes('lastMinute@135'));
  assert.ok(!types(eventsBetween(w, -1, 1000)).some((x) => x.startsWith('lastMinute')));
});

import { bandOffset, heightPct, cadencePaths } from '../js/guide.js';

test('bandOffset : défilement continu, position au quart de la fenêtre, sans vide au bout', () => {
  assert.equal(bandOffset(0, 1500, 240), 0);
  assert.equal(bandOffset(60, 1500, 240), 0);
  assert.equal(bandOffset(100, 1500, 240), 40);
  assert.equal(bandOffset(1490, 1500, 240), 1260);
  assert.equal(bandOffset(50, 120, 240), 0);     // séance plus courte que la fenêtre
});

test('heightPct : proportionnel à la cadence, borné à 100', () => {
  assert.equal(heightPct(0), 0);
  assert.equal(heightPct(21), 50);
  assert.equal(heightPct(60), 100);
});

test('cadencePaths : vert dans la cible (± 2), rouge en dehors', () => {
  const { ok, ko } = cadencePaths([{ x: 0, spm: 30 }, { x: 1, spm: 32 }, { x: 2, spm: 21 }], 30);
  assert.equal(ok, 'M0 100V28.57h1V100Z M1 100V23.81h1V100Z');
  assert.equal(ko, 'M2 100V50h1V100Z');
});

import { rampSpm } from '../js/guide.js';

test('rampSpm : passe de la cadence de départ à la cible en 10 s', () => {
  assert.equal(rampSpm(20, 32, 0), 20);
  assert.equal(rampSpm(20, 32, 5), 26);
  assert.equal(rampSpm(20, 32, 10), 32);
  assert.equal(rampSpm(20, 32, 60), 32);
  assert.equal(rampSpm(null, 32, 0), 32);
});
