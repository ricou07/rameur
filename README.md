# Rameur — Merach MR-R11 → écran + Strava

Page web qui se connecte en Bluetooth au rameur Merach MR-R11, affiche la séance en direct
(temps, distance, allure /500 m, coups/min, watts, calories, fréquence cardiaque) et l'envoie
sur Strava en activité **Aviron**.

Fonctionne dans **Chrome sur Android** et **Chrome / Edge sur Windows**. Pas sur iPad/iPhone
(Safari ne gère pas le Bluetooth).

## Utilisation

1. Allume le rameur et donne quelques coups pour le réveiller.
2. Ouvre la page, touche **Connecter le rameur** et choisis-le dans la liste.
3. **Démarrer**, rame, **Pause** si besoin, puis **Terminer**.
4. Sur le résumé : **Envoyer sur Strava**. Le fichier de la séance est téléchargé et la page
   d'import de Strava s'ouvre : « Choisir des fichiers » → dossier Téléchargements → le fichier,
   type d'activité **Aviron**, puis « Enregistrer et afficher ». Gratuit, sans abonnement.
   Sur téléphone, si la page d'import ne s'affiche pas : menu ⋮ de Chrome → Version ordinateur.

La séance est sauvegardée chaque seconde : si la page se ferme, elle est proposée à la
reprise au prochain lancement.

Si le rameur n'apparaît pas dans la liste, utilise **Diagnostic Bluetooth** et envoie le
résultat : il indique ce que le rameur expose.

## Séances guidées

Après la connexion, choisis une séance (cardio, endurance, musculation) ou « Séance libre ».
La bande de blocs (largeur = durée, hauteur = cadence) défile en continu et montre la cadence cible,
la molette (1 à 10) et la durée de chaque bloc ; un petit rameur animé suit le rythme du métronome ;
une voix annonce les blocs, prévient 10 s avant de tourner la molette et t'encourage.
Le bouton 🔊 en haut coupe ou remet la voix. Le bouton 🥁 coupe ou remet le métronome, qui bat la
cadence cible d'un « tic » à chaque attaque. Au changement de bloc, son tempo part de ta cadence
réelle et rejoint la nouvelle cible en 10 secondes. La séance se termine seule à la fin du programme.

Ajouter une séance : un objet de plus dans `WORKOUTS` (`js/workouts.js`) — nom, famille, niveau,
description et blocs `{ seconds, spm, knob }`. `npm test` vérifie qu'elle est valide.

## Fréquence cardiaque (montre Garmin)

Sur la montre (ex. Epix Pro) : Paramètres → Fréquence cardiaque au poignet → « Diffuser pendant
l'activité », puis lance « Aviron en salle ». Dans l'appli, touche ❤ en haut et choisis la montre.
Le cœur s'affiche pendant la séance et part dans le fichier TCX. La montre enregistre aussi la séance
pour Garmin Connect et l'envoie à Strava, mais sans distance, watts ni allure. Envoie donc la séance de
l'appli (« Envoyer sur Strava ») et supprime sur Strava celle de la montre : elle reste dans Garmin
Connect et compte toujours dans l'entraînement Garmin.

## Installer sur la tablette

Ouvre la page dans **Chrome** (pas Samsung Internet) → menu ⋮ → **Ajouter à l'écran d'accueil**. L'appli s'ouvre
ensuite en plein écran comme une appli normale.

## Envoi direct sur Strava (option, abonnement Strava requis)

Depuis juin 2026, Strava réserve la création d'une application API aux abonnés.
Sans abonnement, l'import manuel ci-dessus suffit.


1. Va sur <https://www.strava.com/settings/api> et crée une application :
   - nom : libre (ex. « Mon rameur ») ; catégorie : Training ;
   - site web : l'adresse de la page ;
   - **Authorization Callback Domain** : le domaine de la page, par ex. `monpseudo.github.io`.
2. Dans la page, ⚙ **Réglages** : colle le **Client ID** et le **Client Secret**, puis
   **Connecter Strava** et accepte.

Les codes et l'accès Strava restent dans le navigateur de l'appareil ; ils ne sont jamais
dans le code publié.

## Mise en ligne (GitHub Pages)

Le Bluetooth n'est autorisé que sur une page en HTTPS. Publie ce dossier sur GitHub, puis
dans le dépôt : **Settings → Pages → Deploy from a branch → `main` / root**. La page est
servie à `https://<pseudo>.github.io/<dépôt>/`.

## Développement

- Tests : `npm test` (Node 18 ou plus récent, aucune dépendance).
- Serveur local : `node tools/serve.js` puis <http://localhost:8090/> (le Bluetooth est
  autorisé sur `localhost`).

## Profils et test de puissance

- Chaque personne crée son profil sur son téléphone (bouton 👤 en haut). Plusieurs profils peuvent
  partager un téléphone. Les profils restent dans le navigateur : un téléphone effacé les perd.
- **Test de puissance** (une fois, environ 15 min, molette 5) : 3 min d'échauffement, puis la cible
  monte de 15 W chaque minute jusqu'à ce qu'on ne la tienne plus 15 secondes. La référence vaut
  75 % de la meilleure minute.
- Avec un profil testé, chaque bloc a une cible en watts (pourcentage de la référence, champ `pct`
  des blocs dans `js/workouts.js`) : bande de puissance au-dessus de la bande de cadence, voix en watts.
- Après chaque séance ciblée d'au moins 10 min, la référence monte ou baisse de 2 % au plus selon
  les blocs durs (≥ 95 %, hors musculation). L'écran de fin l'indique.
- Une seule molette par séance (champ `knob` de la séance), dite avant le gros bouton « Démarrer ».

## Choix des séances

36 séances guidées (12 par domaine, de 15 à 30 minutes). On choisit d'abord le domaine (Cardio,
Endurance, Musculation), puis la séance ; « ← Domaines » revient en arrière.
