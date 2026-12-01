# Rameur Merach MR-R11 → écran + Strava — conception

Date : 2026-12-01 — statut : validée

## Intention

Lire en Bluetooth les données du rameur Merach MR-R11 pendant la séance, les afficher en
grand sur une tablette Android ou un PC Windows, puis envoyer la séance sur Strava sans
passer par l'appli Merach.

## Objectifs

- Connexion Bluetooth au rameur depuis Chrome (Android) et Chrome/Edge (Windows).
- Affichage temps réel : temps, distance, allure /500 m, coups/min, watts, calories,
  fréquence cardiaque si le rameur la transmet.
- Démarrer / Pause / Terminer ; écran maintenu allumé (Wake Lock).
- Enregistrement seconde par seconde, sauvegardé au fil de l'eau (IndexedDB ou
  localStorage) : un plantage ne fait pas perdre la séance.
- Fin de séance : résumé, bouton « Envoyer sur Strava » (activité Aviron / `rowing`),
  bouton « Télécharger le fichier » (.tcx) en secours.

## Hors périmètre

Historique et statistiques, programmes d'entraînement, ceinture cardio séparée, iPad/iOS.

## Anti-objectifs

- Aucun secret Strava (client_secret, jetons) dans le code publié.
- Pas d'outil de build ni de dépendance lourde : la page doit rester modifiable à la main.

## Contraintes

- Web Bluetooth : Chrome/Edge uniquement, page servie en HTTPS (ou localhost).
- Hébergement : GitHub Pages (gratuit, HTTPS).
- Les codes Strava sont saisis une fois par appareil et stockés dans le navigateur.

## Approches considérées

1. **Page web installable (PWA) — retenue.** Un seul code pour la tablette et le PC,
   rien à installer, mise à jour instantanée. Limite : la page doit rester au premier plan.
2. Appli Android native (APK). Bluetooth plus robuste et fonctionnement écran éteint, mais
   installation manuelle, pas de version PC, recompilation à chaque changement.
3. Programme Windows seul. Écarté : ne couvre pas la tablette.

Pour Strava : **envoi direct par l'API + fichier en secours — retenu** (plutôt que fichier
seul), pour ne rien avoir à faire après chaque séance une fois configuré.

## Conception

### Bluetooth
- Service FTMS `0x1826`, caractéristique Rower Data `0x2AD1` (notifications).
- Décodage selon les drapeaux FTMS : cadence, nombre de coups, distance totale, allure
  instantanée, puissance, énergie, fréquence cardiaque, temps écoulé.
- Si le service FTMS est absent : écran de diagnostic listant les services et
  caractéristiques trouvés, pour adapter le décodage.
- Reconnexion automatique si la liaison tombe en cours de séance.

### Séance
- Un échantillon par seconde (horodatage + valeurs), stocké localement à chaque ajout.
- Au rechargement de la page, proposition de reprendre ou terminer une séance inachevée.

### Strava
- OAuth 2 (code d'autorisation) : redirection vers Strava, retour sur la page, échange du
  code contre les jetons avec le client_id/client_secret saisis dans les réglages.
- Jeton d'accès rafraîchi automatiquement avec le refresh token.
- Envoi : `POST /api/v3/uploads` avec le fichier TCX, `data_type=tcx`,
  `activity_type=rowing`, puis suivi du statut jusqu'à création de l'activité.
- **À vérifier tôt :** que Strava accepte ces appels depuis un navigateur (CORS). Sinon,
  le bouton fichier reste la voie de secours.

### Fichier TCX
- Points de trace par seconde : temps, distance cumulée, fréquence cardiaque, cadence,
  puissance (extension TPX `Watts`).

### Organisation
- Dossier `Documents\Claude\RameurMerach`, dépôt git à part.
- HTML + CSS + JavaScript (modules ES), manifeste PWA et service worker pour l'installation.

## Laissé au constructeur

Découpage des fichiers JS, mise en page exacte des tuiles, choix IndexedDB vs localStorage,
textes de l'interface.
