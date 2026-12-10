// Liaison entre l'interface et les modules : Bluetooth, séance, sauvegarde, Strava.

import { RowerConnection, bluetoothAvailable, diagnose } from './ble.js';
import { Session } from './session.js';
import { buildTcx } from './tcx.js';
import { authorizeUrl, exchangeCode, uploadTcx, isConfigured, isConnected } from './strava.js';
import { listByFamily, findWorkout, workoutSeconds, LEVELS } from './workouts.js';
import { positionAt, bandOffset, heightPct, cadencePaths, rampSpm, TOLERANCE } from './guide.js';
import { rowerPose, WHEEL } from './figure.js';
import { Coach } from './coach.js';
import { createVoice } from './voice.js';
import { createMetronome } from './metronome.js';
import { HeartRateConnection } from './hr.js';
import {
  loadProfiles, saveProfiles, createProfile, activeProfile, findProfile, setActive, deleteProfile,
  recordTest, recordAdjust,
} from './profiles.js';
import { TEST_ID, shouldStopTest, analyzeTest } from './powertest.js';
import { blockWatts, powerScale, powerHeightPct, powerPaths, inPowerTarget, wattsRange, adjustReference } from './power.js';

const SAVE_KEY = 'seance_en_cours';
const PROG_KEY = 'seance_programme';
const AIDE_LISTE_VIDE = `Aucun appareil choisi. Si la liste était vide, vérifie :
• la localisation (GPS) de l'appareil est activée ;
• Chrome a l'autorisation « Appareils à proximité » et « Position »
  (Paramètres Android → Applications → Chrome → Autorisations) ;
• le rameur n'est pas déjà connecté à l'appli Merach, Kinomap ou un téléphone ;
• la console du rameur est allumée (donne quelques coups juste avant).
Toujours rien ? Touche « Diagnostic Bluetooth » : il montre TOUS les appareils proches.`;
const $ = (id) => document.getElementById(id);

const conn = new RowerConnection();
const hrConn = new HeartRateConnection();
let session = null;
let timer = null;
let wakeLock = null;
let live = {};            // dernières valeurs reçues, affichées même avant « Démarrer »
let previousScreen = 'screen-connect';
let selectedId = 'libre'; // séance choisie dans la liste
let guided = null;        // { workout, coach } pendant une séance guidée
let profiles = loadProfiles(localStorage);   // { activeId, list }
const voice = createVoice(localStorage);
const metro = createMetronome(localStorage);

// Cadence cible du moment pour le métronome (null = silence).
// Au changement de bloc, le tempo part de la cadence réelle du rameur (ou de la cible précédente)
// et rejoint la nouvelle cible en 10 s, pour pouvoir suivre les tics.
function targetSpm() {
  if (!guided || session?.state !== 'running') return null;
  const p = positionAt(guided.workout, session.activeSeconds);
  if (p.done) return null;
  if (guided.rampIndex !== p.index) {
    guided.rampIndex = p.index;
    const fresh = session.lastDataAt != null && Date.now() - session.lastDataAt < 5000;
    const measured = fresh ? session.current.strokeRate : 0;
    guided.rampFrom = p.index === 0 ? null : (measured > 0 ? measured : guided.workout.blocks[p.index - 1].spm);
  }
  return rampSpm(guided.rampFrom, p.block.spm, p.blockElapsed);
}

// ---------- utilitaires ----------

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}

function currentScreen() {
  return [...document.querySelectorAll('.screen')].find((s) => !s.hidden)?.id;
}

export function fmtTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function fmtPace(sec) {
  return sec > 0 && sec < 3600 ? fmtTime(sec) : '–';
}

function safeStorage(fn, fallback = null) {
  try { return fn(); } catch { return fallback; }
}

function save() {
  if (session) safeStorage(() => localStorage.setItem(SAVE_KEY, JSON.stringify(session)));
}

function clearSaved() {
  safeStorage(() => localStorage.removeItem(SAVE_KEY));
  safeStorage(() => localStorage.removeItem(PROG_KEY));
}

function loadSaved() {
  const raw = safeStorage(() => localStorage.getItem(SAVE_KEY));
  if (!raw) return null;
  try { return Session.fromJSON(JSON.parse(raw)); } catch { return null; }
}

async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch { /* refusé : l'écran pourra s'éteindre */ }
}

