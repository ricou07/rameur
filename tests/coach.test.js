import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Coach, spokenDuration } from '../js/coach.js';
import { findWorkout } from '../js/workouts.js';
import { buildTestWorkout } from '../js/powertest.js';

const w = {
  name: 'Essai',
  knob: 5,
  blocks: [
    { seconds: 300, spm: 24, pct: 70 },
    { seconds: 120, spm: 30, pct: 90 },
    { seconds: 120, spm: 20, pct: 50 },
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

test('préparation : la molette est dite une seule fois, avant le départ', () => {
  const s = spy();
  new Coach(w, { speak: s.speak }).prepare();
  assert.deepEqual(s.said, [{ text: 'Essai, 9 minutes. Règle la molette sur 5 et installe-toi.', urgent: true }]);
});

test('le départ annonce le premier bloc, en urgent, sans parler de molette', () => {
  const s = spy();
  new Coach(w, { speak: s.speak }).update(0, 24);
  assert.equal(s.said.length, 1);
  assert.equal(s.said[0].text, "C'est parti ! Bloc 1 sur 3 : 5 minutes, 24 coups par minute");
  assert.equal(s.said[0].urgent, true);
});

test('changement de bloc : cadence annoncée, jamais la molette', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak });
  run(c, 0, 420, (t) => (t < 300 ? 24 : 30));
  assert.ok(s.texts().includes('Bloc 2 sur 3 : 2 minutes, 30 coups par minute'));
  assert.ok(s.texts().includes('Dans 10 secondes : 30 coups'));
  assert.ok(s.texts().includes('Bloc 3 sur 3 : 2 minutes, 20 coups par minute'));
  assert.ok(!s.texts().some((x) => /molette/.test(x)));
});

test('un grand saut ne dit que la dernière annonce de bloc', () => {
  const s = spy();
  const c = new Coach(w, { speak: s.speak, startAt: 0 });
  c.update(450, null);
  const blocs = s.texts().filter((x) => x.startsWith('Bloc') || x.startsWith('Dans 10'));
  assert.deepEqual(blocs, ['Bloc 3 sur 3 : 2 minutes, 20 coups par minute']);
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
  const c = new Coach({ name: 'L', knob: 5, blocks: [{ seconds: 1000, spm: 24, pct: 70 }] }, { speak: s.speak, random: () => 0 });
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

const frac = findWorkout('fractionne-minute');

test('avec une référence, les blocs annoncent leurs watts', () => {
  const s = spy();
  const c = new Coach(frac, { speak: s.speak, ftp: 150, random: () => 0 });
  run(c, 0, 300, 22);
  assert.ok(s.texts().includes('Bloc 2 sur 18 : 1 minute, 32 coups par minute, 165 watts'));
});

test('puissance trop basse : rappel en watts, qui compte aussi pour la cadence', () => {
  const s = spy();
  const c = new Coach(frac, { speak: s.speak, ftp: 150, random: () => 0 });
  for (let t = 0; t < 300; t++) c.update(t, 22, 83);
  for (let t = 300; t <= 320; t++) c.update(t, 32, 140);
  assert.ok(s.texts().includes('Pousse plus fort, vise 165 watts'));
  for (let t = 321; t <= 349; t++) c.update(t, 20, 140);
  assert.ok(!s.texts().some((x) => x.startsWith('Un peu plus vite')));
});

test('puissance trop haute : Garde de la réserve', () => {
  const s = spy();
  const c = new Coach(frac, { speak: s.speak, ftp: 150, random: () => 0 });
  for (let t = 0; t <= 40; t++) c.update(t, 22, 120);
  assert.ok(s.texts().includes('Garde de la réserve, vise 83 watts'));
});

test('test de puissance : préparation, paliers en watts, pas de rappels ni de mi-séance', () => {
  const s = spy();
  const c = new Coach(buildTestWorkout(), { speak: s.speak, random: () => 0 });
  c.prepare();
  for (let t = 0; t <= 1300; t++) c.update(t, 26, 0);
  c.testEnd();
  const x = s.texts();
  assert.equal(x[0], 'Test de puissance. Règle la molette sur 5 et installe-toi.');
  assert.equal(x[1], "C'est parti ! Échauffement 3 minutes, rame à ton aise");
  assert.ok(x.includes('Palier 3 : 80 watts'));
  assert.ok(x.includes('Dans 10 secondes : 80 watts'));
  assert.ok(!x.some((t) => /Mi-séance|vise|molette sur 5 et/.test(t) && t !== x[0]));
  assert.equal(x[x.length - 1], 'Test terminé, bravo !');
});

test('test de puissance : la voix signale la liaison perdue puis retrouvée, une fois chacune', () => {
  const s = spy();
  const c = new Coach(buildTestWorkout(), { speak: s.speak, random: () => 0, startAt: 0 });
  for (let t = 1; t <= 20; t++) c.update(t, 26, 60);
  for (let t = 21; t <= 30; t++) c.update(t, null, null);
  for (let t = 31; t <= 35; t++) c.update(t, 26, 60);
  const x = s.texts();
  assert.equal(x.filter((t) => t.startsWith('Liaison perdue')).length, 1);
  assert.equal(x.filter((t) => t.startsWith('Liaison retrouvée')).length, 1);
});
