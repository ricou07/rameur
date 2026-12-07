import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHeartRate } from '../js/hr.js';

const dv = (bytes) => new DataView(new Uint8Array(bytes).buffer);

test('fréquence sur 8 bits', () => {
  assert.equal(parseHeartRate(dv([0x00, 72])), 72);
  assert.equal(parseHeartRate(dv([0x16, 150, 0x10, 0x02])), 150); // contact + RR, valeur 8 bits
});

test('fréquence sur 16 bits', () => {
  assert.equal(parseHeartRate(dv([0x01, 0x2c, 0x01])), 300);
});

test('paquet trop court : null', () => {
  assert.equal(parseHeartRate(dv([0x00])), null);
  assert.equal(parseHeartRate(dv([0x01, 0x40])), null);
});
