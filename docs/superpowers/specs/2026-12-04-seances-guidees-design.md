# Séances guidées avec voix — design

Date : 2026-12-04. Complète l'appli existante (`2026-12-01-rameur-merach-strava-design.md`).

## Intention

L'utilisateur rame sur un Merach MR-R11 et veut des séances de 20 à 30 minutes qui le guident, comme
le mode programme de l'appli Merach (photo fournie) : une suite de blocs avec une cadence cible, un
curseur qui avance, le temps restant en grand. Une voix en français annonce chaque bloc et l'encourage.
Trois familles : **cardio**, **endurance**, **musculation**. La fin reste la même qu'aujourd'hui :
résumé puis envoi Strava.

## Objectifs

- Choisir une séance guidée ou garder la séance libre actuelle.
- Écran guidé dans le style de la photo : bande de blocs, temps restant, cible du bloc, chiffres en bas.
- Voix française (synthèse vocale de Chrome) : annonce des blocs, compte à rebours, encouragements,
  rappel quand la cadence est trop basse ou trop haute.
- La résistance se règle par une **molette de 1 à 10** sur le rameur : l'appli ne la lit pas et ne la
  commande pas, la voix dit la position à mettre (« molette sur 7 »).

- **Ajouter des séances facilement plus tard** (demande de l'utilisateur) : Claude lui en écrira
  d'autres, plus courtes ou plus longues, plus faciles ou plus dures. Une séance = une entrée de données
  dans `js/workouts.js`, sans toucher au reste du code. Aucune limite de durée ni de nombre de blocs
  dans le code. Chaque séance porte un **niveau** (facile / moyen / dur), affiché sur sa carte, et la
  liste est groupée par famille puis triée par niveau et durée. Un test vérifie que chaque séance de la
  liste est valide (blocs non vides, cadence 10–50, molette 1–10, durées > 0, famille et niveau connus).

## Non-objectifs

- Pas d'éditeur de séances (approche B, à faire plus tard si besoin).
- Pas de phrases enregistrées (approche C).
- Pas de pilotage de la résistance par Bluetooth.
- Rien ne change dans le fichier TCX ni dans l'envoi Strava.

## Anti-objectifs

- Une voix qui parle sans arrêt : un encouragement au plus toutes les 60 s environ, jamais deux phrases
  qui se chevauchent.
- Casser la séance libre ou la reprise d'une séance après rechargement.

## Approches envisagées

- **A. Séances fixes dans le code + synthèse vocale Chrome** — retenue par l'utilisateur. Rapide,
  marche hors ligne ; voix un peu robotique selon le téléphone.
- B. A + éditeur de séances : plus souple mais plus long et peu pratique au téléphone ; reporté.
- C. A + phrases enregistrées : voix plus naturelle mais phrases figées, chaque changement est lourd.

## Les séances (proposition, à ajuster à l'usage)

Un bloc = durée, cadence cible (cps/min), molette (1–10), libellé court.
Échauffement et retour au calme inclus dans chaque séance.

| Séance | Famille | Niveau | Durée | Contenu |
|---|---|---|---|---|
| Pyramide de cadence | Cardio | moyen | 25 min | échauffement 4' 22 m4 ; 2' 25 / 1'30 30 / 2' 25 / 1'30 30 / 2' 25 / 1'30 35 / 2' 25 / 1'30 35 (tout en m5) ; 3' 30 m5 ; retour au calme 4' 20 m3 |
| Fractionné minute | Cardio | dur | 24 min | échauffement 5' 22 m4 ; 8 × (1' 32 m6 + 1' 22 m4) ; retour au calme 3' 20 m3 |
| Long régulier | Endurance | facile | 30 min | 5' 22 m4 ; 20' 24 m5 ; 5' 20 m3 |
| Paliers d'endurance | Endurance | moyen | 26 min | 4' 22 m4 ; 3 × (5' 24 m5 + 1' 27 m5) ; 4' 20 m3 |
| Force lente | Musculation | moyen | 26 min | 5' 22 m4 ; 6 × (2' 20 m9 + 1' 24 m4) ; 3' 20 m3 |
| Pyramide de résistance | Musculation | dur | 29 min | 4' 22 m4 ; blocs de 2' à 20 cps/min, molette 5-6-7-8-9-10-9-8-7, séparés de 30" 22 m4 ; retour au calme 3' 20 m3 |

## Écran guidé

```
22:29 restant                                         🔊
Bloc 3/9 · 30 cps/min · molette 6        Suivant : 25 cps/min · molette 4 dans 0:42
┌────┐┌──────┐┌────┐┌──────┐┌────┐┌────────┐
│ 25 ││  30  ││ 25 ││  30  ││ 25 ││   35   │   (largeur = durée, hauteur = cadence,
└────┘└──────┘└────┘└──────┘└────┘└────────┘    bloc en cours éclairé, trait = position)
   Allure 2:05/500   Cadence 28 (cible 30)   Distance 1 250 m   Watts 140   Calories 84
                    [ Pause ]   [ Terminer ]
```

- Bande de blocs en haut, sur toute la largeur ; blocs passés grisés, bloc en cours éclairé,
  trait vertical de progression.
- Temps restant de la séance en grand en haut à gauche.
- Cadence colorée : verte dans la cible (± 2), orange en dessous ou au-dessus.
- Bouton 🔊/🔇 pour couper la voix (choix mémorisé).
- Écran couché (tablette, téléphone en paysage) en priorité, debout reste lisible.

## Choix de la séance

Après connexion, l'écran de séance au repos montre la liste des séances par famille (nom, niveau, durée, une
ligne de description, mini-bande de blocs) et une carte « Séance libre ». Toucher une carte la
sélectionne ; « Démarrer » lance la séance choisie.