function releaseAwake() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

// ---------- affichage en direct ----------

function render() {
  const c = session ? session.current : { distance: 0, energy: 0, ...live };
  $('v-time').textContent = fmtTime(session ? session.activeSeconds : 0);
  $('v-distance').textContent = Math.round(c.distance || 0);
  $('v-pace').textContent = fmtPace(c.pace || 0);
  $('v-spm').textContent = Math.round(c.strokeRate || 0);
  $('v-power').textContent = Math.round(c.power || 0);
  $('v-energy').textContent = Math.round(c.energy || 0);
  if ((c.heartRate || 0) > 0) {
    $('tile-hr').hidden = false;
    $('v-hr').textContent = c.heartRate;
  }
  const state = session?.state ?? 'idle';
  $('picker').hidden = state !== 'idle';
  $('guide').hidden = !guided;
  $('screen-live').classList.toggle('guided', !!guided);
  if (guided) renderGuide(c.strokeRate || 0);
  else $('v-spm').className = 'value';
  $('btn-start').hidden = state !== 'idle';
  $('btn-pause').hidden = state === 'idle';
  $('btn-pause').textContent = state === 'paused' ? 'Reprendre' : 'Pause';
  $('btn-finish').hidden = state === 'idle';
}

// ---------- séances guidées ----------

function renderPicker() {
  const card = (id, title, meta, mini = '') => `<button class="wcard${id === selectedId ? ' sel' : ''}" data-id="${id}">
      <span class="wtitle">${title}</span><span class="wmeta">${meta}</span>${mini}</button>`;
  const profile = currentProfile();
  const ftp = profile?.ftp ?? null;
  let html = `<div class="cards">${card('libre', 'Séance libre', 'Sans programme : tu rames à ton rythme.')}`;
  if ((profile && !ftp) || selectedId === TEST_ID) {
    html += card(TEST_ID, 'Test de puissance', `Environ 15 min · molette 5 · une seule fois, pour avoir tes watts cibles.`);
  }
  html += '</div>';
  for (const f of listByFamily()) {
    if (!f.workouts.length) continue;
    html += `<div class="family"><h3>${f.label}</h3><div class="cards">`;
    for (const w of f.workouts) {
      const total = workoutSeconds(w);
      const range = wattsRange(w, ftp);
      const mini = `<span class="mini">${w.blocks.map((b) => `<span style="flex:${b.seconds} 1 0;height:${barHeight(b.spm)}%"></span>`).join('')}</span>`;
      html += card(w.id, `${w.name}<span class="lvl ${w.level}">${LEVELS[w.level]}</span>`,
        `${Math.round(total / 60)} min · molette ${w.knob}${range ? ` · ${range}` : ''} · ${w.description}`, mini);
    }
    html += '</div></div>';
  }
  $('picker-list').innerHTML = html;
}

function barHeight(spm) {
  return Math.round(35 + Math.min(Math.max((spm - 15) / 25, 0), 1) * 65);
}

$('picker-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.wcard');
  if (!btn) return;
  selectedId = btn.dataset.id;
  for (const b of document.querySelectorAll('.wcard')) b.classList.toggle('sel', b === btn);
  $('btn-start').textContent = selectedId === 'libre' ? 'Démarrer' : 'Démarrer la séance';
});

function startGuided(workout, startAt) {
  guided = {
    workout,
    coach: new Coach(workout, { speak: voice.speak, startAt }),
    history: workout.blocks.map(() => []),   // cadence seconde par seconde, par bloc
  };
  // Largeur de chaque bloc proportionnelle à sa durée.
  $('g-band').innerHTML = '<div class="track">' + workout.blocks.map((b) => {
    const h = heightPct(b.spm);
    return `<div class="col" style="flex:${b.seconds} 1 0"><div class="shape" style="height:${h}%"></div>`
      + `<svg viewBox="0 0 ${b.seconds} 100" preserveAspectRatio="none"><path class="ok"/><path class="ko"/></svg>`
      + `<div class="lbl" style="height:${h}%"><span class="big"></span><span class="spm">${b.spm} cps/min</span>`
      + `<small>molette ${b.knob}</small></div><div class="cursor"></div></div>`;
  }).join('') + '</div>';
  animateFigure();
}

