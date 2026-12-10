# Profils, test de puissance et séances ciblées — design

Date : 2026-12-10. Complète `2026-12-04-seances-guidees-design.md` (séances guidées, voix, bandes,
métronome) et l'appli existante (`js/*.js`).

## Intention

La famille de l'utilisateur rame sur le même Merach MR-R11, chacun avec son propre téléphone. Il veut
des entraînements **ciblés et personnels** : chaque personne fait **une fois** un test de puissance,
l'appli en tire sa **puissance de référence**, puis les séances donnent pour chaque bloc une cadence
**et une puissance cible en watts** adaptées à la personne. La référence **s'ajuste toute seule** au fil
des séances. Un **graphique de puissance** (vert dans la cible, rouge en dehors) s'ajoute à celui de
la cadence.

## Objectifs

- Profils sur le téléphone : prénom, puissance de référence, résultat du test, historique.
- Test par paliers (choisi par l'utilisateur, approche A) proposé à la création du profil.
- Séances : chaque bloc a un pourcentage de la référence → watts cibles affichés, annoncés, suivis.
- Ajustement automatique de la référence après chaque séance ciblée.
- Deux bandes en séance quand le profil est testé : puissance en haut, cadence en dessous.

## Non-objectifs

- Pas de serveur, pas de comptes en ligne, pas de synchronisation entre téléphones (choix de
  l'utilisateur : « chacun sur son téléphone »).
- Pas d'export/import de profil pour l'instant (possible plus tard).
- Pas d'éditeur de séances, pas de zones cardiaques.
- Fichier TCX et envoi Strava inchangés.

## Anti-objectifs

- Un test trop dur ou trop compliqué pour les enfants.
- Une référence qui fait le yoyo d'une séance à l'autre.
- Casser l'usage actuel : séance libre, séances sans profil, reprise après rechargement.

## Contraintes

- Appli statique (GitHub Pages), modules JS sans build, tests `node --test`.
- Tout est stocké dans `localStorage` du téléphone ; un téléphone effacé perd ses profils.
- Les watts du rameur dépendent de la force, de la cadence **et** de la molette (1–10, manuelle,
  non lue par l'appli).
- L'écran de séance doit tenir sans défiler sur téléphone debout (412 × 780) et couché (844 × 390),
  comme aujourd'hui.

## Approches envisagées

- **Retenue : tout ajouter à l'appli actuelle.** Le profil est une fiche dans `localStorage`, le test
  est une séance par blocs générée (avec une règle d'arrêt), les blocs des séances gagnent un
  pourcentage de puissance, les bandes existantes sont réutilisées pour la puissance.
- Appli séparée pour le test : écartée, tout serait recodé en double et le lien test → séances perdu.
- Viser une allure /500 m au lieu des watts (façon Concept2) : écartée, ce n'est pas la demande et
  l'allure découle des watts.

## Profils

- Stockage : `localStorage['profils'] = { activeId, list: [Profil] }`.
- `Profil = { id, name, createdAt, ftp: number|null, test: TestResult|null, history: [Change] }`
  - `TestResult = { date, bestMinuteWatts, lastStepWatts, steps, avgSpm, knob: 5 }`
  - `Change = { date, from, to, reason: 'test' | 'ajustement' }`
- Premier lancement sans profil : écran « Qui rame ? » → saisir un prénom → profil créé et actif →
  l'appli propose le test.
- Plusieurs profils possibles sur un même téléphone (un enfant sur le téléphone d'un parent).
- En-tête : une pastille « 👤 Prénom » ouvre l'écran **Profil** : choisir le profil actif, en créer un,
  en supprimer un (avec confirmation), voir la référence, la date du test, l'historique des
  changements ; bouton « Faire le test » (ou « Refaire le test », discret — *mon choix* : l'utilisateur
  a dit « une seule fois », mais refaire le test après une longue pause doit rester possible).
- On peut ramer sans profil ou avec un profil non testé : séances comme aujourd'hui (cadence seule).

## Test de puissance par paliers

- Séance spéciale générée, molette **5** pour tout le test (dit par la voix et affiché).
- **Échauffement** 3 min, cadence libre, pas de cible de puissance.
- **Paliers** d'1 min : 50 W, 65 W, 80 W… (+15 W par palier, 40 paliers au plus).
- **Arrêt** : à partir de la 15ᵉ seconde d'un palier, si la moyenne de puissance des 15 dernières
  secondes est sous 95 % de la cible → fin du test. Bouton « J'arrête » à tout moment. Secondes sans
  données du rameur (liaison perdue) : ignorées, ne déclenchent pas l'arrêt ; la voix le signale.
- **Cadence** libre pendant le test (*mon choix* : imposer une cadence limiterait les watts) : pas de
  métronome, pas de bande de cadence ; la bande de puissance montre les paliers.
- **Résultat** : `bestMinuteWatts` = meilleure moyenne glissante sur 60 s pendant les paliers ;
  `ftp = round(0,75 × bestMinuteWatts)`. Si moins de 2 paliers complets → « test incomplet », rien
  n'est enregistré.
- Fin : la séance s'arrête (même chemin que « Terminer »), l'écran de fin affiche le résultat
  (« Ta puissance de référence : 142 W ») ; la séance reste envoyable sur Strava comme les autres.
- Voix : annonce de chaque palier (« Palier 4 : 95 watts »), encouragements, « Test terminé, bravo ! ».

## Une seule molette par séance (demande de l'utilisateur, 2026-12-10)

- L'utilisateur n'a pas le temps de tourner la molette pendant la séance : **chaque séance a un seul
  réglage**, `knob` au niveau de la séance (plus de molette par bloc). Il est annoncé au départ
  (« Règle la molette sur 5 ») et affiché sur la carte de la séance et en haut de l'écran ; la voix
  n'en parle plus aux changements de bloc.
- L'intensité vient de la cadence et des watts. Cardio et endurance : molette **5** (comme le test,
  donc des watts comparables). Musculation : molette **8**, l'effort varie par la cadence et les watts.
- « Pyramide de résistance » devient **« Pyramide de force »** : molette 8, blocs de 2 min à 20 coups
  dont la cible monte 80 → 85 → 90 → 95 → 100 → 95 → 90 → 85 → 80 %, séparés de 30 s à 24 coups / 55 %.
- « Force lente » : molette 8, 6 × (2 min à 20 coups / 95 %, 1 min à 24 coups / 55 %).
- Blocs de force (exclus de l'ajustement) : séance à molette ≥ 8 ou bloc à 22 coups ou moins.

## Préparation avant le départ (demande de l'utilisateur, 2026-12-10)

- Choisir une séance (ou le test) ne la lance pas. L'écran de séance s'affiche **en préparation** :
  bandes au temps 0, bonhomme immobile, et par-dessus un **gros bouton « Démarrer »** avec la
  consigne « Règle la molette sur N et installe-toi ». La voix dit cette consigne une fois.
- Un petit lien « Changer de séance » ramène à la liste. Rien n'est enregistré tant qu'on n'a pas
  touché « Démarrer » (pas de chrono, pas de sauvegarde, pas de métronome).
- « Démarrer » lance la séance : chrono, métronome, annonce de départ et du premier bloc (sans
  répéter la molette). La séance libre garde son fonctionnement actuel.

## Séances ciblées

- Chaque bloc des séances gagne `pct` (pourcentage de la référence, 30–150). Watts cibles =
  `round(ftp × pct / 100)`.
- Pourcentages des 6 séances existantes (à affiner à l'usage) : échauffement 55, retour au calme 50,
  endurance 70, endurance soutenue 80, « 25 coups » de la pyramide 75, blocs à 30 coups 90,
  blocs à 32–35 coups 110–115, blocs de force (molette 8–10, 20 coups) 95–100, récupérations 55.
- La voix ajoute les watts : « Bloc 3 sur 9 : 2 minutes, 30 coups, 135 watts ».
- Rappel de puissance comme celui de la cadence : moyenne 15 s < 95 % → « Pousse plus fort, vise
  135 watts » ; > 110 % → « Garde de la réserve, vise 135 watts ». Un seul rappel (puissance ou
  cadence) toutes les 30 s au plus, la puissance d'abord.
- La case Watts se colore en vert dans la cible (± 5 %), orange sinon.
- Liste des séances : avec un profil testé, chaque carte indique la plage de watts.

## Ajustement automatique

- Après chaque séance ciblée terminée avec le profil testé et au moins 10 min actives.
- On regarde les **blocs durs** (`pct ≥ 95`) **entièrement faits**. Pour chacun : moyenne des watts
  (secondes sans données exclues) ÷ cible.
- Si aucun bloc dur fait → pas de changement.
- Moyenne des rapports ≥ 1,02 et chaque bloc dur ≥ 0,97 → référence **+2 %**.
- Moyenne des rapports < 0,93 → référence **−2 %**.
- Sinon pas de changement. Jamais plus de ±2 % par séance. Arrondi au watt.
- Le changement est enregistré dans `history` et affiché sur l'écran de fin
  (« Ta référence passe de 150 à 153 W »).

## Écran de séance

- Profil testé : **deux bandes** qui défilent ensemble avec le même trait de position.
  - En haut, **puissance** : hauteur du bloc = watts cibles (échelle : 150 % de la référence = 100 %),
    texte = watts cibles + temps restant en gros (bloc en cours) ou durée (blocs à venir), courbe de
    watts seconde par seconde, verte à ± 5 % de la cible, rouge sinon, barre de position à la hauteur
    des watts du moment.
  - En dessous, **cadence** : comme aujourd'hui, plus basse, texte = cadence + molette.
- Sans profil testé : bande de cadence seule (inchangé).
- Hauteurs à régler pour tenir sans défiler sur 412 × 780 et 844 × 390.
- Les courbes (puissance et cadence) sont sauvegardées avec la séance en cours, pour ne plus les
  perdre au rechargement (*mon choix*, corrige une limite connue).

## Précisions (après relecture — choix de Claude, à vérifier par l'utilisateur)

- **Molette et watts** : la cible en watts vaut pour tous les blocs. Comme la référence est mesurée
  molette 5, les blocs de **force** (séance à molette ≥ 8 ou cadence ≤ 22) sont **exclus de
  l'ajustement automatique**, pour qu'un
  pourcentage mal réglé ne fasse pas baisser la référence à chaque séance. Les pourcentages de ces
  blocs pourront être affinés à l'usage.
- **Le test dans le modèle existant** : on généralise plutôt que de dupliquer. Une séance peut avoir
  `kind: 'test'` ; ses blocs ont `spm: null` (pas de cible de cadence) et des watts fixes `watts`
  au lieu de `pct`. `validateWorkout` accepte `spm: null` seulement pour `kind: 'test'`. Le coach ne
  parle pas de cadence et le métronome se tait quand `spm` est `null`. La règle d'arrêt est une
  fonction pure à part (`shouldStopTest`). Le test en cours se reprend après rechargement comme les
  autres séances (les paliers se recalculent à l'identique).
- **Pause** : tout se compte en temps actif ; à la pause et à la reprise, les fenêtres de 15 s
  repartent de zéro ; les secondes en pause ne sont pas des échantillons.
- **Meilleure minute** : moyenne glissante sur 60 secondes actives consécutives de la phase des
  paliers (échauffement exclu), à cheval sur deux paliers si besoin, palier interrompu compris.
  « 2 paliers complets » = 2 paliers menés jusqu'à leur fin avant l'arrêt. `lastStepWatts` = cible du
  dernier palier complet.
- **Watts utilisés** : la puissance instantanée du rameur (FTMS), un échantillon par seconde ; la
  moyenne sur 15 s suffit à lisser.
- **Ajustement** : un bloc « entièrement fait » est un bloc dont la fin a été atteinte (pas coupé par
  « Terminer ») ; seules les secondes actives comptent. Le test ne déclenche jamais d'ajustement
  (il fixe la référence). Profil non testé ou pas de profil : aucun ajustement.
- **Sauvegarde** : les nouveaux champs (courbes, profil utilisé) sont facultatifs ; une séance
  sauvegardée par l'ancienne version se recharge sans courbes. Taille : quelques dizaines de ko pour
  30 min, sans souci.
- **Fichier TCX / Strava** : inchangés ; le prénom n'est pas mis dans le fichier ; le test est une
  séance d'aviron comme une autre (le nom se choisit à l'import Strava).

## Laissé au développeur

Découpage exact des modules (au moins : profils, test/analyse, ajustement, tous purs et testés),
textes exacts de la voix, couleurs et tailles, rendu des cartes, nom des clés internes autres que
`profils`.
