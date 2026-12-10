import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadProfiles, saveProfiles, createProfile, activeProfile, findProfile, setActive, deleteProfile,
  recordTest, recordAdjust,
} from '../js/profiles.js';

const fakeStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const empty = { activeId: null, list: [] };

test('créer un profil, il devient actif et survit au rechargement', () => {
  const st = fakeStorage();
  const { data, profile } = createProfile(loadProfiles(st), '  Léa ', 1000);
  assert.equal(profile.name, 'Léa');
  assert.equal(profile.id, 'p1000');
  assert.equal(profile.ftp, null);
  assert.equal(activeProfile(data).id, 'p1000');
  saveProfiles(st, data);
  assert.deepEqual(loadProfiles(st), data);
});

test('prénom vide ou déjà pris refusé', () => {
  assert.throws(() => createProfile(empty, '   ', 1), /Prénom manquant/);
  const { data } = createProfile(empty, 'Léa', 1);
  assert.throws(() => createProfile(data, 'léa', 2), /existe déjà/);
  assert.equal(createProfile(empty, 'x'.repeat(50), 1).profile.name.length, 30);
});

test('changer de profil actif, supprimer le profil actif', () => {
  let { data } = createProfile(empty, 'Léa', 1);
  ({ data } = createProfile(data, 'Tom', 2));
  assert.equal(activeProfile(data).name, 'Tom');
  data = setActive(data, 'p1');
  assert.equal(activeProfile(data).name, 'Léa');
  data = deleteProfile(data, 'p1');
  assert.equal(activeProfile(data).name, 'Tom');
  data = deleteProfile(data, 'p2');
  assert.equal(activeProfile(data), null);
});

test('test puis ajustement remplissent l\'historique, sans modifier l\'entrée', () => {
  const { data: d0 } = createProfile(empty, 'Léa', 1);
  const d1 = recordTest(d0, 'p1', { ftp: 142, bestMinuteWatts: 190, steps: 9 }, '2026-12-10');
  assert.equal(findProfile(d0, 'p1').ftp, null);
  const d2 = recordAdjust(d1, 'p1', 145, '2026-12-11');
  const p = findProfile(d2, 'p1');
  assert.equal(p.ftp, 145);
  assert.equal(p.test.bestMinuteWatts, 190);
  assert.equal(p.test.date, '2026-12-10');
  assert.deepEqual(p.history.map((h) => [h.from, h.to, h.reason]), [[null, 142, 'test'], [142, 145, 'ajustement']]);
});

test('id inconnu et stockage abîmé ne cassent rien', () => {
  const { data } = createProfile(empty, 'Léa', 1);
  assert.equal(setActive(data, 'zz'), data);
  assert.equal(recordAdjust(data, 'zz', 100, 'd'), data);
  assert.equal(deleteProfile(data, 'zz'), data);
  const st = fakeStorage(); st.setItem('profils', '{pas du json');
  assert.deepEqual(loadProfiles(st), empty);
  assert.deepEqual(loadProfiles({ getItem() { throw new Error('bloqué'); } }), empty);
  saveProfiles({ setItem() { throw new Error('plein'); } }, data);   // ne lève pas
});

test('deux profils créés au même instant ont des id différents', () => {
  let { data } = createProfile(empty, 'Léa', 5);
  ({ data } = createProfile(data, 'Tom', 5));
  ({ data } = createProfile(data, 'Papa', 5));
  assert.equal(new Set(data.list.map((p) => p.id)).size, 3);
});