## Déroulé et voix

- Le temps du programme suit le **temps actif** de la séance : la pause gèle le programme.
- Au démarrage : « C'est parti : <nom>, <durée> minutes. Bloc 1 : … ».
- 10 s avant un changement de bloc : « Dans 10 secondes : <cadence> coups, molette sur <n> ».
  À la bascule : « Bloc <i> sur <n> : <durée>, <cadence> coups par minute ». La molette est redite
  seulement si elle change.
- Mi-séance et dernière minute : une phrase dédiée.
- Encouragements : phrase tirée au hasard d'une liste (sans répéter la précédente), au plus toutes les
  60 s, jamais dans les 15 s autour d'un changement de bloc.
- Cadence hors cible : si la moyenne des 15 dernières secondes est à plus de 3 coups de la cible
  (après les 20 premières secondes du bloc) : « Un peu plus vite, vise <cible> » ou « Relâche, vise
  <cible> ». Pas plus d'une fois toutes les 30 s.
- Pause / reprise : « Pause » / « On repart ».
- Fin du programme : « Séance terminée, bravo ! », puis la séance se termine seule et le résumé
  s'affiche (même chemin que « Terminer »).
- Voix : `speechSynthesis`, voix `fr-FR` si disponible, sinon voix par défaut avec `lang = 'fr-FR'`.
  Une nouvelle phrase importante (changement de bloc) coupe une phrase d'encouragement en cours.

## Reprise après rechargement

L'identifiant de la séance guidée est sauvegardé avec la séance en cours ; à la reprise, le programme
repart à la bonne position (temps actif).

## Découpage (indicatif, à confirmer dans le plan)

- `js/workouts.js` : la liste des séances (données pures).
- `js/guide.js` : logique pure et testée — position dans le programme à partir du temps actif
  (bloc, temps restant du bloc et total, bloc suivant) et événements à annoncer entre deux instants.
- `js/coach.js` : choix des phrases (annonces, encouragements, cadence hors cible) — pur et testé ;
  l'appel à `speechSynthesis` est isolé dans un petit lecteur injectable.
- `app.js`, `index.html`, `styles.css` : sélection, écran guidé, bouton voix, branchement.

## Cas particuliers

- « Séance libre » est la carte choisie par défaut : sans choix, tout se passe comme aujourd'hui.
- « Terminer » avant la fin du programme : fin normale, résumé de ce qui a été fait.
- Liaison Bluetooth perdue : le programme continue sur le temps actif (comme le chrono actuel) ; les
  rappels de cadence se taisent tant qu'aucune donnée n'arrive.

## Laissé au développeur

Textes exacts des phrases d'encouragement (une quinzaine, tutoiement, ton sportif et sobre), couleurs et
tailles précises, rendu de la bande (CSS ou SVG).
