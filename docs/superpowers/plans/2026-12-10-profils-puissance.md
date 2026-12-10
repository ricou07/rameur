# Profils, test de puissance et séances ciblées — plan de programmation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** profils par téléphone, test de puissance par paliers, watts cibles par bloc, ajustement
automatique de la référence, bande de puissance au-dessus de la bande de cadence.

**Architecture:** quatre modules purs et testés (`power.js`, `powertest.js`, `profiles.js`, ajouts
à `workouts.js` / `coach.js`), puis le câblage dans `app.js` / `index.html` / `styles.css`. Le test
est une séance par blocs (`kind: 'test'`) comme les autres.

**Tech Stack:** modules ES sans build, `node --test tests/`, `localStorage`, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-10-profils-puissance-design.md`

## Global Constraints

- Tout en français (textes, voix, commentaires) ; pas de dépendance ; pas de serveur.
- `localStorage` toujours via try/catch (`safeStorage` dans app.js, `storage` injecté dans les modules).
- Clé des profils : `profils`. Nouvelles clés de séance : `seance_courbes`, `seance_profil`,
  `seance_bilan`, effacées par `clearSaved()`.
- Écran de séance sans défilement à 412 × 780 et 844 × 390.
- Une seule molette par séance (`workout.knob`), annoncée au départ ; plus de `knob` dans les blocs.
- Molette du test : 5. Échauffement 180 s. Paliers 60 s, 50 W puis +15 W, 40 au plus.
- Tolérance puissance ± 5 % ; arrêt du test < 95 % sur 15 s ; ajustement ±2 % maximum.
- Cache du service worker à passer en `rameur-v14`, avec les nouveaux fichiers dans sa liste.
- Commits terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Tests navigateur : entrée « rameur » ajoutée temporairement au `.claude/launch.json` de SimuFroid,
  puis `git restore` dans SimuFroid ; ne jamais la committer.

## Review Focus

- Rechargement de la page en plein test ou en pleine séance ciblée : le test reprend au bon palier,
  les courbes reviennent, l'ajustement vise le profil de départ.
- Pause pendant un palier : la reprise ne déclenche pas d'arrêt immédiat du test.
- Rameur qui n'envoie plus de données pendant un palier : pas d'arrêt du test, pas d'ajustement faussé.
- Profil supprimé (ou changé) pendant une séance en cours : la fin de séance ne plante pas.
- Prénom vide ou en double, `localStorage` illisible ou bloqué : l'appli reste utilisable.

---

### Task 1 : watts cibles, bande de puissance, pourcentages des séances

**Files:**
- Create: `js/power.js`, `tests/power.test.js`
- Modify: `js/workouts.js` (pourcentages, validation, `findWorkout`), `tests/workouts.test.js`

**Interfaces:**
- Produces (`js/power.js`) :
  - `POWER_TOLERANCE = 0.05`
  - `blockWatts(block, ftp) -> number|null` : `block.watts` s'il existe, sinon
    `Math.round(ftp * block.pct / 100)` si `ftp` et `block.pct`, sinon `null`.
  - `inPowerTarget(watts, target) -> boolean` : `|watts - target| <= 0.05 * target`.
  - `powerScale(ftp) -> number` : `ftp ? 1.5 * ftp : 400` (watts pour 100 % de hauteur).
  - `powerHeightPct(watts, scale) -> number` : borné 0–100.
  - `powerPaths(samples, target, scale) -> { ok, ko }` : même format que `cadencePaths`
    (`samples = [{ x, power }]`), vert si `inPowerTarget`, rouge sinon ; `target == null` → tout en `ko`.
  - `isForceBlock(w, block) -> boolean` : `w.knob >= 8 || block.spm <= 22`.
  - `wattsRange(w, ftp) -> string|null` : « 75–173 W » (min–max des blocs avec watts), `null` sans ftp.
- Produces (`js/workouts.js`) : chaque séance a `knob` (entier 1–10) ; les blocs deviennent
  `{ seconds, spm, pct }` ; `b(min, spm, pct)`.

- [ ] **Step 1 : tests** — `tests/power.test.js` :
  - `blockWatts({pct:110}, 150) === 165` ; `blockWatts({pct:110}, null) === null` ;
    `blockWatts({watts:80, pct:null}, 150) === 80`.
  - `inPowerTarget(142, 150)` vrai, `inPowerTarget(142, 135)` faux (au-delà de 141,75).
  - `powerHeightPct(225, 225) === 100`, `powerHeightPct(450, 225) === 100`, `powerHeightPct(0, 225) === 0`.
  - `powerPaths([{x:0,power:150},{x:1,power:100}], 150, 300)` →
    `ok === 'M0 100V50h1V100Z'`, `ko === 'M1 100V66.67h1V100Z'`.
  - `isForceBlock({knob:5}, {spm:20})` vrai, `({knob:5}, {spm:32})` faux, `({knob:8}, {spm:24})` vrai.
  - `wattsRange(findWorkout('fractionne-minute'), 150) === '75–165 W'`.
  - Dans `tests/workouts.test.js` : toutes les séances passent `validateWorkout` et chaque bloc a
    `pct` entier entre 30 et 150 ; un bloc sans `pct` est refusé.
- [ ] **Step 2 :** `node --test tests/` → les nouveaux tests échouent (module absent).
- [ ] **Step 3 : code.** Molette par séance : cardio et endurance 5, musculation 8. Pourcentages
  (`b(min, spm, pct)`) :
  - échauffements 22 coups → 55 ; retours au calme 20 → 50 ; récupérations 22 et 24 → 55 ;
  - pyramide-cadence : 25 → 75, 30 → 90, 35 → 115, le bloc de 3 min à 30 → 90 ;
  - fractionné : 32 → 110 ; long-régulier : 24 → 70 ; paliers : 24 → 75, 27 → 85 ;
  - force-lente : 6 × (2 min à 20 / 95, 1 min à 24 / 55) ;
  - `pyramide-resistance` devient `pyramide-force`, « Pyramide de force » : échauffement, puis
    blocs de 2 min à 20 coups à 80, 85, 90, 95, 100, 95, 90, 85, 80 % séparés de 30 s à 24 / 55,
    retour au calme ; description « 2 minutes à 20 coups de plus en plus fort, puis retour. ».
  - Descriptions qui citent la molette par bloc à réécrire (force-lente : « 6 fois 2 minutes lourdes à
    20 coups. »).
  - `validateWorkout` : `knob` de la séance entier 1–10 ; `pct` entier 30–150 obligatoire, sauf
    `kind === 'test'` (voir Task 2).
- [ ] **Step 4 :** `node --test tests/` → tout passe.
- [ ] **Step 5 :** commit `feat(puissance): watts cibles par bloc et pourcentages des séances`.

### Task 2 : le test par paliers

**Files:**
- Create: `js/powertest.js`, `tests/powertest.test.js`
- Modify: `js/workouts.js` (`findWorkout('test-puissance')`, validation `kind: 'test'`)

**Interfaces:**
- Consumes: `positionAt` (guide.js).
- Produces (`js/powertest.js`) :
  - `TEST_ID = 'test-puissance'`, `TEST_KNOB = 5`, `WARMUP = 180`, `START_WATTS = 50`,
    `STEP_WATTS = 15`, `STEP_SECONDS = 60`, `MAX_STEPS = 40`, `FTP_FACTOR = 0.75`.
  - `buildTestWorkout() -> Workout` : `{ id: TEST_ID, kind: 'test', name: 'Test de puissance',
    family: 'test', level: 'moyen', knob: 5, description, blocks }` ; bloc 0 = `{ seconds: 180,
    spm: null, watts: null, pct: null }`, puis 40 paliers `{ seconds: 60, spm: null,
    watts: 50 + 15 * i, pct: null }`.
  - `shouldStopTest(w, samples, t, since) -> boolean`. `samples = [{ t, power }]` en temps actif
    (secondes sans données absentes), `since` = temps actif de la dernière reprise (ou du départ).
    Vrai seulement si : bloc courant ≠ échauffement, `blockElapsed >= 15`, et parmi les échantillons
    avec `t > t_courant - 15`, `t >= since` et `t >= blockStart`, il y en a au moins 12, et leur
    moyenne est `< 0.95 * watts`.
  - `analyzeTest(w, samples, endT) -> TestResult|null` :
    `{ bestMinuteWatts, lastStepWatts, steps, avgSpm, knob: 5, ftp }`. `samples = [{ t, power, spm }]`.
    Meilleure moyenne sur 60 échantillons consécutifs (`t` qui se suivent de 1 en 1) avec
    `t >= 180` ; `steps` = paliers dont la fin `<= endT` ; `null` si `steps < 2` ou aucune fenêtre
    de 60 s ; `ftp = Math.round(0.75 * bestMinuteWatts)` ; `lastStepWatts` = watts du dernier palier
    complet ; `avgSpm` = moyenne arrondie des `spm` après 180 s.
- `findWorkout(TEST_ID)` renvoie `buildTestWorkout()` ; `validateWorkout` accepte `spm: null` et
  `pct: null` seulement pour `kind: 'test'`. Le test n'apparaît pas dans `listByFamily()`.

- [ ] **Step 1 : tests** — `tests/powertest.test.js` (aide : `ramp(from, to, f)` qui fabrique des
  échantillons `{ t, power: f(t), spm: 26 }` pour chaque seconde) :
  - `buildTestWorkout()` : 41 blocs, bloc 3 → `watts === 80`, total 2580 s, `validateWorkout` vide.
  - `shouldStopTest` : à t = 170 (échauffement) → faux même à 0 W ; palier 1 (50 W, de 180 à
    240 s), t = 200 (`blockElapsed` 20), 15 échantillons à 40 W → vrai ; à 48 W → faux ; t = 190
    (10 s de palier) → faux ; 15 échantillons à 40 W mais `since = 195` (reprise) → faux
    (moins de 12 échantillons) ; seulement 8 échantillons sur 15 (liaison perdue) → faux.
  - `analyzeTest` : puissance = cible du palier de 180 à 480 s puis arrêt à 480 (5 paliers complets,
    dernier à 110 W) → `steps === 5`, `lastStepWatts === 110`, `bestMinuteWatts === 110`,
    `ftp === 83`, `avgSpm === 26` ; arrêt à 280 → `null` ; un trou de 5 s dans chaque minute →
    `null` (aucune fenêtre de 60 s consécutives).
- [ ] **Step 2 :** tests qui échouent.
- [ ] **Step 3 :** code.
- [ ] **Step 4 :** `node --test tests/` → tout passe.
- [ ] **Step 5 :** commit `feat(test): test de puissance par paliers et son analyse`.

### Task 3 : ajustement automatique de la référence

**Files:**
- Modify: `js/power.js`, `tests/power.test.js`

**Interfaces:**
- Consumes: `blockWatts`, `isForceBlock` (Task 1).
- Produces: `adjustReference(w, ftp, history, endT) -> number|null` (nouvelle référence, ou `null`
  si pas de changement). `history[i] = [{ x, power }]` par bloc. Blocs retenus : `pct >= 95`, non
  `isForceBlock`, fin du bloc `<= endT`, au moins un échantillon. Rapport = moyenne des `power` / cible.
  Aucun bloc → `null`. Moyenne des rapports `>= 1.02` et chaque rapport `>= 0.97` →
  `Math.round(ftp * 1.02)`. Moyenne `< 0.93` → `Math.round(ftp * 0.98)`. Sinon `null`.
  `w.kind === 'test'` → `null`.

- [ ] **Step 1 : tests** (fractionné-minute, ftp 150, cible des blocs durs 165) :
  - tous les blocs à 32 coups tenus à 172 W → `153` ;
  - un bloc à 158 W, les autres à 175 → `null` (un rapport < 0,97) ;
  - tous à 150 W → `147` ; tous à 160 W → `null` ;
  - séance arrêtée à 400 s (aucun bloc dur fini) → `null` ;
  - force-lente, tous les blocs lourds à 0 W → `null` (blocs de force exclus) ;
  - long-régulier → `null` (aucun bloc ≥ 95 %).
- [ ] **Step 2 :** échec. **Step 3 :** code. **Step 4 :** tout passe.
- [ ] **Step 5 :** commit `feat(puissance): ajustement automatique de la référence`.

### Task 4 : profils

**Files:**
- Create: `js/profiles.js`, `tests/profiles.test.js`

**Interfaces:**
- Produces (toutes pures sauf load/save, qui reçoivent `storage`) :
  - `loadProfiles(storage) -> { activeId, list }` (vide `{ activeId: null, list: [] }` si absent,
    illisible ou exception) ; `saveProfiles(storage, data)` (avale les exceptions).
  - `createProfile(data, name, now) -> { data, profile }` : nom nettoyé (`trim`, 30 caractères
    max) ; nom vide → exception `Error('Prénom manquant')` ; nom déjà pris (sans tenir compte de la
    casse) → `Error('Ce prénom existe déjà')` ; `id = 'p' + now` ; devient actif.
  - `activeProfile(data) -> Profil|null` ; `findProfile(data, id) -> Profil|null`.
  - `setActive(data, id) -> data` ; `deleteProfile(data, id) -> data` (actif → premier restant ou `null`).
  - `recordTest(data, id, result, date) -> data` : `test = { date, ...result }`, `ftp = result.ftp`,
    `history.push({ date, from: ancienFtp, to: result.ftp, reason: 'test' })`.
  - `recordAdjust(data, id, to, date) -> data` : `history.push({ ..., reason: 'ajustement' })`.
  - Toutes renvoient un nouvel objet (pas de mutation de l'entrée) ; id inconnu → `data` inchangé.

- [ ] **Step 1 : tests** : création puis rechargement via un faux `storage` (Map) ; prénom vide et
  doublon « Léa » / « léa » refusés ; suppression du profil actif ; `recordTest` puis `recordAdjust`
  remplissent `history` (2 entrées, `from` null puis 142) ; `loadProfiles` sur JSON corrompu et sur
  `getItem` qui lève → vide ; id inconnu ne change rien.
- [ ] **Step 2 :** échec. **Step 3 :** code. **Step 4 :** tout passe.
- [ ] **Step 5 :** commit `feat(profils): profils enregistrés sur le téléphone`.

### Task 5 : le coach parle en watts et guide le test

**Files:**
- Modify: `js/coach.js`, `tests/coach.test.js`

**Interfaces:**
- Consumes: `blockWatts` (Task 1).
- `new Coach(workout, { speak, random, startAt, ftp = null })`.
- `update(t, strokeRate, power = null)` (les appels actuels à 2 arguments restent valides).
- `resume()` vide aussi les fenêtres de mesure.
- Molette : dite une seule fois, pendant la préparation (Task 7) par la nouvelle méthode
  `prepare()` → `${name}, ${min} minutes. Règle la molette sur ${knob} et installe-toi.` (urgent).
  Départ : `C'est parti ! ` + phrase du bloc 0. `blockPhrase` et « soon » ne parlent plus de molette.
