import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Coach, spokenDuration } from '../js/coach.js';

const w = {
  name: 'Essai',
  blocks: [
    { seconds: 300, spm: 24, knob: 4 },
    { seconds: 120, spm: 30, knob: 4 },
    { seconds: 120, spm: 20, knob: 8 },
  ],
};

function spy() {
  const said = [];
  const speak = (text, opts = {}) => said.push({ text, urgent: !!opts.urgent });
  return { said, speak, texts: () => said.map((s) => s.text) };
}

// Fait avancer le coach seconde par seconde avec une cadence donnée.
function run(coach, from, to, spm) {
  for (let t = from; t <= to; t++) coach.update(t, typeof spm === 'function' ? spm(t) : spm);
}

test('spokenDuration', () => {
  assert.equal(spokenDuration(120), '2 minutes');
  assert.equal(spokenDuration(60), '1 minute');
  assert.equal(spokenDuration(90), '1 minute 30');
  assert.equal(spokenDuration(45), '45 secondes');
});

test('le départ annonce la séance et la molette du premier bloc, en urgent', () => {
  const s = spy();
  new Coach(w, { speak: s.speak }).update(0, 24);
  assert.equal(s.said.length, 1);
  assert.match(s.said[0].text, /C'est parti : Essai, 9 minutes/);
  assert.match(s.said[0].text, /Bloc 1 sur 3 : 5 minutes, 24 coups par minute, molette sur 4/);
  assert.equal(s.said[0].urgent, true);
});

test('changement de bloc : molette redite seulement si elle change', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak });
  run(c, 0, 300, 24);
  const bloc2 = s.texts().find((x) => x.startsWith('Bloc 2'));
  assert.equal(bloc2, 'Bloc 2 sur 3 : 2 minutes, 30 coups par minute');
  assert.ok(s.texts().includes('Dans 10 secondes : 30 coups'));
  run(c, 301, 420, 30);
  assert.ok(s.texts().includes('Bloc 3 sur 3 : 2 minutes, 20 coups par minute, molette sur 8'));
  assert.ok(s.texts().includes('Dans 10 secondes : 20 coups, molette sur 8'));
});

test('un grand saut ne dit que la dernière annonce de bloc', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, startAt: 0 });
  c.update(450, null);
  const blocs = s.texts().filter((x) => x.startsWith('Bloc') || x.startsWith('Dans 10'));
  assert.deepEqual(blocs, ['Bloc 3 sur 3 : 2 minutes, 20 coups par minute, molette sur 8']);
});

test('reprise : startAt évite de rejouer les annonces passées', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, startAt: 200 });
  c.update(201, 24);
  assert.deepEqual(s.said, []);
});

test('encouragement vers 60 s, jamais près d\'un changement de bloc', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, random: () => 0 });
  run(c, 0, 59, 24);
  assert.equal(s.said.length, 1);            // seulement le départ
  c.update(60, 24);
  assert.equal(s.said.length, 2);
  assert.equal(s.said[1].urgent, false);
  // De 286 à 315 on est à moins de 15 s du changement : pas d'encouragement.
  const avant = s.said.length;
  const c2 = new Coach(w, { speak: () => {}, random: () => 0 });
  run(c2, 0, 280, 24);
  const s3 = spy();
  c2.speakFn = s3.speak;
  run(c2, 281, 314, 24);
  assert.ok(!s3.texts().some((x) => !x.startsWith('Bloc') && !x.startsWith('Dans 10')));
  assert.ok(avant >= 2);
});

test('deux encouragements de suite ne sont pas identiques', () => {
  const s = spy();
  const c = new Coach({ name: 'L', blocks: [{ seconds: 1000, spm: 24, knob: 4 }] }, { speak: s.speak, random: () => 0 });
  run(c, 0, 200, 24);
  const enc = s.said.filter((x) => !x.urgent).map((x) => x.text).filter((x) => !/Mi-séance|Dernière/.test(x));
  assert.ok(enc.length >= 2);
  for (let i = 1; i < enc.length; i++) assert.notEqual(enc[i], enc[i - 1]);
});

test('cadence trop basse : rappel après 20 s de bloc, puis pas avant 30 s', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, random: () => 0 });
  run(c, 0, 40, 18);
  const rappels = () => s.texts().filter((x) => x.startsWith('Un peu plus vite'));
  assert.equal(rappels().length, 1);
  assert.equal(rappels()[0], 'Un peu plus vite, vise 24 coups');
  run(c, 41, 49, 18);
  assert.equal(rappels().length, 1);
  c.update(50, 18);
  assert.equal(rappels().length, 2);
});

test('cadence trop haute : Relâche', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, random: () => 0 });
  run(c, 0, 40, 30);
  assert.ok(s.texts().includes('Relâche, vise 24 coups'));
});

test('sans données du rameur : aucun rappel de cadence', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, random: () => 0 });
  run(c, 0, 40, (t) => (t % 10 === 0 ? 18 : null));
  assert.ok(!s.texts().some((x) => x.startsWith('Un peu plus vite')));
});

test('pause, reprise et fin', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, startAt: 530 });
  c.pause();
  c.resume();
  c.update(540, 20);
  assert.deepEqual(s.texts(), ['Pause', 'On repart', 'Séance terminée, bravo !']);
  assert.ok(s.said.every((x) => x.urgent));
});
