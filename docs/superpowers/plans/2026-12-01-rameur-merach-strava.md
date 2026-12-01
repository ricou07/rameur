# Rameur Merach → Strava — plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Page web installable qui lit le rameur Merach MR-R11 en Bluetooth (FTMS), affiche la séance en direct et l'envoie sur Strava.

**Architecture:** Modules ES purs (décodage FTMS, séance, TCX, Strava) testés avec `node --test` ; une couche navigateur fine (Web Bluetooth, Wake Lock, DOM) les relie. Aucun build : les fichiers sont servis tels quels par GitHub Pages.

**Tech Stack:** HTML, CSS, JavaScript (modules ES), Web Bluetooth, Screen Wake Lock, localStorage, manifeste PWA + service worker, Node ≥ 18 pour les tests (`node:test`, `node:assert`).

**Spec:** `docs/superpowers/specs/2026-12-01-rameur-merach-strava-design.md`

## Global Constraints

- Aucun secret Strava (client_secret, jetons) dans le code ; uniquement dans `localStorage`.
- Aucun outil de build, aucune dépendance npm à l'exécution.
- Cibles : Chrome Android, Chrome/Edge Windows. Page servie en HTTPS (GitHub Pages) ou `localhost`.
- Service FTMS `0x1826`, caractéristique Rower Data `0x2AD1`.
- Envoi Strava : `POST https://www.strava.com/api/v3/uploads`, `data_type=tcx`, `activity_type=rowing`.
- Interface en français.

## Review Focus

1. Paquets FTMS partiels (bit 0 « More Data » à 1, champs absents) : les valeurs absentes gardent la dernière valeur connue, sans NaN ni plantage. → test dans Task 1.
2. Rameur qui remet sa distance à 0 ou se déconnecte en cours de séance : la distance cumulée de la séance ne recule jamais. → test dans Task 2.
3. Pause longue : le temps de pause n'est compté ni dans la durée ni dans le TCX. → test dans Task 2.
4. Jeton Strava expiré au moment de l'envoi : rafraîchi automatiquement avant l'upload. → test dans Task 4.
5. Rechargement de page en pleine séance : la séance est retrouvée et reprenable. → test dans Task 2 (sérialisation) + vérification manuelle Task 6.

---

## Structure des fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Écrans : connexion, séance, résumé, réglages |
| `styles.css` | Tuiles grand format, thème sombre |
| `js/ftms.js` | Décodage d'un paquet Rower Data |
| `js/session.js` | Enregistrement seconde par seconde, pause, résumé, (dé)sérialisation |
| `js/tcx.js` | Génération du fichier TCX |
| `js/strava.js` | OAuth, rafraîchissement du jeton, upload, suivi du statut |
| `js/ble.js` | Connexion Web Bluetooth, reconnexion, diagnostic |
| `js/app.js` | Liaison UI ↔ modules, Wake Lock, sauvegarde |
| `manifest.webmanifest`, `sw.js`, `icon.svg` | Installation PWA |
| `tests/*.test.js` | Tests `node --test` des modules purs |
| `package.json` | `{"type":"module","scripts":{"test":"node --test tests/"}}` |

---

### Task 1: Décodage FTMS

**Files:** Create `package.json`, `js/ftms.js`, `tests/ftms.test.js`

**Interfaces:**
- Produces: `parseRowerData(view: DataView) -> RowerData` où
  `RowerData = { strokeRate?, strokeCount?, distance?, pace?, power?, energy?, heartRate?, elapsed? }`
  (spm, coups, m, s/500 m, W, kcal, bpm, s). Clés absentes si le champ n'est pas dans le paquet.

