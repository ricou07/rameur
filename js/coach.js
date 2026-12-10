// Le coach vocal : décide quoi dire et quand, à partir du temps actif, de la cadence et des watts.
// Il ne parle pas lui-même : il appelle speak(texte, { urgent }) fourni par l'appli.

import { positionAt, eventsBetween } from './guide.js';
import { workoutSeconds } from './workouts.js';
import { blockWatts } from './power.js';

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
const POWER_LOW = 0.95;       // rappel de puissance sous 95 % de la cible
const POWER_HIGH = 1.10;      // ou au-dessus de 110 %

export function spokenDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m && s) return `${m} minute ${s}`.replace('minute', m > 1 ? 'minutes' : 'minute');
  if (m) return `${m} ${m > 1 ? 'minutes' : 'minute'}`;
  return `${s} secondes`;
}

export class Coach {
  constructor(workout, { speak, random = Math.random, startAt = -1, ftp = null }) {
    this.w = workout;
    this.ftp = ftp;
    this.isTest = workout.kind === 'test';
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

  watts(i) {
    return blockWatts(this.w.blocks[i], this.ftp);
  }

  blockPhrase(i) {
    const blk = this.w.blocks[i];
    if (this.isTest) {
      return i === 0 ? `Échauffement ${spokenDuration(blk.seconds)}, rame à ton aise` : `Palier ${i} : ${blk.watts} watts`;
    }
    let txt = `Bloc ${i + 1} sur ${this.w.blocks.length} : ${spokenDuration(blk.seconds)}, ${blk.spm} coups par minute`;
    const watts = this.watts(i);
    if (watts != null) txt += `, ${watts} watts`;
    return txt;
  }

  // Avant le départ : la seule fois où l'on parle de la molette.
  prepare() {
    const intro = this.isTest ? this.w.name : `${this.w.name}, ${Math.round(workoutSeconds(this.w) / 60)} minutes`;
    this.say(`${intro}. Règle la molette sur ${this.w.knob} et installe-toi.`, true);
  }

  // Pendant le test, la liaison perdue est dite une fois, et son retour aussi.
  watchLink(strokeRate) {
    if (strokeRate == null && this.hadData && !this.lost) {
      this.lost = true;
      this.say('Liaison perdue avec le rameur, donne quelques coups pour le réveiller.', true);
    } else if (strokeRate != null) {
      if (this.lost) this.say('Liaison retrouvée, on continue.', true);
      this.lost = false;
      this.hadData = true;
    }
  }

  testEnd() {
    this.say('Test terminé, bravo !', true);
  }

  update(t, strokeRate, power = null) {
    if (this.isTest) this.watchLink(strokeRate);
    if (t > this.last) {
      const evs = eventsBetween(this.w, this.last, t);
      this.last = t;
      this.announce(evs, t);
    }
    const pos = positionAt(this.w, t);
    if (pos.done) return;
    if (!this.isTest) this.watch(t, strokeRate, power, pos);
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
        this.say(`C'est parti ! ${this.blockPhrase(0)}`, true);
      } else if (e.type === 'block' && e === lastBlock) {
        this.say(this.blockPhrase(e.index), true);
      } else if (e.type === 'soon' && !blocks.some((b) => b.at >= e.at)) {
        const blk = this.w.blocks[e.index];
        this.say(this.isTest ? `Dans 10 secondes : ${blk.watts} watts` : `Dans 10 secondes : ${blk.spm} coups`);
      } else if (this.isTest) {
        continue;   // pas de mi-séance ni de fin annoncée : le test s'arrête quand on décroche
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

  // Rappels de puissance (d'abord) et de cadence : un seul toutes les 30 s.
  watch(t, strokeRate, power, pos) {
    if (strokeRate == null || pos.index !== this.sampleBlock) {
      this.samples = [];
      this.sampleBlock = pos.index;
      if (strokeRate == null) return;
    }
    this.samples.push({ t, spm: strokeRate, power });
    this.samples = this.samples.filter((s) => s.t >= t - WINDOW);
    if (pos.blockElapsed < WARN_AFTER || t - this.lastWarn < WARN_EVERY) return;
    if (t - this.samples[0].t < WINDOW - 1) return;
    const text = this.powerWarning(pos.index) ?? this.cadenceWarning(pos.block.spm);
    if (!text) return;
    this.say(text);
    this.lastWarn = t;
  }

  powerWarning(i) {
    const target = this.watts(i);
    const withPower = this.samples.filter((s) => s.power != null);
    if (target == null || !withPower.length) return null;
    const avg = withPower.reduce((a, s) => a + s.power, 0) / withPower.length;
    if (avg < POWER_LOW * target) return `Pousse plus fort, vise ${target} watts`;
    if (avg > POWER_HIGH * target) return `Garde de la réserve, vise ${target} watts`;
    return null;
  }

  cadenceWarning(target) {
    const avg = this.samples.reduce((a, s) => a + s.spm, 0) / this.samples.length;
    if (avg < target - TOLERANCE) return `Un peu plus vite, vise ${target} coups`;
    if (avg > target + TOLERANCE) return `Relâche, vise ${target} coups`;
    return null;
  }

  encourage() {
    const choices = ENCOURAGEMENTS.map((_, i) => i).filter((i) => i !== this.lastPhrase);
    const i = choices[Math.floor(this.random() * choices.length)];
    this.lastPhrase = i;
    this.say(ENCOURAGEMENTS[i]);
  }

  pause() { this.say('Pause', true); }

  resume() {
    this.samples = [];   // les mesures d'avant la pause ne comptent plus
    this.say('On repart', true);
  }
}