// Secondes de séance visibles dans la bande (4 min sur téléphone, 8 sur grand écran).
function bandWindow(total) {
  const w = parseInt(getComputedStyle($('g-band')).getPropertyValue('--window'), 10) || 240;
  return Math.min(w, total);
}

// ---------- bonhomme qui rame au rythme du métronome ----------

function setLine(id, a, b) {
  const el = $(id);
  el.setAttribute('x1', a.x.toFixed(1)); el.setAttribute('y1', a.y.toFixed(1));
  el.setAttribute('x2', b.x.toFixed(1)); el.setAttribute('y2', b.y.toFixed(1));
}

function drawFigure(phase) {
  const p = rowerPose(phase);
  setLine('f-shin', p.foot, p.knee);
  setLine('f-thigh', p.knee, p.hip);
  setLine('f-torso', p.hip, p.shoulder);
  setLine('f-upper', p.shoulder, p.elbow);
  setLine('f-fore', p.elbow, p.hand);
  setLine('f-chain', WHEEL, p.hand);
  $('f-head').setAttribute('cx', p.head.x.toFixed(1));
  $('f-head').setAttribute('cy', p.head.y.toFixed(1));
  $('f-seat').setAttribute('x', (p.hip.x - 9).toFixed(1));
}

function animateFigure() {
  if (guided?.animating) return;
  guided.animating = true;
  const frame = () => {
    if (!guided) return;
    drawFigure(metro.phase() ?? 0);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Enregistre la cadence de la seconde écoulée dans le bloc en cours (appelé par le chrono).
function recordCadence(t, spm) {
  const p = positionAt(guided.workout, t);
  if (p.done || spm == null) return;
  guided.history[p.index].push({ x: p.blockElapsed, spm });
}

function renderGuide(spm) {
  const { workout, history } = guided;
  const t = session ? session.activeSeconds : 0;
  const p = positionAt(workout, t);
  const n = workout.blocks.length;
  $('g-left').textContent = fmtTime(Math.ceil(p.totalRemaining));
  $('g-now').textContent = `Bloc ${p.index + 1}/${n} · ${p.block.spm} cps/min · molette ${p.block.knob}`;
  $('g-next').textContent = p.next
    ? `Suivant : ${fmtTime(p.next.seconds)} à ${p.next.spm} cps/min · molette ${p.next.knob}`
    : 'Dernier bloc';
  const track = $('g-band').firstChild;
  const win = bandWindow(p.total);
  track.style.width = `${(100 * p.total) / win}%`;
  const offset = bandOffset(t, p.total, win);
  track.style.transform = `translateX(${(-100 * offset) / p.total}%)`;
  let start = 0;
  const running = session?.state === 'running';
  const inTarget = Math.abs(spm - p.block.spm) <= TOLERANCE;
  [...track.children].forEach((col, i) => {
    // Texte centré sur la partie visible du bloc (un bloc long dépasse de l'écran).
    const sec = workout.blocks[i].seconds;
    const lbl = col.querySelector('.lbl');
    lbl.style.left = `calc(3px + ${(100 * Math.max(0, offset - start)) / sec}%)`;
    lbl.style.right = `calc(3px + ${(100 * Math.max(0, start + sec - offset - win)) / sec}%)`;
    start += sec;
    col.classList.toggle('done', i < p.index);
    col.classList.toggle('now', i === p.index);
    // Bloc en cours : temps restant ; blocs à venir : leur durée.
    col.querySelector('.big').textContent = i === p.index ? fmtTime(Math.ceil(p.blockRemaining))
      : i > p.index ? fmtTime(workout.blocks[i].seconds) : '';
    if (i === p.index || i === p.index - 1) {
      const { ok, ko } = cadencePaths(history[i], workout.blocks[i].spm);
      col.querySelector('.ok').setAttribute('d', ok);
      col.querySelector('.ko').setAttribute('d', ko);
    }
    if (i === p.index) {
      const cur = col.querySelector('.cursor');
      cur.style.left = `calc(3px + (100% - 6px) * ${p.blockElapsed / p.block.seconds})`;
      cur.style.height = `${heightPct(spm)}%`;
      cur.className = 'cursor' + (inTarget ? ' ok' : '');
    }
  });
  $('v-spm').className = 'value' + (running && spm > 0 ? (inTarget ? ' in' : ' out') : '');
}

function renderVoiceButton() {
  $('btn-voice').hidden = !voice.available;
  $('btn-voice').textContent = voice.enabled ? '🔊' : '🔇';
  $('btn-metro').hidden = !metro.available;
  $('btn-metro').classList.toggle('off', !metro.enabled);
  $('btn-metro').setAttribute('aria-pressed', String(metro.enabled));
}

$('btn-metro').addEventListener('click', () => {
  metro.setEnabled(!metro.enabled);
  renderVoiceButton();
});

$('btn-voice').addEventListener('click', () => {
  voice.setEnabled(!voice.enabled);
  renderVoiceButton();
  if (voice.enabled) voice.speak('Voix activée', { urgent: true });
});

// ---------- fréquence cardiaque (montre) ----------

function renderHr() {
  const btn = $('btn-hr');
  const bpm = live.heartRate || 0;
  btn.classList.toggle('on', hrConn.wanted);
  btn.textContent = hrConn.wanted ? `❤ ${bpm > 0 ? bpm : '…'}` : '❤';
}

hrConn.onBpm = (bpm) => {
  live.heartRate = bpm;
  const now = Date.now();
  if (session && session.state !== 'finished') session.setHeartRate(bpm, now);
  renderHr();
  if (currentScreen() === 'screen-live') render();
};
hrConn.onStatus = () => renderHr();

$('btn-hr').addEventListener('click', async () => {
  if (hrConn.wanted) {
    if (confirm('Déconnecter la montre ?')) {
      hrConn.disconnect();
      live.heartRate = 0;
      renderHr();
    }
    return;
  }
  try {
    await hrConn.connect();
  } catch (e) {
    if (e.name === 'NotFoundError') {
      alert("Aucune montre choisie. Sur la montre, active « Diffuser pendant l'activité » "
        + '(Fréquence cardiaque au poignet) et lance une activité, puis réessaie.');
    } else {
      alert(`Connexion à la montre impossible : ${e.message}`);
    }
  }
  renderHr();
});

function setStatus(text) {
  const el = $('ble-status');
  el.textContent = text;
  el.className = 'pill ' + (text === 'connecté' ? 'ok' : text === 'déconnecté' ? 'bad' : '');
  $('lost-box').hidden = text === 'connecté' || !session || session.state === 'finished';
}

$('btn-reconnect').addEventListener('click', async () => {
  await conn.reconnect();
  if ($('ble-status').textContent === 'connecté') return;
  try {
    await conn.connect();   // l'appareil a changé ou n'est plus connu : nouvelle sélection
  } catch (e) {
    if (e.name !== 'NotFoundError') alert(`Connexion impossible : ${e.message}`);
  }
});

conn.onStatus = setStatus;
conn.onData = (raw) => {
  const data = { ...raw };
  if (hrConn.wanted) delete data.heartRate;   // le cœur vient de la montre
  Object.assign(live, data);
  session?.update(data, Date.now());
  if (currentScreen() === 'screen-live') render();
};

function startTimer() {
  clearInterval(timer);
  timer = setInterval(() => {
    const now = Date.now();
    session.tick(now);
    if (guided && session.state === 'running') {
      const t = session.activeSeconds;
      const fresh = session.lastDataAt != null && now - session.lastDataAt < 5000;
      guided.coach.update(t, fresh ? session.current.strokeRate : null);
      recordCadence(t, fresh ? session.current.strokeRate : null);
      if (positionAt(guided.workout, t).done) { finishSession(now); return; }
    }
    save();
    render();
  }, 1000);
}

// ---------- séance ----------

$('btn-connect').addEventListener('click', async () => {
  try {
    await conn.connect();
    show('screen-live');
    render();
  } catch (e) {
    $('diag-out').textContent = e.name === 'NotFoundError' ? AIDE_LISTE_VIDE : `Connexion impossible : ${e.message}`;
    $('diag-out').hidden = false;
  }
});

$('btn-start').addEventListener('click', () => {
  session = new Session();
  const now = Date.now();
  session.start(now);
  session.update(live, now);   // valeurs actuelles du rameur = point de départ
  const w = selectedId !== 'libre' ? findWorkout(selectedId) : null;
  if (w) {
    startGuided(w, -1);
    safeStorage(() => localStorage.setItem(PROG_KEY, w.id));
    guided.coach.update(0, null);   // annonce de départ, dans le geste de l'utilisateur
    metro.start(targetSpm);
  }
  keepAwake();
  startTimer();
  render();
});

$('btn-pause').addEventListener('click', () => {
  const now = Date.now();
  if (session.state === 'running') {
    session.pause(now);
    guided?.coach.pause();
    metro.stop();
  } else {
    session.resume(now);
    guided?.coach.resume();
    if (guided) metro.start(targetSpm);
    keepAwake();
  }
  save();
  render();
});

$('btn-finish').addEventListener('click', () => {
  if (!confirm('Terminer la séance ?')) return;
  finishSession(Date.now());
});

function finishSession(now) {
  clearInterval(timer);
  session.finish(now);
  save();
  releaseAwake();
  conn.disconnect();
  metro.stop();
  guided = null;
  showSummary();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && session?.state === 'running') keepAwake();
});

