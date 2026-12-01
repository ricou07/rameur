import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RowerConnection } from '../js/ble.js';

function fakeDevice(failures) {
  let calls = 0;
  const ch = { addEventListener() {}, removeEventListener() {}, startNotifications: async () => {} };
  const service = { getCharacteristic: async (u) => { if (u === 0x2ad9) throw new Error('absent'); return ch; } };
  return {
    attempts: () => calls,
    gatt: {
      connected: false,
      connect: async () => { calls++; if (calls <= failures) throw new Error('hors de portée'); return { getPrimaryService: async () => service }; },
      disconnect() {},
    },
  };
}

test('reconnexion : continue tant que la séance le demande', async () => {
  const c = new RowerConnection();
  c.retryDelayMs = 0;
  c.device = fakeDevice(6);
  c.wanted = true;
  const statuses = [];
  c.onStatus = (s) => statuses.push(s);
  await c._reconnect();
  assert.equal(c.device.attempts(), 7);
  assert.equal(statuses.at(-1), 'connecté');
});

test('reconnexion : s\'arrête après disconnect()', async () => {
  const c = new RowerConnection();
  c.retryDelayMs = 0;
  c.device = fakeDevice(1000);
  c.wanted = true;
  const statuses = [];
  c.onStatus = (s) => { statuses.push(s); if (statuses.length === 5) c.disconnect(); };
  await c._reconnect();
  assert.equal(statuses.at(-1), 'déconnecté');
});

test('reconnect() relance manuellement la connexion au même appareil', async () => {
  const c = new RowerConnection();
  c.device = fakeDevice(0);
  const statuses = [];
  c.onStatus = (s) => statuses.push(s);
  await c.reconnect();
  assert.equal(c.wanted, true);
  assert.equal(statuses.at(-1), 'connecté');
});