- `blockPhrase(i)` : séance normale avec watts → ajoute `, ${watts} watts` après la cadence. Test :
  bloc 0 → « Échauffement 3 minutes, rame à ton aise » ; palier i → `Palier ${i} : ${watts} watts`.
- Test : `prepare()` → « Test de puissance. Règle la molette sur 5 et installe-toi. » ; départ
  « C'est parti ! » + phrase du bloc 0 ; « soon » →
  `Dans 10 secondes : ${watts} watts` ; pas de « half », « lastMinute », ni rappels de cadence ou
  de puissance. Nouvelle méthode `testEnd()` → « Test terminé, bravo ! » (urgent).
- Rappel de puissance (séances non test, `ftp` connu) : mêmes règles de temps que la cadence
  (après 20 s de bloc, fenêtre 15 s, un rappel toutes les 30 s pour cadence **et** puissance
  ensemble) ; puissance vérifiée d'abord : moyenne `< 0.95 × cible` →
  `Pousse plus fort, vise ${cible} watts` ; `> 1.10 × cible` → `Garde de la réserve, vise ${cible} watts`.

- [ ] **Step 1 : tests** : annonce d'un bloc avec watts (ftp 150, fractionné, bloc 2 → contient
  « 165 watts ») ; sans ftp, phrase inchangée (test existant) ; rappel « Pousse plus fort, vise 165
  watts » à 140 W en cadence correcte, et pas de rappel de cadence dans les 30 s qui suivent ;
  test : annonce « Palier 3 : 80 watts » à t = 300, aucun « Mi-séance », aucun rappel à 0 W ;
  `prepare()` contient « Règle la molette sur 5 » et aucune autre annonce ne contient « molette »
  (adapter les anciens tests qui l'attendaient aux changements de bloc).
- [ ] **Step 2 :** échec. **Step 3 :** code. **Step 4 :** tout passe (anciens tests compris).
- [ ] **Step 5 :** commit `feat(coach): watts cibles annoncés et rappels de puissance`.

### Task 6 : écran Profil et premier lancement

**Files:**
- Modify: `index.html`, `js/app.js`, `styles.css`

**Interfaces:**
- Consumes: Task 4 (`loadProfiles`, `saveProfiles`, `createProfile`, `setActive`, `deleteProfile`,
  `activeProfile`), `TEST_ID`, `wattsRange`.
- Produces dans `app.js` : `let profiles` (chargé à l'init), `function currentProfile()`,
  `function renderProfileButton()`.

- [ ] **Step 1 :** en-tête : bouton `#btn-profile` (« 👤 Prénom », ou « 👤 Profil » sans profil),
  avant `#btn-hr`, qui ouvre `#screen-profile` (comme les réglages, retour à l'écran précédent).
- [ ] **Step 2 :** `#screen-profile` : titre « Qui rame ? » ; liste des profils (boutons, l'actif en
  surbrillance, sa référence « 142 W » ou « pas encore testé ») ; champ prénom + « Ajouter » (message
  d'erreur sous le champ) ; pour le profil actif : date du test, historique (5 derniers changements),
  bouton « Faire le test » (« Refaire le test » s'il est déjà testé, style discret), « Supprimer ce
  profil » (avec `confirm`) ; bouton « Ramer » qui retourne à l'écran précédent.
- [ ] **Step 3 :** au lancement, aucun profil et aucune séance à reprendre → ouvrir `#screen-profile`.
  Après création d'un profil non testé → afficher sous le champ « Fais le test de puissance pour
  avoir tes watts cibles » avec le bouton « Faire le test ».
- [ ] **Step 4 :** « Faire le test » : `selectedId = TEST_ID`, retour à l'écran de connexion (ou de
  séance si connecté), le choix du programme montre une carte « Test de puissance » sélectionnée.
- [ ] **Step 5 :** liste des séances : profil testé → `wattsRange` ajouté à la ligne d'infos de
  chaque carte ; carte « Test de puissance » en tête quand le profil actif n'est pas testé.
- [ ] **Step 6 : vérif navigateur** (412 × 780) : création « Léa », doublon refusé, deuxième profil,
  changement d'actif, suppression ; rechargement → profils toujours là.
- [ ] **Step 7 :** commit `feat(profils): écran Qui rame ? et choix du profil`.

### Task 7 : séance ciblée et test à l'écran

**Files:**
- Modify: `index.html`, `js/app.js`, `styles.css`

**Interfaces:**
- Consumes: Tasks 1, 2, 5 (`blockWatts`, `powerScale`, `powerHeightPct`, `powerPaths`,
  `inPowerTarget`, `shouldStopTest`, `Coach` avec `ftp`, `coach.testEnd()`).
- `guided` gagne : `ftp` (référence au départ, `null` si pas de profil testé), `profileId`,
  `since` (temps actif de la dernière reprise), et `history[i] = [{ x, spm, power }]`.

- [ ] **Step 1 :** `<div id="g-pband" class="band power" hidden>` au-dessus de `#g-band`. Factoriser
  le rendu de bande de `renderGuide` en `renderBand(el, opts)` utilisé par les deux bandes (même
  fenêtre, même décalage, donc même trait de position). Bande de puissance : hauteur = `blockWatts` /
  `powerScale`, texte = « 165 W » + temps en gros, courbe `powerPaths`, curseur à la hauteur des
  watts du moment, vert si `inPowerTarget`. Bloc sans watts (échauffement du test) : hauteur 20 %,
  texte « Échauffement ».
- [ ] **Step 2 :** affichage : profil testé → deux bandes, la bande de cadence plus basse (régler les
  hauteurs pour 412 × 780 et 844 × 390) ; test → bande de puissance seule (pas de bande de cadence)
  avec échelle `powerScale(null)` ; sans profil testé → bande de cadence seule comme aujourd'hui.
  `#g-now` / `#g-next` : plus de molette, ajoutent « · 165 W » ; en test : « Palier 3 · 80 W ».
  La molette de la séance s'affiche une fois, sous le temps restant (« molette 5 »), et sur la carte
  de la séance ; plus de « molette N » dans les blocs de la bande ni dans la mini-barre des cartes.
- [ ] **Step 3 :** `recordCadence` devient `recordSample(t, spm, power)` (rien d'enregistré si pas
  de données fraîches) ; le chrono passe `power` au coach ; case Watts colorée (`in` / `out`) quand le
  bloc a une cible ; `targetSpm()` renvoie `null` si `block.spm` est `null` (métronome muet).
- [ ] **Step 4 :** test : à chaque seconde, `shouldStopTest(workout, samples, t, guided.since)` (les
  échantillons viennent de `history` avec `t = blockStart + x`) → `coach.testEnd()` puis
  `finishSession`. `guided.since` mis à jour au départ et à chaque reprise ; `coach.resume()` déjà
  appelé.
- [ ] **Step 5 :** sauvegarde : à chaque `save()`, `seance_courbes` = `history` et `seance_profil` =
  `{ profileId, ftp }` (écrit au départ) ; à la reprise après rechargement, `startGuided` les relit
  (absents ou illisibles → courbes vides, ftp du profil actif).
- [ ] **Step 6 : préparation.** Toucher une carte de séance guidée (ou « Faire le test ») ne lance
  rien : `startGuided(workout, -1)` affiche bandes et bonhomme à t = 0 (`session` reste `null`),
  `coach.prepare()` est dit, et `#g-ready` (calque par-dessus `#guide`, fond semi-transparent) montre
  « Règle la molette sur N et installe-toi », un gros bouton `#btn-go` « Démarrer » et un lien
  `#btn-change` « Changer de séance » (remet `guided = null`, réaffiche la liste). Les boutons
  « Démarrer la séance » / « Pause » / « Terminer » sont cachés pendant la préparation. `#btn-go` fait
  ce que fait aujourd'hui `#btn-start` pour une séance guidée (session, chrono, `coach.update(0)`,
  métronome) puis cache `#g-ready`. Séance libre : « Démarrer » comme aujourd'hui. Rechargement
  pendant la préparation : rien à reprendre (retour à la liste).
- [ ] **Step 7 : vérif navigateur** avec le faux rameur (puissance réglable par une variable de la
  page) : séance ciblée avec profil testé à 150 W → deux bandes, courbe verte puis rouge, voix ;
  test → palier qui monte, arrêt quand la puissance reste basse ; rechargement en plein test →
  reprise au bon palier avec les courbes ; tout tient à 412 × 780 et 844 × 390.
- [ ] **Step 8 :** commit `feat(seances): bande de puissance, préparation avant départ, test guidé`.

### Task 8 : résultat en fin de séance, publication

**Files:**
- Modify: `js/app.js`, `index.html`, `sw.js`, `README.md`

**Interfaces:**
- Consumes: `analyzeTest`, `adjustReference`, `recordTest`, `recordAdjust`, `findProfile`.

- [ ] **Step 1 :** dans `finishSession`, avant `guided = null` : test → `analyzeTest(workout,
  samples, t)` → `recordTest` sur `guided.profileId` (si le profil existe encore) ; séance normale
  avec `guided.ftp`, `activeSeconds >= 600` → `adjustReference` → `recordAdjust`. Le bilan
  (`{ kind: 'test' | 'ajustement' | 'incomplet' | 'stable', from, to }`) va dans `seance_bilan`.
- [ ] **Step 2 :** écran de fin : ligne `#s-ref` sous le tableau : « Ta puissance de référence :
  142 W », « Ta référence passe de 150 à 153 W », « Test incomplet : refais-le quand tu veux » ou
  « Référence inchangée : 150 W » ; cachée sans bilan. Relu depuis `seance_bilan` après rechargement.
- [ ] **Step 3 :** `sw.js` : cache `rameur-v14`, ajouter `js/power.js`, `js/powertest.js`,
  `js/profiles.js`. `README.md` : section « Profils et test de puissance ».
- [ ] **Step 4 :** `node --test tests/` → tout passe ; vérif navigateur du bilan (test et ajustement),
  au format portrait.
- [ ] **Step 5 :** `git restore .claude/launch.json` dans SimuFroid ; commit
  `feat(profils): résultat du test et ajustement en fin de séance` ; `git push origin main`.