// ---------- séance non terminée retrouvée au chargement ----------

function offerResume(saved) {
  // Le temps passé page fermée ne compte pas : on bascule en pause.
  if (saved.state === 'running') saved.pause(saved.lastNow ?? saved.resumedAt);
  if (saved.state !== 'paused') return false;
  $('resume-info').textContent = `${Math.round(saved.current.distance)} m, ${fmtTime(saved.activeSeconds)}`;
  $('resume-box').hidden = false;
  $('btn-resume-saved').onclick = async () => {
    try {
      await conn.connect();
    } catch (e) {
      if (e.name !== 'NotFoundError') alert(`Connexion impossible : ${e.message}`);
      return;
    }
    session = saved;
    $('resume-box').hidden = true;
    const w = findWorkout(safeStorage(() => localStorage.getItem(PROG_KEY)));
    if (w) {
      startGuided(w, saved.activeSeconds);
      guided.coach.update(saved.activeSeconds, null);
      metro.start(targetSpm);
    }
    startTimer();
    show('screen-live');
    render();
  };
  $('btn-finish-saved').onclick = () => {
    session = saved;
    $('resume-box').hidden = true;
    finishSession(saved.lastNow ?? Date.now());
  };
  return true;
}

// ---------- résumé ----------

function showSummary() {
  const s = session.summary();
  $('s-time').textContent = fmtTime(s.seconds);
  $('s-distance').textContent = `${Math.round(s.distance)} m`;
  $('s-pace').textContent = `${fmtPace(s.avgPace)} /500 m`;
  $('s-power').textContent = `${s.avgPower} W`;
  $('s-spm').textContent = `${s.avgStrokeRate} cps/min`;
  $('s-energy').textContent = `${Math.round(s.energy)} kcal`;
  $('s-hr-row').hidden = s.maxHeartRate === 0;
  $('s-hr').textContent = `${s.maxHeartRate} bpm`;
  const direct = isConnected(localStorage);
  $('name-field').hidden = !direct;            // en import manuel, le nom se saisit sur Strava
  $('strava-msg').textContent = '';
  $('btn-strava').disabled = session.samples.length === 0;
  show('screen-summary');
}

