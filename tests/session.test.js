import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../js/session.js';

test('un seul échantillon par seconde', () => {
  const s = new Session();
  s.start(0);
  s.update({ distance: 10 }, 1000);
  s.tick(1000); s.tick(1300); s.tick(1900);
  assert.equal(s.samples.length, 1);
});

test('la distance ne recule pas si le rameur se remet à zéro', () => {
  const s = new Session();
  s.start(0);
  let t = 1000;
  for (const d of [0, 100, 150, 0, 30]) { s.update({ distance: d }, t); s.tick(t); t += 1000; }
  assert.equal(s.samples.at(-1).distance, 180);
});

test('la première distance lue sert de référence', () => {
  const s = new Session();
  s.start(0);
  s.update({ distance: 500 }, 1000); s.tick(1000);
  s.update({ distance: 520 }, 2000); s.tick(2000);
  assert.equal(s.samples.at(-1).distance, 20);
});

test('la pause ne compte pas', () => {
  const s = new Session();
  s.start(0);
  for (let t = 1000; t <= 80000; t += 1000) {
    if (t === 10000) s.pause(t);
    if (t === 70000) s.resume(t);
    s.tick(t);
  }
  s.finish(80000);
  assert.equal(s.summary().seconds, 20);
  assert.ok(s.samples.every((x) => x.t <= 10000 || x.t >= 70000));
});

test('les valeurs absentes gardent la dernière valeur connue', () => {
  const s = new Session();
  s.start(0);
  s.update({ power: 150, distance: 0 }, 500);
  s.update({ distance: 50 }, 900);
  s.tick(1000);
  const last = s.samples.at(-1);
  assert.equal(last.power, 150);
  assert.equal(last.distance, 50);
});

test('sérialisation aller-retour', () => {
  const s = new Session();
  s.start(0);
  s.update({ distance: 0, power: 100, strokeRate: 20, heartRate: 120, energy: 1 }, 500);
  s.tick(1000);
  s.update({ distance: 40 }, 1500);
  s.tick(2000);
  s.pause(2500);
  const r = Session.fromJSON(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(r.samples, s.samples);
  assert.equal(r.state, 'paused');
  assert.deepEqual(r.summary(), s.summary());
  r.resume(5000);
  r.update({ distance: 60 }, 5500);
  r.tick(6000);
  assert.equal(r.samples.at(-1).distance, 60);
});

test('allure moyenne = secondes / distance × 500, 0 sans distance', () => {
  const s = new Session();
  s.start(0);
  s.update({ distance: 0 }, 0);
  s.update({ distance: 250 }, 60000); s.tick(60000);
  s.finish(60000);
  assert.equal(s.summary().avgPace, 120);
  const e = new Session(); e.start(0); e.finish(10000);
  assert.equal(e.summary().avgPace, 0);
});
