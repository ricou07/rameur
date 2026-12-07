// Enregistrement d'une séance : un échantillon par seconde active.
// Distance et calories sont cumulées par incréments : la première valeur lue
// sert de référence, et une baisse (rameur remis à zéro) ne fait pas reculer le total.

const CUMULATIVE = ['distance', 'energy'];
const INSTANT = ['strokeRate', 'power', 'heartRate', 'pace'];
// Au-delà, l'incrément entre deux paquets est physiquement impossible (paquet corrompu) :
// marge fixe + vitesse maximale (20 m/s, 5 kcal/s, très au-delà du possible) × temps écoulé.
const MAX_STEP = { distance: 200, energy: 50 };
const MAX_RATE = { distance: 20, energy: 5 };
// Valeurs FTMS signifiant « non disponible ».
const NOT_AVAILABLE = { distance: 0xffffff, energy: 0xffff };
// Sans données depuis ce délai, le rameur est considéré à l'arrêt ou déconnecté.
const STALE_MS = 5000;

export class Session {
  constructor() {
    this.state = 'idle';
    this.startedAt = null;
    this.activeMs = 0;
    this.resumedAt = null;
    this.lastNow = null;
    this.lastSecond = null;
    this.lastDataAt = null;
    this.lastHrAt = null;   // dernière fréquence reçue de la montre (null : pas de montre)
    this.raw = {};          // dernière valeur brute des compteurs du rameur
    this.current = { distance: 0, energy: 0, strokeRate: 0, power: 0, heartRate: 0, pace: 0 };
    this.samples = [];
  }

  start(now) {
    this.state = 'running';
    this.startedAt = now;
    this.resumedAt = now;
    this.lastNow = now;
  }

  pause(now) {
    if (this.state !== 'running') return;
    this.activeMs += now - this.resumedAt;
    this.lastNow = now;
    this.state = 'paused';
  }

  resume(now) {
    if (this.state !== 'paused') return;
    this.resumedAt = now;
    this.lastNow = now;
    this.state = 'running';
  }

  finish(now) {
    if (this.state === 'running') this.activeMs += now - this.resumedAt;
    if (this.state === 'running' || this.state === 'paused') this.state = 'finished';
    this.lastNow = now;
  }

  update(data, now) {
    for (const key of CUMULATIVE) {
      if (data[key] === undefined || data[key] === NOT_AVAILABLE[key]) continue;
      const prev = this.raw[key];
      this.raw[key] = data[key];
      if (prev === undefined || this.state !== 'running') continue;
      const step = data[key] - prev;
      const dt = Math.max(0, (now - (this.lastDataAt ?? now)) / 1000);
      if (step > 0 && step <= MAX_STEP[key] + MAX_RATE[key] * dt) this.current[key] += step;
    }
    for (const key of INSTANT) {
      if (key === 'heartRate' && this.lastHrAt != null) continue;   // la montre a la priorité
      if (data[key] !== undefined) this.current[key] = data[key];
    }
    this.lastDataAt = now;
    if (this.state === 'running') this.lastNow = now;
  }

  // Fréquence cardiaque venant d'une montre ou ceinture, séparée des données du rameur.
  setHeartRate(bpm, now) {
    this.current.heartRate = bpm;
    this.lastHrAt = now;
  }

  tick(now) {
    if (this.state !== 'running') return;
    const second = Math.floor(now / 1000);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.lastNow = now;
    const watch = this.lastHrAt != null;
    if (this.lastDataAt != null && now - this.lastDataAt > STALE_MS) {
      for (const key of INSTANT) if (!(watch && key === 'heartRate')) this.current[key] = 0;
    }
    if (watch && now - this.lastHrAt > STALE_MS) this.current.heartRate = 0;
    this.samples.push({ t: now, ...this.current });
  }

  get activeSeconds() {
    const running = this.state === 'running' ? (this.lastNow ?? this.resumedAt) - this.resumedAt : 0;
    return Math.round((this.activeMs + running) / 1000);
  }

  summary() {
    const seconds = this.activeSeconds;
    const distance = this.current.distance;
    const mean = (k) => this.samples.length
      ? Math.round(this.samples.reduce((a, s) => a + s[k], 0) / this.samples.length) : 0;
    return {
      seconds,
      distance,
      avgPace: distance > 0 ? Math.round((seconds / distance) * 500) : 0,
      avgPower: mean('power'),
      avgStrokeRate: mean('strokeRate'),
      energy: this.current.energy,
      maxHeartRate: this.samples.reduce((m, s) => Math.max(m, s.heartRate), 0),
    };
  }

  toJSON() {
    const { state, startedAt, activeMs, resumedAt, lastNow, lastSecond, lastDataAt, lastHrAt, raw, current, samples } = this;
    return { state, startedAt, activeMs, resumedAt, lastNow, lastSecond, lastDataAt, lastHrAt, raw, current, samples };
  }

  static fromJSON(obj) {
    return Object.assign(new Session(), structuredClone(obj));
  }
}
