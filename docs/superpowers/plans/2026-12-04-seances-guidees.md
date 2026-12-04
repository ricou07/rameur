# Séances guidées avec voix — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter des séances guidées (blocs cadence + molette) avec écran en bandes et voix française.

**Architecture:** Données des séances dans `js/workouts.js` ; logique pure et testée dans `js/guide.js`
(position et événements selon le temps actif) et `js/coach.js` (choix des phrases, appelle un `speak`
injecté) ; `js/voice.js` enveloppe `speechSynthesis` ; `app.js` branche le tout sur le chrono existant.

**Tech Stack:** JS modules sans build, `node --test`, Web Speech API.

**Spec:** `docs/superpowers/specs/2026-12-04-seances-guidees-design.md`

## Global Constraints

- Molette 1–10, cadence 10–50, niveaux `facile | moyen | dur`, familles `cardio | endurance | muscu`.
- Ajouter une séance = ajouter une entrée à `WORKOUTS`, rien d'autre ; aucune limite de durée.
- Temps du programme = `session.activeSeconds` (la pause gèle tout).
- Encouragement ≤ 1 / 60 s, jamais à moins de 15 s d'un changement de bloc ; rappel de cadence si
  moyenne 15 s à > 3 coups de la cible, après 20 s de bloc, ≤ 1 / 30 s.
- « Séance libre » par défaut ; séance libre inchangée ; TCX et Strava inchangés.

## Review Focus

- Bloc plus court que 10 s ou 20 s : pas d'annonce « dans 10 secondes » qui chevauche l'annonce du bloc → test dans Task 2.
- Gros saut de temps (onglet en veille, reprise) : un seul lot d'événements, pas de rafale de phrases → test dans Task 3 (seule la dernière annonce de bloc est dite).
- Aucune donnée du rameur (liaison perdue) : pas de rappel de cadence → test dans Task 3.
- Rechargement en pleine séance guidée : la reprise retrouve la séance et ne rejoue pas les annonces passées → Task 4 (coach créé avec `startAt = activeSeconds`).
- Séance invalide ajoutée plus tard : le test de validation la refuse → Task 1.

---

### Task 1: Les séances

**Files:** Create `js/workouts.js`, Test `tests/workouts.test.js`

**Interfaces — Produces:**
- `WORKOUTS: Array<{id, name, family, level, description, blocks: Array<{seconds, spm, knob}>}>`
- `FAMILIES = {cardio:'Cardio', endurance:'Endurance', muscu:'Musculation'}`, `LEVELS = {facile:'Facile', moyen:'Moyen', dur:'Dur'}`
- `workoutSeconds(w) -> number`, `findWorkout(id) -> workout|undefined`, `validateWorkout(w) -> string[]` (vide si valide),
  `listByFamily() -> Array<{family, label, workouts}>` (ordre des familles ci-dessus, tri niveau puis durée).
- Aide interne `rep(n, blocks)` pour répéter des blocs.

- [ ] Tests : chaque séance de `WORKOUTS` → `validateWorkout` vide ; ids uniques ; durées attendues
  (pyramide-cadence 1500, fractionne-minute 1440, long-regulier 1800, paliers-endurance 1560,
  force-lente 1560, pyramide-resistance 1740) ; `validateWorkout` refuse knob 11, spm 5, seconds 0,
  blocs vides, famille inconnue ; `listByFamily()[0].family === 'cardio'` et tri par niveau.
- [ ] Vérifier l'échec, écrire le module avec les 6 séances du tableau du spec, vérifier le succès, commit.

### Task 2: Position et événements

**Files:** Create `js/guide.js`, Test `tests/guide.test.js`

**Interfaces — Consumes:** `workoutSeconds`. **Produces:**
- `positionAt(w, t) -> {index, block, next, blockStart, blockElapsed, blockRemaining, total, totalRemaining, done}`
  (t borné à [0,total] ; `done = t >= total` ; `next` = null sur le dernier bloc).
- `eventsBetween(w, t0, t1) -> Array<{type, at, index?}>` triés par `at`, un événement à l'instant `e`
  sort si `t0 < e <= t1`. Types : `start` (at 0), `soon` (at début bloc i − 10, i ≥ 1, seulement si le
  bloc i−1 dure ≥ 20 s), `block` (at début bloc i, i ≥ 1), `half` (total/2), `lastMinute` (total − 60,
  si total ≥ 180), `end` (total).