Format (FTMS §4.8, little-endian), dans cet ordre selon les bits de `flags` (uint16) :
bit0=0 → strokeRate uint8 ×0.5 + strokeCount uint16 ; bit1 avgStrokeRate uint8 (ignoré) ;
bit2 distance uint24 ; bit3 pace uint16 ; bit4 avgPace uint16 (ignoré) ; bit5 power sint16 ;
bit6 avgPower sint16 (ignoré) ; bit7 resistance sint16 (ignoré) ; bit8 energy total uint16 +
perHour uint16 + perMinute uint8 ; bit9 heartRate uint8 ; bit10 MET uint8 (ignoré) ;
bit11 elapsed uint16 ; bit12 remaining uint16 (ignoré).

- [ ] **Step 1: Tests**

```js
const full = new Uint8Array([0x2C,0x0B, 0x30, 0x0A,0x00, 0xC8,0x00,0x00, 0x78,0x00,
  0x96,0x00, 0x0C,0x00,0x00,0x00,0x00, 0x8C, 0x3C,0x00]);
test('paquet complet', () => assert.deepEqual(parseRowerData(new DataView(full.buffer)),
  { strokeRate:24, strokeCount:10, distance:200, pace:120, power:150, energy:12, heartRate:140, elapsed:60 }));
test('More Data à 1 : pas de cadence', () => {
  const p = new Uint8Array([0x05,0x00, 0x64,0x00,0x00]); // bit0 + bit2, distance 100
  assert.deepEqual(parseRowerData(new DataView(p.buffer)), { distance:100 });
});
test('champs ignorés bien sautés', () => {
  const p = new Uint8Array([0x22,0x00, 0x30, 0x01,0x00, 0x2C, 0x50,0x00]); // bit1 + bit5
  assert.deepEqual(parseRowerData(new DataView(p.buffer)), { strokeRate:24, strokeCount:1, power:80 });
});
```

- [ ] **Step 2:** `npm test` → FAIL (module absent)
- [ ] **Step 3:** Implémenter `parseRowerData` avec un curseur d'offset.
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat: décodage FTMS Rower Data`

### Task 2: Séance

**Files:** Create `js/session.js`, `tests/session.test.js`

**Interfaces:**
- Consumes: `RowerData` (Task 1)
- Produces: `class Session` :
  - `constructor()` ; `start(nowMs)`, `pause(nowMs)`, `resume(nowMs)`, `finish(nowMs)`
  - `update(data: RowerData, nowMs)` — fusionne avec la dernière valeur connue
  - `tick(nowMs)` — ajoute au plus un échantillon par seconde active
  - `samples: Array<{ t: number /*ms epoch*/, distance, strokeRate, power, heartRate, pace, energy }>`
  - `state: 'idle'|'running'|'paused'|'finished'`, `startedAt`, `activeSeconds`
  - `summary() -> { seconds, distance, avgPace, avgPower, avgStrokeRate, energy, maxHeartRate }`
  - `toJSON()`, `static fromJSON(obj) -> Session`

Distance de séance = somme des incréments positifs de `data.distance` (une baisse = remise à zéro du rameur, l'incrément vaut 0 et la nouvelle valeur devient la référence).

- [ ] **Step 1: Tests**
  - `tick` appelé 3 fois dans la même seconde → 1 échantillon.
  - distance 100 → 150 → 0 → 30 : `samples.at(-1).distance === 180`.
  - start(0), pause(10 000), resume(70 000), finish(80 000) → `summary().seconds === 20`, aucun échantillon entre 10 et 70 s.
  - paquet `{ power: 150 }` puis `{ distance: 50 }` → le dernier échantillon a power 150 et distance 50.
  - `Session.fromJSON(JSON.parse(JSON.stringify(s)))` → même `samples`, même `state`, `summary()` identique.
  - `summary().avgPace` = `seconds / distance * 500` (arrondi à la seconde) ; 0 si distance 0.
- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** Implémenter `Session`.
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat: enregistrement de séance`

### Task 3: Fichier TCX

**Files:** Create `js/tcx.js`, `tests/tcx.test.js`

**Interfaces:**
- Consumes: `Session` (Task 2)
- Produces: `buildTcx(session: Session) -> string`

