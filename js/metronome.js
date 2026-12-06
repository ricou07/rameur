// Métronome de cadence : « tic » à l'attaque, « toc » plus doux à la fin de la poussée (1/3 du coup).
// Sons synthétisés avec Web Audio, planifiés un peu à l'avance pour rester réguliers.

const KEY = 'metronome';
const DRIVE_RATIO = 1 / 3;
const LOOKAHEAD = 0.15; // s planifiées à l'avance
const TICK_MS = 40;

// Coups dont l'attaque tombe avant `horizon` (en secondes), à partir de `nextCatch`.
export function planBeats(nextCatch, horizon, spm) {
  const period = 60 / spm;
  const beats = [];
  let c = nextCatch;
  while (c < horizon) {
    beats.push({ kind: 'catch', at: c }, { kind: 'finish', at: c + period * DRIVE_RATIO });
    c += period;
  }
  return { beats, nextCatch: c };
}

export function createMetronome(storage) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  let ctx = null;
  let timer = null;
  let nextCatch = 0;
  let enabled = true;
  try { enabled = storage.getItem(KEY) !== 'off'; } catch { /* stockage bloqué */ }

  function click(at, kind) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'catch' ? 1400 : 700;
    const vol = kind === 'catch' ? 0.6 : 0.25;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.08);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  // getSpm() donne la cadence cible du moment, ou null pour se taire.
  function start(getSpm) {
    stop();
    if (!enabled || !AC) return;
    ctx ??= new AC();
    ctx.resume?.();
    nextCatch = ctx.currentTime + 0.1;
    timer = setInterval(() => {
      const spm = getSpm();
      const now = ctx.currentTime;
      if (!spm) { nextCatch = now + 0.1; return; }
      if (nextCatch < now) nextCatch = now + 0.05; // rattrapage après une mise en veille
      const plan = planBeats(nextCatch, now + LOOKAHEAD, spm);
      for (const b of plan.beats) click(b.at, b.kind);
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
      if (!on) stop();
    },
    start,
    stop,
  };
}