- [ ] Tests sur une séance de 3 blocs [60,30,15] : position à 0, 70, 105, 200 ; `eventsBetween(w,-1,0)` = start ;
  `soon` pour bloc 1 à 50, pas de `soon` pour bloc 2 (bloc 1 = 30 s ≥ 20 → oui à 80) puis cas bloc de 15 s
  suivi : pas de soon ; `end` à 105 ; aucun doublon sur intervalles successifs.
- [ ] Échec → code → succès → commit.

### Task 3: Le coach

**Files:** Create `js/coach.js`, Test `tests/coach.test.js`

**Interfaces — Consumes:** `positionAt`, `eventsBetween`. **Produces:**
- `new Coach(workout, {speak, random = Math.random, startAt = -1})` ; `speak(text, {urgent})`.
- `coach.update(t, strokeRate|null)` : traite `eventsBetween(last, t)`; pour un lot contenant plusieurs
  `block`, ne dit que le dernier ; `start`, `block`, `end` sont `urgent: true`.
- `coach.pause()` → « Pause », `coach.resume()` → « On repart ».
- Phrases : start « C'est parti : {nom}, {min} minutes. » + annonce du bloc 0 ; block « Bloc {i+1} sur {n} :
  {durée}, {spm} coups par minute » + « , molette sur {k} » si k change (toujours au bloc 0) ;
  soon « Dans 10 secondes : {spm} coups, molette sur {k} » ; half « Mi-séance, continue comme ça ! » ;
  lastMinute « Dernière minute, donne tout ! » ; end « Séance terminée, bravo ! ».
  Durée parlée : « 2 minutes », « 1 minute 30 », « 45 secondes ».
- `ENCOURAGEMENTS` : ~15 phrases, tirage sans répéter la précédente.

- [ ] Tests (speak espion) : start dit le nom et « molette sur 4 » ; changement de bloc à molette identique
  ne redit pas la molette ; saut 0→200 ne dit qu'une annonce de bloc ; encouragement à ~60 s mais pas si
  `blockRemaining < 15` ni `blockElapsed < 15` ; cadence 22 pour cible 30 pendant 15 s après 20 s de bloc →
  « plus vite », pas de second rappel avant 30 s ; `strokeRate null` → aucun rappel et vide la fenêtre ;
  cadence 35 pour 30 → « Relâche ».
- [ ] Échec → code → succès → commit.

### Task 4: Voix, écran, branchement

**Files:** Create `js/voice.js` ; Modify `index.html`, `styles.css`, `js/app.js`, `sw.js` (cache `rameur-v2` + nouveaux fichiers), `README.md`.

**Interfaces — Produces:** `createVoice(storage) -> {speak(text,{urgent}), enabled, setEnabled(b)}` (clé `voix`, fr-FR, `urgent` → `cancel()` avant).

- [ ] `index.html` : bouton `#btn-voice` dans l'en-tête ; dans `#screen-live`, `#picker` (cartes générées) visible
  au repos ; `#guide` (temps restant `#g-left`, `#g-now`, `#g-next`, bande `#g-band` + curseur) caché hors séance guidée.
- [ ] `app.js` : `selectedId = 'libre'` ; au Démarrer, si séance → `coach = new Coach(w, {speak})`, sauvegarde
  `localStorage['seance_programme']=id` ; tick → `coach.update(t, données fraîches ? strokeRate : null)`,
  rendu guide, fin auto par `finishSession` quand `done` ; pause/reprise → coach ; reprise après rechargement :
  `new Coach(w, {speak, startAt: activeSeconds})` ; « Nouvelle séance » et fin → efface la clé ; cadence
  colorée `.in`/`.out`.
- [ ] `styles.css` : bande flex (largeur ∝ secondes, hauteur ∝ spm), `.done`, `.now`, curseur, cartes du picker.
- [ ] Vérif navigateur (preview « rameur » via serve.js) : picker, séance guidée simulée via faux `conn.onData`,
  bande et voix (`speechSynthesis` appelé), console sans erreur ; `npm test` vert ; commit et push.