function downloadTcx() {
  const url = URL.createObjectURL(new Blob([buildTcx(session)], { type: 'application/xml' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName() });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileName() {
  const d = new Date(session.startedAt);
  const p = (n) => String(n).padStart(2, '0');
  return `aviron-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.tcx`;
}

$('btn-download').addEventListener('click', downloadTcx);

const STRAVA_UPLOAD = 'https://www.strava.com/upload/select';

$('btn-strava').addEventListener('click', async () => {
  const btn = $('btn-strava');
  const msg = $('strava-msg');
  if (!isConnected(localStorage)) {
    // Import manuel gratuit : fichier téléchargé + page d'import Strava ouverte.
    downloadTcx();
    window.open(STRAVA_UPLOAD, '_blank', 'noopener');
    msg.innerHTML = `Fichier <strong>${fileName()}</strong> téléchargé. Sur la page Strava qui vient de s'ouvrir :
      <ol>
        <li>« Choisir des fichiers » → dossier <strong>Téléchargements</strong> → ce fichier ;</li>
        <li>type d'activité : <strong>Aviron</strong>, puis « Enregistrer et afficher ».</li>
        ${session.lastHrAt != null ? `<li>la montre a aussi envoyé sa séance sur Strava, sans distance ni watts :
          ouvre-la sur Strava → « … » → <strong>Supprimer</strong>. Elle reste dans Garmin Connect et compte
          toujours dans ton entraînement Garmin.</li>` : ''}
      </ol>
      Sur téléphone, si la page d'import ne s'affiche pas : menu ⋮ de Chrome → <strong>Version ordinateur</strong>.
      <a href="${STRAVA_UPLOAD}" target="_blank" rel="noopener">Rouvrir la page d'import</a>`;
    return;
  }
  btn.disabled = true;
  msg.textContent = 'Envoi en cours…';
  try {
    const name = $('activity-name').value.trim() || 'Aviron';
    const { activityId } = await uploadTcx(buildTcx(session), name, localStorage);
    msg.innerHTML = `Séance publiée ! <a href="https://www.strava.com/activities/${activityId}" target="_blank" rel="noopener">Voir sur Strava</a>`;
    clearSaved();
  } catch (e) {
    const reseau = e instanceof TypeError;
    msg.textContent = reseau
      ? 'Envoi impossible (réseau ou Strava refuse l\'envoi depuis la page). Télécharge le fichier et dépose-le sur strava.com/upload.'
      : `Échec : ${e.message}`;
    btn.disabled = false;
  }
});

$('btn-new').addEventListener('click', () => {
  clearSaved();
  session = null;
  live = {};
  guided = null;
  $('tile-hr').hidden = true;
  show('screen-connect');
});

// ---------- profils ----------

function currentProfile() {
  return activeProfile(profiles);
}

function setProfiles(data) {
  profiles = data;
  saveProfiles(localStorage, profiles);
  renderProfileButton();
  renderPicker();
}

function renderProfileButton() {
  const p = currentProfile();
  $('btn-profile').textContent = `👤 ${p ? p.name : 'Profil'}`;
}

const fmtDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function renderProfile() {
  const active = currentProfile();
  $('profile-list').innerHTML = profiles.list.map((p) => `<button data-id="${p.id}" class="${p.id === active?.id ? 'sel' : ''}">`
    + `<span></span><small>${p.ftp ? `${p.ftp} W` : 'pas encore testé'}</small></button>`).join('');
  [...$('profile-list').children].forEach((btn, i) => { btn.firstChild.textContent = profiles.list[i].name; });
  $('profile-detail').hidden = !active;
  if (!active) return;
  $('p-ref').textContent = active.ftp ? `Puissance de référence : ${active.ftp} W` : 'Pas encore testé';
  $('p-test').textContent = active.test
    ? `Test du ${fmtDate(active.test.date)} : meilleure minute ${active.test.bestMinuteWatts} W, ${active.test.steps} paliers.`
    : 'Fais le test de puissance pour avoir tes watts cibles.';
  $('p-history').innerHTML = active.history.slice(-5).reverse().map((h) => `<li>${fmtDate(h.date)} : `
    + (h.reason === 'test' ? `test, ${h.to} W` : `ajustement ${h.from} → ${h.to} W`) + '</li>').join('');
  $('btn-test').textContent = active.ftp ? 'Refaire le test' : 'Faire le test de puissance';
  $('btn-test').className = active.ftp ? 'big' : 'primary big';
  $('p-test-hint').hidden = !!active.ftp;
}

function openProfile() {
  if (currentScreen() !== 'screen-profile') previousScreen = currentScreen();
  $('profile-err').hidden = true;
  renderProfile();
  show('screen-profile');
}

function leaveProfile() {
  if (previousScreen === 'screen-summary' && session) showSummary();
  else show(previousScreen === 'screen-settings' || previousScreen === 'screen-profile' ? 'screen-connect' : previousScreen);
  if (currentScreen() === 'screen-live') render();
}

$('btn-profile').addEventListener('click', () => {
  if (session && session.state !== 'finished') return;   // pas de changement de rameur en pleine séance
  openProfile();
});

$('profile-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  setProfiles(setActive(profiles, btn.dataset.id));
  renderProfile();
});

$('btn-add-profile').addEventListener('click', () => {
  try {
    const { data } = createProfile(profiles, $('profile-name').value, Date.now());
    $('profile-name').value = '';
    $('profile-err').hidden = true;
    setProfiles(data);
  } catch (e) {
    $('profile-err').textContent = e.message;
    $('profile-err').hidden = false;
  }
  renderProfile();
});

$('profile-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-add-profile').click();
});

