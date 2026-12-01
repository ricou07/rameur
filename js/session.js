// Enregistrement d'une séance : un échantillon par seconde active.
// Distance et calories sont cumulées par incréments : la première valeur lue
// sert de référence, et une baisse (rameur remis à zéro) ne fait pas reculer le total.

const CUMULATIVE = ['distance', 'energy'];
const INSTANT = ['strokeRate', 'power', 'heartRate', 'pace'];

export class Session {
  constructor() {
    this.state = 'idle';
    this.startedAt = null;
    this.activeMs = 0;
    this.resumedAt = null;
    this.lastNow = null;
    this.lastSecond = null;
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
      if (data[key] === undefined) continue;
      const prev = this.raw[key];
      this.raw[key] = data[key];
      if (prev === undefined || this.state !== 'running') continue;
      if (data[key] > prev) this.current[key] += data[key] - prev;
    }
    for (const key of INSTANT) {
      if (data[key] !== undefined) this.current[key] = data[key];
    }
    if (this.state === 'running') this.lastNow = now;
  }

  tick(now) {
    if (this.state !== 'running') return;
    const second = Math.floor(now / 1000);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.lastNow = now;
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
    const { state, startedAt, activeMs, resumedAt, lastNow, lastSecond, raw, current, samples } = this;
    return { state, startedAt, activeMs, resumedAt, lastNow, lastSecond, raw, current, samples };
  }

  static fromJSON(obj) {
    return Object.assign(new Session(), structuredClone(obj));
  }
}
