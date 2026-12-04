// Le coach vocal : décide quoi dire et quand, à partir du temps actif et de la cadence.
// Il ne parle pas lui-même : il appelle speak(texte, { urgent }) fourni par l'appli.

import { positionAt, eventsBetween } from './guide.js';
import { workoutSeconds } from './workouts.js';

export const ENCOURAGEMENTS = [
  'Bien joué, garde ce rythme !',
  'Tu es dans le coup, continue !',
  'Pousse avec les jambes !',
  'Dos droit, épaules relâchées.',
  'Respire bien, souffle sur l\'effort.',
  'Allez, tu tiens le bon bout !',
  'Super régularité, continue comme ça !',
  'Jambes, dos, bras : belle coordination !',
  'Reste concentré, chaque coup compte.',
  'Tu fais du bon travail !',
  'Garde le gainage, c\'est propre.',
  'Allez, on ne lâche rien !',
  'Retour lent, poussée explosive.',
  'Très bien, reste dans la cible.',
  'Ça avance, sois fier de toi !',
];

const ENCOURAGE_EVERY = 60;   // s
const NEAR_CHANGE = 15;       // pas d'encouragement à moins de 15 s d'un changement
const WARN_AFTER = 20;        // rappel de cadence seulement après 20 s de bloc
const WARN_EVERY = 30;
const WINDOW = 15;            // moyenne de cadence sur 15 s
const TOLERANCE = 3;

export function spokenDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m && s) return `${m} minute ${s}`.replace('minute', m > 1 ? 'minutes' : 'minute');
  if (m) return `${m} ${m > 1 ? 'minutes' : 'minute'}`;
  return `${s} secondes`;
}

export class Coach {
  constructor(workout, { speak, random = Math.random, startAt = -1 }) {
    this.w = workout;
    this.speakFn = speak;
    this.random = random;
    this.last = startAt;
    this.lastEncourage = Math.max(startAt, 0);
    this.lastWarn = -Infinity;
    this.lastPhrase = -1;
    this.samples = [];
    this.sampleBlock = -1;
  }

  say(text, urgent = false) {
    this.speakFn(text, { urgent });
  }

  knobChanged(i) {
    return i === 0 || this.w.blocks[i].knob !== this.w.blocks[i - 1].knob;
  }

  blockPhrase(i) {
    const blk = this.w.blocks[i];
    let txt = `Bloc ${i + 1} sur ${this.w.blocks.length} : ${spokenDuration(blk.seconds)}, ${blk.spm} coups par minute`;
    if (this.knobChanged(i)) txt += `, molette sur ${blk.knob}`;
    return txt;
  }

  update(t, strokeRate) {
    if (t > this.last) {
      const evs = eventsBetween(this.w, this.last, t);
      this.last = t;
      this.announce(evs, t);
    }
    const pos = positionAt(this.w, t);
    if (pos.done) return;
    this.watchCadence(t, strokeRate, pos);
    if (t - this.lastEncourage >= ENCOURAGE_EVERY
        && pos.blockElapsed >= NEAR_CHANGE && pos.blockRemaining >= NEAR_CHANGE) {
      this.encourage();
      this.lastEncourage = t;
    }
  }

  announce(evs, t) {
    const blocks = evs.filter((e) => e.type === 'block');
    const lastBlock = blocks[blocks.length - 1];
    for (const e of evs) {
      if (e.type === 'start') {
        const min = Math.round(workoutSeconds(this.w) / 60);
        this.say(`C'est parti : ${this.w.name}, ${min} minutes. ${this.blockPhrase(0)}`, true);
      } else if (e.type === 'block' && e === lastBlock) {
        this.say(this.blockPhrase(e.index), true);
      } else if (e.type === 'soon' && !blocks.some((b) => b.at >= e.at)) {
        const blk = this.w.blocks[e.index];
        this.say(`Dans 10 secondes : ${blk.spm} coups${this.knobChanged(e.index) ? `, molette sur ${blk.knob}` : ''}`);
      } else if (e.type === 'half') {
        this.say('Mi-séance, continue comme ça !');
        this.lastEncourage = t;
      } else if (e.type === 'lastMinute') {
        this.say('Dernière minute, donne tout !');
        this.lastEncourage = t;
      } else if (e.type === 'end') {
        this.say('Séance terminée, bravo !', true);
      }
    }
  }

  watchCadence(t, strokeRate, pos) {
    if (strokeRate == null || pos.index !== this.sampleBlock) {
      this.samples = [];
      this.sampleBlock = pos.index;
      if (strokeRate == null) return;
    }
    this.samples.push({ t, spm: strokeRate });
    this.samples = this.samples.filter((s) => s.t >= t - WINDOW);
    if (pos.blockElapsed < WARN_AFTER || t - this.lastWarn < WARN_EVERY) return;
    if (t - this.samples[0].t < WINDOW - 1) return;
    const avg = this.samples.reduce((a, s) => a + s.spm, 0) / this.samples.length;
    const target = pos.block.spm;
    if (avg < target - TOLERANCE) this.say(`Un peu plus vite, vise ${target} coups`);
    else if (avg > target + TOLERANCE) this.say(`Relâche, vise ${target} coups`);
    else return;
    this.lastWarn = t;
  }

  encourage() {
    const choices = ENCOURAGEMENTS.map((_, i) => i).filter((i) => i !== this.lastPhrase);
    const i = choices[Math.floor(this.random() * choices.length)];
    this.lastPhrase = i;
    this.say(ENCOURAGEMENTS[i]);
  }

  pause() { this.say('Pause', true); }

  resume() { this.say('On repart', true); }
}