$('btn-delete-profile').addEventListener('click', () => {
  const p = currentProfile();
  if (!p || !confirm(`Supprimer le profil de ${p.name} et son test ?`)) return;
  setProfiles(deleteProfile(profiles, p.id));
  renderProfile();
});

$('btn-test').addEventListener('click', () => {
  selectedId = TEST_ID;
  renderPicker();
  leaveProfile();
});

$('btn-profile-back').addEventListener('click', leaveProfile);

// ---------- réglages Strava ----------

function redirectUri() {
  return location.origin + location.pathname;
}

function renderSettings() {
  $('client-id').value = safeStorage(() => localStorage.getItem('strava_client_id'), '') || '';
  $('client-secret').value = safeStorage(() => localStorage.getItem('strava_client_secret'), '') || '';
  $('callback-domain').textContent = location.hostname;
  const ok = isConnected(localStorage);
  $('strava-state').textContent = ok ? 'Strava connecté' : 'Strava non connecté';
  $('strava-state').className = 'pill ' + (ok ? 'ok' : '');
  $('btn-strava-forget').disabled = !ok;
  if (ok) $('direct-box').open = true;
}

$('btn-settings').addEventListener('click', () => {
  if (currentScreen() !== 'screen-settings') previousScreen = currentScreen();
  renderSettings();
  show('screen-settings');
});