Structure : `TrainingCenterDatabase` > `Activities` > `Activity Sport="Other"` > `Id` (ISO de `startedAt`) > `Lap StartTime` (TotalTimeSeconds, DistanceMeters, Calories, Intensity `Active`, TriggerMethod `Manual`) > `Track` > un `Trackpoint` par échantillon : `Time`, `DistanceMeters`, `HeartRateBpm/Value` si > 0, `Cadence` (strokeRate arrondi), `Extensions/ns3:TPX/ns3:Watts`. Namespaces Garmin TCX v2 et ActivityExtension v2. Aucun point GPS.

- [ ] **Step 1: Tests** (séance de 3 échantillons construite à la main)
  - contient `<?xml version="1.0" encoding="UTF-8"?>` et `<Activity Sport="Other">`
  - 3 occurrences de `<Trackpoint>`
  - `<DistanceMeters>` du Lap = distance finale ; `<TotalTimeSeconds>` = `summary().seconds`
  - pas de `<HeartRateBpm>` quand heartRate vaut 0 ; présent avec la valeur sinon
  - `<ns3:Watts>150</ns3:Watts>` présent
- [ ] **Step 2:** FAIL → **Step 3:** implémenter → **Step 4:** PASS
- [ ] **Step 5:** Commit `feat: export TCX`

### Task 4: Strava

**Files:** Create `js/strava.js`, `tests/strava.test.js`

**Interfaces:**
- Produces (toutes reçoivent `fetchFn` pour les tests, `storage` = objet type localStorage) :
  - `authorizeUrl(clientId, redirectUri) -> string` — `https://www.strava.com/oauth/authorize?client_id=…&redirect_uri=…&response_type=code&approval_prompt=auto&scope=activity:write`
  - `exchangeCode(code, storage, fetchFn) -> Promise<void>` — `POST https://www.strava.com/oauth/token` (`grant_type=authorization_code`), enregistre `strava_tokens` `{access_token, refresh_token, expires_at}`
  - `getAccessToken(storage, fetchFn, nowSec) -> Promise<string>` — rafraîchit (`grant_type=refresh_token`) si `expires_at - 60 < nowSec`
  - `uploadTcx(tcx, name, storage, fetchFn, nowSec) -> Promise<{ activityId }>` — `FormData` (`file`, `data_type=tcx`, `activity_type=rowing`, `name`), puis `GET /api/v3/uploads/{id}` toutes les 2 s (max 15 essais) jusqu'à `activity_id` ou `error`
  - `isConfigured(storage) -> boolean`, `isConnected(storage) -> boolean`
- Clés localStorage : `strava_client_id`, `strava_client_secret`, `strava_tokens`.

