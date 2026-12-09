import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowerPose, DRIVE, WHEEL } from '../js/figure.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b) => Math.abs(a - b) < 0.01;
const ARMS = 34;
const lean = (p) => Math.atan2(p.shoulder.x - p.hip.x, p.hip.y - p.shoulder.y); // < 0 : vers l'avant
const straight = (p) => Math.abs(dist(p.shoulder, p.hand) - ARMS) < 0.5;
const at = (k) => rowerPose(k);

test('le mouvement boucle : même position au début et à la fin du coup', () => {
  const a = at(0);
  const b = at(0.99999);
  for (const k of Object.keys(a)) assert.ok(near(a[k].x, b[k].x) && near(a[k].y, b[k].y), k);
});

test('1. départ : genoux pliés, buste penché en avant, bras tendus devant les genoux', () => {
  const c = at(0);
  assert.ok(c.knee.y < c.hip.y - 15);
  assert.ok(c.knee.x < c.shoulder.x - 4);                 // genoux devant le buste, pas confondus
  assert.ok(lean(c) < -0.2);
  assert.ok(straight(c));
  assert.ok(c.hand.x < c.knee.x);
});

test('2. poussée des jambes : buste et bras ne bougent pas', () => {
  const c = at(0);
  const m = at(DRIVE * 0.3);
  assert.ok(m.hip.x > c.hip.x + 10);
  assert.ok(Math.abs(lean(m) - lean(c)) < 0.02);
  assert.ok(straight(m));
});

test('3. ouverture du buste : jambes tendues, buste en arrière, bras encore tendus', () => {
  const o = at(DRIVE * 0.72);
  assert.ok(o.hip.x > at(0).hip.x + 25);
  assert.ok(lean(o) > 0.1);
  assert.ok(straight(o));
});

test('4. tirage des bras : poignée sous la poitrine, coudes vers l\'arrière', () => {
  const f = at(DRIVE);
  assert.ok(lean(f) > 0.1);
  assert.ok(dist(f.shoulder, f.hand) < 27);
  const torsoX = f.hip.x + ((f.shoulder.x - f.hip.x) * (f.hip.y - f.hand.y)) / (f.hip.y - f.shoulder.y);
  assert.ok(f.hand.x < torsoX);                           // mains devant le buste
  assert.ok(f.elbow.x > f.hand.x);
  assert.ok(f.hand.y > f.shoulder.y && f.hand.y < f.hip.y);
});

test('5. retour des bras : bras tendus, buste encore ouvert, siège immobile', () => {
  const r = at(DRIVE + (1 - DRIVE) * 0.22);
  assert.ok(straight(r));
  assert.ok(lean(r) > 0.1);
  assert.ok(Math.abs(r.hip.x - at(DRIVE).hip.x) < 1);
});

test('6. retour du buste et des jambes ensemble', () => {
  const r = at(DRIVE + (1 - DRIVE) * 0.55);
  assert.ok(lean(r) < 0);                                 // le buste est repassé en avant
  assert.ok(r.hip.x < at(DRIVE).hip.x - 5);               // les jambes plient déjà
  assert.ok(straight(r));
});

test('membres de longueur constante, mains jamais dans la roue', () => {
  for (let p = 0; p < 1; p += 0.02) {
    const s = at(p);
    assert.ok(Math.abs(dist(s.foot, s.knee) - 32) < 0.5, `tibia ${p}`);
    assert.ok(Math.abs(dist(s.knee, s.hip) - 32) < 0.5, `cuisse ${p}`);
    assert.ok(dist(s.shoulder, s.hand) <= ARMS + 0.01, `bras ${p}`);
    assert.ok(s.hand.x >= WHEEL.x + WHEEL.r + 3, `mains ${p}`);
  }
});
