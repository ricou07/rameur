// Connexion Web Bluetooth au rameur (service FTMS), avec reconnexion automatique
// et un mode diagnostic qui liste les services d'un appareil inconnu.

import { parseRowerData } from './ftms.js';

const FTMS = 0x1826;
const ROWER_DATA = 0x2ad1;
const CONTROL_POINT = 0x2ad9;
const DIAG_SERVICES = [0x1826, 0x180d, 0x180a, 0x1816, 0x1818, 0x180f];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function bluetoothAvailable() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

export class RowerConnection {
  constructor() {
    this.device = null;
    this.onData = () => {};
    this.onStatus = () => {};
    this.wanted = false;
    this.retryDelayMs = 3000;
    this._retrying = false;
    this._onNotify = (e) => this.onData(parseRowerData(e.target.value));
    this._onDisconnect = () => this._reconnect();
  }

  get name() {
    return this.device?.name || 'Rameur';
  }

  async connect() {
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [FTMS] }],
      optionalServices: [FTMS, 0x180d, 0x180a],
    });
    this.device.addEventListener('gattserverdisconnected', this._onDisconnect);
    this.wanted = true;
    await this._subscribe();
    this.onStatus('connecté');
  }

  async _subscribe() {
    const server = await this.device.gatt.connect();
    const service = await server.getPrimaryService(FTMS);
    // Certains rameurs n'envoient leurs données qu'après une demande de contrôle + démarrage.
    try {
      const cp = await service.getCharacteristic(CONTROL_POINT);
      await cp.startNotifications();
      await cp.writeValueWithResponse(new Uint8Array([0x00])); // Request Control
      await cp.writeValueWithResponse(new Uint8Array([0x07])); // Start or Resume
    } catch { /* point de contrôle absent ou refusé : sans importance */ }
    const ch = await service.getCharacteristic(ROWER_DATA);
    ch.removeEventListener('characteristicvaluechanged', this._onNotify);
    ch.addEventListener('characteristicvaluechanged', this._onNotify);
    await ch.startNotifications();
  }

  // Réessaie tant que la séance veut le rameur (jusqu'à disconnect()).
  async _reconnect() {
    if (this._retrying) return;
    this._retrying = true;
    try {
      while (this.wanted) {
        this.onStatus('reconnexion…');
        await wait(this.retryDelayMs);
        if (!this.wanted) break;
        try {
          await this._subscribe();
          this.onStatus('connecté');
          return;
        } catch { /* nouvel essai */ }
      }
      this.onStatus('déconnecté');
    } finally {
      this._retrying = false;
    }
  }

  // Reconnexion manuelle au même appareil, sans repasser par la liste.
  async reconnect() {
    this.wanted = true;
    try {
      await this._subscribe();
      this.onStatus('connecté');
    } catch {
      this._reconnect();
    }
  }

  disconnect() {
    this.wanted = false;
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
  }
}

export async function diagnose() {
  const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: DIAG_SERVICES });
  const server = await device.gatt.connect();
  const out = [];
  try {
    for (const s of await server.getPrimaryServices()) {
      const chars = await s.getCharacteristics().catch(() => []);
      out.push({ service: s.uuid, characteristics: chars.map((c) => c.uuid) });
    }
  } finally {
    server.disconnect();
  }
  return { name: device.name || '(sans nom)', services: out };
}
