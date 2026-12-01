import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRowerData } from '../js/ftms.js';

const dv = (bytes) => new DataView(new Uint8Array(bytes).buffer);

test('paquet complet', () => {
  const full = [0x2C, 0x0B, 0x30, 0x0A, 0x00, 0xC8, 0x00, 0x00, 0x78, 0x00,
    0x96, 0x00, 0x0C, 0x00, 0x00, 0x00, 0x00, 0x8C, 0x3C, 0x00];
  assert.deepEqual(parseRowerData(dv(full)),
    { strokeRate: 24, strokeCount: 10, distance: 200, pace: 120, power: 150, energy: 12, heartRate: 140, elapsed: 60 });
});

test('More Data à 1 : pas de cadence', () => {
  assert.deepEqual(parseRowerData(dv([0x05, 0x00, 0x64, 0x00, 0x00])), { distance: 100 });
});

test('champs ignorés bien sautés', () => {
  assert.deepEqual(parseRowerData(dv([0x22, 0x00, 0x30, 0x01, 0x00, 0x2C, 0x50, 0x00])),
    { strokeRate: 24, strokeCount: 1, power: 80 });
});

test('paquet tronqué : renvoie ce qui a pu être lu sans planter', () => {
  assert.deepEqual(parseRowerData(dv([0x04, 0x00, 0x64])), {});
});