$('btn-back').addEventListener('click', () => {
  if (previousScreen === 'screen-summary' && session) showSummary();
  else show(previousScreen);
});

$('btn-strava-connect').addEventListener('click', () => {
  const id = $('client-id').value.trim();
  const secret = $('client-secret').value.trim();
  if (!id || !secret) { alert('Renseigne le Client ID et le Client Secret.'); return; }
  localStorage.setItem('strava_client_id', id);
  localStorage.setItem('strava_client_secret', secret);
  save();
  location.href = authorizeUrl(id, redirectUri());
});

$('btn-strava-forget').addEventListener('click', () => {
  localStorage.removeItem('strava_tokens');
  renderSettings();
});

async function handleOAuthReturn() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return false;
  history.replaceState(null, '', redirectUri());
  renderSettings();
  show('screen-settings');
  if (params.has('error')) {
    $('strava-state').textContent = 'Connexion Strava refusée';
    return true;
  }
  if (!isConfigured(localStorage)) return true;
  try {
    await exchangeCode(params.get('code'), localStorage);
  } catch (e) {
    alert(e instanceof TypeError
      ? 'Strava refuse la connexion depuis cette page (réseau ou sécurité du navigateur).'
      : e.message);
  }
  renderSettings();
  return true;
}

// ---------- démarrage ----------

async function init() {
  renderHr();
  renderProfileButton();
  renderPicker();
  renderVoiceButton();
  if (/SamsungBrowser/i.test(navigator.userAgent)) {
    $('no-bluetooth').innerHTML = 'Tu utilises <strong>Samsung Internet</strong>, qui ne trouve pas bien les appareils '
      + 'Bluetooth. Ouvre cette page dans <strong>Chrome</strong> (et ajoute-la à l\'écran d\'accueil depuis Chrome).';
    $('no-bluetooth').hidden = false;
  }
  if (!bluetoothAvailable()) {
    $('no-bluetooth').hidden = false;
    $('btn-connect').disabled = true;
    $('btn-diagnose').hidden = true;
  }
  const oauth = await handleOAuthReturn();
  const saved = loadSaved();
  if (saved) {
    if (saved.state === 'finished') {
      session = saved;
      if (!oauth) showSummary();
      else previousScreen = 'screen-summary';
    } else {
      offerResume(saved);
    }
  } else if (!profiles.list.length && !oauth) {
    openProfile();   // premier lancement : « Qui rame ? »
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

$('btn-diagnose').addEventListener('click', async () => {
  const out = $('diag-out');
  try {
    const r = await diagnose();
    out.textContent = `${r.name}\n` + r.services
      .map((s) => `service ${s.service}\n${s.characteristics.map((c) => `  ${c}`).join('\n')}`).join('\n');
  } catch (e) {
    out.textContent = e.name === 'NotFoundError' ? AIDE_LISTE_VIDE : `Diagnostic : ${e.message}`;
  }
  out.hidden = false;
});

init();
