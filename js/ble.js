// Connexion Web Bluetooth au rameur (service FTMS), avec reconnexion automatique
// et un mode diagnostic qui liste les services d'un appareil inconnu.

import { parseRowerData } from './ftms.js';

const FTMS = 0x1826;
const ROWER_DATA = 0x2ad1;
const CONTROL_POINT = 0x2ad9;
// Web Bluetooth ne montre que les services listés ici : standards fitness + propriétaires
// courants des rameurs (FFF0/FFE0… , UART Nordic).
const DIAG_SERVICES = [
  0x1826, 0x180d, 0x180a, 0x1816, 0x1818, 0x180f, 0x1800, 0x1801,
  0xfff0, 0xffe0, 0xffb0, 0xffc0, 0xfee7, 0xfd00, 0xae00, 0xff00,
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
];
// Le rameur n'annonce pas toujours FTMS : on l'accepte aussi par son nom.
const NAME_PREFIXES = ['MERACH', 'Merach', 'merach', 'MR', 'Mr'];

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
      filters: [{ services: [FTMS] }, ...NAME_PREFIXES.map((namePrefix) => ({ namePrefix }))],
      optionalServices: DIAG_SERVICES,
    });
    this.device.addEventListener('gattserverdisconnected', this._onDisconnect);
    try {
      await this._subscribe();
    } catch (e) {
      this.device.removeEventListener('gattserverdisconnected', this._onDisconnect);
      throw e;
    }
    this.wanted = true;
    this.onStatus('connecté');
  }

  async _subscribe() {
    const server = await this.device.gatt.connect();
    let service;
    try {
      service = await server.getPrimaryService(FTMS);
    } catch {
      server.disconnect?.();
      const e = new Error(`« ${this.name} » n'utilise pas le Bluetooth standard des appareils de fitness (FTMS). `
        + 'Touche « Diagnostic Bluetooth », choisis le rameur et envoie le résultat pour adapter l\'appli.');
      e.name = 'NotFtmsError';
      throw e;
    }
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
      out.push({
        service: s.uuid,
        characteristics: chars.map((c) => {
          const p = c.properties || {};
          const props = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter((k) => p[k]);
          return `${c.uuid} [${props.join(', ')}]`;
        }),
      });
    }
  } finally {
    server.disconnect();
  }
  return { name: device.name || '(sans nom)', services: out };
}
