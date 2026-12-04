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

test('appareil sans FTMS : message clair qui renvoie au diagnostic', async () => {
  const c = new RowerConnection();
  c.device = {
    gatt: {
      connect: async () => ({ getPrimaryService: async () => { throw new DOMException('No Services matching UUID', 'NotFoundError'); } }),
      disconnect() {},
    },
  };
  await assert.rejects(c._subscribe(), (e) => e.name === 'NotFtmsError' && /Diagnostic/.test(e.message));
});

test('la recherche accepte FTMS ou un nom Merach', async () => {
  let options;
  globalThis.navigator ??= {};
  const saved = globalThis.navigator.bluetooth;
  Object.defineProperty(globalThis.navigator, 'bluetooth', { value: { requestDevice: async (o) => { options = o; throw new DOMException('annulé', 'NotFoundError'); } }, configurable: true });
  const c = new RowerConnection();
  await assert.rejects(c.connect());
  Object.defineProperty(globalThis.navigator, 'bluetooth', { value: saved, configurable: true });
  assert.deepEqual(options.filters[0], { services: [0x1826] });
  const prefixes = options.filters.map((f) => f.namePrefix).filter(Boolean);
  assert.ok(prefixes.includes('MERACH') && prefixes.includes('Merach') && prefixes.includes('MR'));
  assert.ok(options.optionalServices.includes(0xfff0));
});