- [ ] **Step 1: Tests** (avec `fetchFn` simulé et un `Map`-storage)
  - `authorizeUrl('123','https://x/')` contient `client_id=123` et `scope=activity%3Awrite` (ou `activity:write`).
  - `getAccessToken` avec jeton valide → aucun appel fetch, renvoie le jeton.
  - jeton expiré → un appel avec `grant_type=refresh_token`, nouveaux jetons stockés, nouveau jeton renvoyé.
  - `uploadTcx` : upload renvoie `{id: 9}`, premier statut `{activity_id: null}`, second `{activity_id: 42}` → `{activityId: 42}` (intervalle d'attente injectable : 4ᵉ paramètre optionnel `delayMs=2000`, mis à 0 en test).
  - statut `{error: 'duplicate of activity 7'}` → la promesse est rejetée avec ce message.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter → **Step 4:** PASS
- [ ] **Step 5:** Commit `feat: envoi Strava`

### Task 5: Bluetooth

**Files:** Create `js/ble.js`

**Interfaces:**
- Consumes: `parseRowerData` (Task 1)
- Produces: `class RowerConnection` :
  - `async connect()` — `navigator.bluetooth.requestDevice({ filters:[{services:[0x1826]}], optionalServices:[0x1826, 0x180D, 0x180A] })`, abonnement aux notifications `0x2AD1`
  - `onData: (RowerData) => void`, `onStatus: ('connecté'|'reconnexion…'|'déconnecté') => void`
  - reconnexion automatique sur `gattserverdisconnected` (3 essais, 2 s d'écart)
  - `async diagnose() -> Array<{ service: string, characteristics: string[] }>` — `requestDevice({ acceptAllDevices:true, optionalServices:[0x1826,0x180D,0x180A,0x1816,0x1818] })`, liste des UUID
  - `disconnect()`

Pas de test automatisé (API navigateur) ; vérifié sur le vrai rameur en Task 6.

- [ ] **Step 1:** Implémenter `RowerConnection`.
- [ ] **Step 2:** Commit `feat: connexion Bluetooth au rameur`

### Task 6: Interface et PWA

**Files:** Create `index.html`, `styles.css`, `js/app.js`, `manifest.webmanifest`, `sw.js`, `icon.svg`, `.claude/launch.json` (serveur statique `npx http-server -p 8080 -c-1`)

**Interfaces:** Consumes tout ce qui précède.

Comportement :
- Écran **Connexion** : bouton « Connecter le rameur », lien « Diagnostic », message si `navigator.bluetooth` absent (« Ouvre cette page dans Chrome »).
- Écran **Séance** : 6 tuiles (Temps, Distance, Allure /500 m `m:ss`, Coups/min, Watts, Calories) + tuile FC si reçue ; état Bluetooth ; boutons Démarrer / Pause / Reprendre / Terminer. `setInterval(1000)` → `session.tick(Date.now())` puis sauvegarde `localStorage['seance_en_cours']`. Wake Lock demandé au démarrage et redemandé sur `visibilitychange`.
- Au chargement : si `seance_en_cours` existe et n'est pas `finished` → proposer « Reprendre » ou « Terminer ».
- Écran **Résumé** : `summary()`, champ nom (défaut « Aviron – Merach MR-R11 »), « Envoyer sur Strava » (désactivé tant que non connecté, avec lien vers Réglages), « Télécharger le fichier » (`Blob` + `a[download]`, nom `aviron-AAAA-MM-JJ-HHMM.tcx`), « Nouvelle séance ». Après envoi réussi : lien `https://www.strava.com/activities/{id}`.
- Écran **Réglages** : client_id, client_secret, bouton « Connecter Strava » → `authorizeUrl` avec `redirectUri = location.origin + location.pathname` ; au retour, `?code=` → `exchangeCode`, puis nettoyage de l'URL. Encart d'aide : créer l'appli sur strava.com/settings/api, « Authorization Callback Domain » = domaine de la page.
- `sw.js` : met en cache les fichiers de l'appli (stratégie réseau d'abord, cache en secours).

- [ ] **Step 1:** Implémenter les fichiers.
- [ ] **Step 2:** Lancer le serveur local, ouvrir la page : aucune erreur console, les 4 écrans s'affichent, une séance simulée (appels `update` depuis la console) remplit les tuiles, se retrouve après rechargement, et le fichier TCX se télécharge.
- [ ] **Step 3:** Commit `feat: interface et installation`

### Task 7: Publication et essais réels

- [ ] **Step 1:** `README.md` : mise en route (GitHub Pages, création de l'appli Strava, installation sur la tablette).
- [ ] **Step 2:** Créer le dépôt GitHub et activer Pages — **avec l'accord de l'utilisateur** (publication).
- [ ] **Step 3:** Avec l'utilisateur : connexion au vrai MR-R11 (sinon : Diagnostic et adaptation de `ftms.js`), séance courte, envoi Strava. Si l'envoi est bloqué par CORS, le noter dans le README et garder le bouton fichier.
- [ ] **Step 4:** Commit `docs: mise en route`
