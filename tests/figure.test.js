import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowerPose, DRIVE } from '../js/figure.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b) => Math.abs(a - b) < 0.01;

test('le mouvement boucle : même position au début et à la fin du coup', () => {
  const a = rowerPose(0);
  const b = rowerPose(0.99999);
  for (const k of Object.keys(a)) {
    assert.ok(near(a[k].x, b[k].x) && near(a[k].y, b[k].y), k);
  }
});

test('attaque : jambes pliées, buste penché en avant ; fin de poussée : jambes tendues, buste en arrière', () => {
  const c = rowerPose(0);
  const f = rowerPose(DRIVE);
  assert.ok(f.hip.x > c.hip.x + 30);           // le siège a reculé
  assert.ok(c.shoulder.x < c.hip.x);            // penché vers les pieds
  assert.ok(f.shoulder.x > f.hip.x);            // penché en arrière
  assert.ok(f.hand.x > c.hand.x + 40);          // la poignée est ramenée
});

test('membres de longueur constante tout au long du coup', () => {
  for (let p = 0; p < 1; p += 0.05) {
    const s = rowerPose(p);
    assert.ok(Math.abs(dist(s.foot, s.knee) - 34) < 0.5, `tibia ${p}`);
    assert.ok(Math.abs(dist(s.knee, s.hip) - 34) < 0.5, `cuisse ${p}`);
    assert.ok(dist(s.shoulder, s.hand) <= 44.01, `bras ${p}`);
  }
});

test('la poussée est plus rapide que le retour', () => {
  assert.ok(DRIVE < 0.5);
  assert.ok(rowerPose(DRIVE / 2).hip.x > rowerPose(0).hip.x + 15);
  assert.ok(rowerPose(DRIVE + 0.1).hip.x > rowerPose(DRIVE).hip.x - 2); // au début du retour, le siège ne bouge presque pas
});

test('les mains restent toujours devant le ventilateur (bord à x = 36)', () => {
  for (let p = 0; p < 1; p += 0.02) assert.ok(rowerPose(p).hand.x >= 40, `phase ${p}`);
});
