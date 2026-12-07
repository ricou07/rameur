// Fréquence cardiaque par Bluetooth (service standard 0x180D) : montre Garmin en mode
// « diffusion de la fréquence cardiaque », ceinture cardio… Reconnexion automatique.

const HR_SERVICE = 0x180d;
const HR_MEASUREMENT = 0x2a37;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Heart Rate Measurement : bit 0 des drapeaux = valeur sur 16 bits au lieu de 8.
export function parseHeartRate(view) {
  if (view.byteLength < 2) return null;
  const wide = view.getUint8(0) & 0x01;
  if (wide) return view.byteLength >= 3 ? view.getUint16(1, true) : null;
  return view.getUint8(1);
}

export class HeartRateConnection {
  constructor() {
    this.device = null;
    this.onBpm = () => {};
    this.onStatus = () => {};
    this.wanted = false;
    this.retryDelayMs = 3000;
    this._retrying = false;
    this._onNotify = (e) => {
      const bpm = parseHeartRate(e.target.value);
      if (bpm != null) this.onBpm(bpm);
    };
    this._onDisconnect = () => this._reconnect();
  }

  get connected() {
    return !!this.device?.gatt?.connected;
  }

  async connect() {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [HR_SERVICE] }] });
    this.disconnect();
    this.device = device;
    device.addEventListener('gattserverdisconnected', this._onDisconnect);
    await this._subscribe();
    this.wanted = true;
    this.onStatus('connecté');
  }

  async _subscribe() {
    const server = await this.device.gatt.connect();
    const service = await server.getPrimaryService(HR_SERVICE);
    const ch = await service.getCharacteristic(HR_MEASUREMENT);
    ch.removeEventListener('characteristicvaluechanged', this._onNotify);
    ch.addEventListener('characteristicvaluechanged', this._onNotify);
    await ch.startNotifications();
  }

  async _reconnect() {
    if (this._retrying || !this.wanted) return;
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
    } finally {
      this._retrying = false;
    }
  }

  disconnect() {
    this.wanted = false;
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this._onDisconnect);
      if (this.device.gatt?.connected) this.device.gatt.disconnect();
    }
    this.onStatus('déconnecté');
  }
}
