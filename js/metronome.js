// Métronome de cadence : un « tic » fort à chaque attaque.
// Sons synthétisés avec Web Audio, planifiés un peu à l'avance pour rester réguliers.

const KEY = 'metronome';
const LOOKAHEAD = 0.15; // s planifiées à l'avance
const TICK_MS = 40;

// Coups dont l'attaque tombe avant `horizon` (en secondes), à partir de `nextCatch`.
export function planBeats(nextCatch, horizon, spm) {
  const period = 60 / spm;
  const beats = [];
  let c = nextCatch;
  while (c < horizon) {
    beats.push({ kind: 'catch', at: c });
    c += period;
  }
  return { beats, nextCatch: c };
}

// Phase (0 à 1) du coup en cours à l'instant `now`, d'après les tics déjà planifiés.
export function phaseAt(catches, now) {
  let last = null;
  for (const c of catches) if (c.at <= now) last = c;
  if (!last) return null;
  return Math.min((now - last.at) / last.period, 0.999);
}

export function createMetronome(storage) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  let ctx = null;
  let timer = null;
  let nextCatch = 0;
  let catches = [];   // derniers tics planifiés { at, period }, pour animer le bonhomme
  let enabled = true;
  try { enabled = storage.getItem(KEY) !== 'off'; } catch { /* stockage bloqué */ }

  // Tic fort et perçant : onde carrée aiguë + un peu de grave, au volume maximal sans saturer.
  function click(at) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(1, at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    gain.connect(ctx.destination);
    for (const [type, freq] of [['square', 1600], ['triangle', 800]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + 0.1);
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    catches = [];
  }

  // getSpm() donne la cadence cible du moment, ou null pour se taire.
  // Le rythme tourne même son coupé : il anime le bonhomme.
  function start(getSpm) {
    stop();
    if (!AC) return;
    ctx ??= new AC();
    ctx.resume?.();
    nextCatch = ctx.currentTime + 0.1;
    timer = setInterval(() => {
      const spm = getSpm();
      const now = ctx.currentTime;
      if (!spm) { nextCatch = now + 0.1; catches = []; return; }
      if (nextCatch < now) nextCatch = now + 0.05; // rattrapage après une mise en veille
      const plan = planBeats(nextCatch, now + LOOKAHEAD, spm);
      for (const b of plan.beats) {
        if (enabled) click(b.at);
        catches.push({ at: b.at, period: 60 / spm });
      }
      if (catches.length > 6) catches = catches.slice(-6);
      nextCatch = plan.nextCatch;
    }, TICK_MS);
  }

  return {
    available: !!AC,
    get enabled() { return enabled; },
    get running() { return timer !== null; },
    setEnabled(on) {
      enabled = on;
      try { storage.setItem(KEY, on ? 'on' : 'off'); } catch { /* sans importance */ }
    },
    // Phase du coup en cours, synchronisée avec les tics (null à l'arrêt).
    phase() {
      return timer && ctx ? phaseAt(catches, ctx.currentTime) : null;
    },
    start,
    stop,
  };
}
