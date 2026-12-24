---
tags:
  - cdc
  - module
module: streetlifting
statut: brouillon
---

# 🏋️ Streetlifting

← [[00 - Sommaire|Sommaire]] · [[02 - Périmètre|Périmètre]]

> [!abstract] En une phrase
> Un carnet d'entraînement qui ne se contente pas d'enregistrer : il analyse chaque séance et calcule la suivante en fonction du bloc en cours, de l'effort perçu et de mon état de récupération.

## Saisie d'une séance
**Écran :** formulaire de séance

**Actions possibles :**
- Partir de la séance du jour générée, ou d'une séance vierge
- Ajouter un exercice, puis ses séries : répétitions, charge (lest), RPE
- Noter le ressenti global de la séance (1 à 10, code couleur vert / orange / rouge)
- Enregistrer, modifier ou supprimer une séance passée

**Données affichées :**
- Liste des exercices disponibles
- 💡 Prévu vs réalisé, quand la séance vient de la génération automatique
- Récapitulatif avant validation

**Croisements :** envoie le RPE et le type de séance → [[05 - Vie courante#Gestionnaire de récupération|Récupération]] et [[05 - Vie courante#Gestionnaire de cheat meal|Cheat meal]]

## Historique via calendrier
**Écran :** calendrier (vue mois / semaine)

**Actions possibles :**
- Naviguer de mois en mois
- Cliquer sur un jour pour ouvrir la séance réalisée
- 💡 Filtrer par exercice
- Colorier une période (plusieurs jours, un mot, une couleur) : une explication, sans effet sur les séances ni sur les calculs. Visible au calendrier, derrière les courbes et dans le message pour l'IA
- Décaler une séance prévue (glisser, ou date choisie dans son panneau), l'abandonner, annuler. Un conflit prévient sans bloquer
- Une séance manquée reste « à rattraper » tant qu'elle n'est ni faite, ni décalée, ni abandonnée

**Données affichées :**
- Séances réalisées, avec la pastille de ressenti
- Plages colorées selon le bloc (force, volume, deload…)

## Calcul du 1RM estimé
**Écran :** pas d'écran dédié — affiché dans le détail des séances, les graphiques et la fiche de l'objectif

**Actions possibles :**
- Consulter le 1RM estimé actuel de chaque mouvement et son historique

**Données affichées :**
- 1RM estimé sur tractions, dips et muscle-up, par la **formule RPE** appliquée à la charge totale (poids du corps + lest)
- Date et détail de la meilleure performance

> [!warning] ⚠️ Mouvements au poids du corps
> Sur une traction lestée, la charge réellement soulevée = poids du corps + lest. Le calcul doit se faire sur ce total, puis retrancher le poids du corps pour afficher un 1RM « en lest ». Le poids du corps vient de la [[05 - Vie courante#Pesée hebdomadaire|pesée hebdomadaire]] (moyenne mobile à la date de la séance).

> [!example] Formule retenue (décision du 18/11/2026)
> 1. **Charge totale** = poids du corps (moyenne mobile des pesées) + lest
> 2. **Effort équivalent** = répétitions + répétitions en réserve, avec réserve = 10 − RPE
> 3. **% du 1RM** lu dans la table RPE (Tuchscherer) pour cet effort équivalent
> 4. **1RM total** = charge totale ÷ % · **1RM en lest** = 1RM total − poids du corps
>
> *Exemple : 75 kg de poids du corps, 5 reps à +20 kg, RPE 8 → effort équivalent 7 reps → 81,1 % → 95 ÷ 0,811 = 117,1 kg → **1RM en lest ≈ 42 kg**.*
>
> Pas d'Epley ni de Brzycki : une série sans RPE n'entre pas dans le calcul. Une série en échec compte ses répétitions réussies à RPE 10. Le 1RM d'une séance est la **moyenne** de ses séries qui en mesurent un, jamais moins que ce qui a été soulevé ; une répétition unique à la limite (RPE 10 ou échec), à la charge la plus lourde du jour, fait foi seule.
>
> **Une série ne mesure un max que si** son RPE est d'au moins 7 (ou en échec) **et** si répétitions faites + en réserve ne dépassent pas 10 (22/12/2026). Sinon l'appli n'affiche pas de max et montre seulement ce qui a été soulevé.

**Croisements :** envoie le 1RM estimé → [[06 - Objectifs|Objectifs]] (calcul de la progression)

## Graphiques d'évolution
**Écran :** page Analyse du module

**Actions possibles :**
- Choisir la période : séance, semaine, mois (un total ne se lit pas séance par séance)
- Choisir le mouvement, la métrique et, quand il le faut, le type de séance
- Survoler ou cliquer un point pour voir le détail

**Données affichées :**
- 1RM estimé, charge réelle, tonnage, séries, répétitions, RPE moyen

> [!info] Une courbe ne relie que ce qui se compare (22/12/2026)
> Chaque graphique affiche la question à laquelle il répond.
>
> | Métrique | Question | Ce qui se compare | Forme |
> | --- | --- | --- | --- |
> | 1RM estimé | Est-ce que je deviens plus fort ? | toutes les séances : l'estimation les ramène à la même mesure | une courbe |
> | Charge réelle | Pour un même type de séance, est-ce que je mets plus lourd ? | un seul type à la fois ; pas le poids du corps, où elle vaut toujours 0 | une courbe |
> | RPE moyen | Pour un même type de séance, est-ce plus dur ou plus facile ? | un seul type à la fois, avec la charge au survol | une courbe |
> | Tonnage, séries, répétitions | Combien de travail en tout ? | des semaines ou des mois entiers | des barres depuis zéro |
>
> **Types de séance :** ceux du calendrier (force, volume, poids du corps, test), plus le cluster, à part. Une séance qui en mêle deux compte dans chacun.

## Organisation par blocs
**Écran :** calendrier + formulaire de bloc

**Actions possibles :**
- Créer un bloc : type (force, volume, deload, spécifique…), dates de début et de fin
- Modifier un bloc, le rattacher à ses objectifs (un par mouvement)

**Données affichées :**
- Bloc actif et avancement (ex. semaine 3 / 6)

**Croisements :** reçoit la structure des blocs ← [[06 - Objectifs|Objectifs]]

## Génération automatique de séance
**Écran :** « Séance du jour » — affichée à l'ouverture du module et sur le [[07 - Transversal#Dashboard d'accueil|dashboard d'accueil]]

**Actions possibles :**
- Consulter la séance proposée
- L'accepter telle quelle ou l'ajuster à la main
- Lancer la saisie à partir d'elle

**Données affichées :**
- Exercices, séries, répétitions, charges proposées
- 💡 Justification courte de l'ajustement (ex. « −2,5 kg : RPE 10 sur un 5×5 en bloc volume »)

**Croisements :** reçoit ← le bloc actif, la dernière séance (RPE + ressenti), le [[05 - Vie courante#Suivi du sommeil|sommeil]] et l'[[05 - Vie courante#Gestionnaire de récupération|état de récupération]]

### Principes de l'auto-régulation (à détailler plus tard)
- La cible de RPE dépend du **format** : un single vise un RPE élevé, un 5×5 un RPE modéré, une série de volume autour de RPE 7.
- Elle dépend aussi du **bloc** : en bloc volume, un RPE trop haut signale une séance trop dure ; en bloc force, un RPE 10 sur un single est normal, et un RPE bas valide la montée en charge.
- RPE au-dessus de la cible, échec ou ressenti rouge → maintien ou baisse de charge (ex. −2,5 kg), voire deload localisé.
- Sommeil insuffisant ou récupération incomplète → séance allégée, ou tentative de max reportée.
- ~~❓ D'où vient la structure de base d'une séance ?~~ → du fichier JSON du bloc (ci-dessous).

### Adaptation de la suite du programme (22/12/2026)
- **Séance reconnue :** même mouvement, même nature, répétitions à une près, à 2 jours près. Se corrige dans la saisie.
- **Tendance :** 2 séances sur les 3 dernières (28 jours). Baisse de 5 % au plus, hausse de 2,5 % au plus ; en tout, entre −15 et +10 %.
- **Une seule mauvaise séance ne change rien.** Nuit courte, mauvais ressenti ou récupération incomplète divisent son poids par deux.
- **Le jour même :** 2 % de moins après une nuit courte ou sans récupération, sauf pour un test.
- **Coupure :** reprise allégée de 2,5 % (2 semaines) à 15 % (6 mois), pour la première séance.
- Le programme importé n'est jamais modifié ; chaque changement tient en une phrase.

Seuils : `moteurs/regles/adaptation.toml`. Raisons, sources, hypothèses : `docs/recherche/adaptation-du-programme.md`.

### Règles validées (18/11/2026)

**Exercices de base** (décision du 07/12/2026) :
- **principaux**, avec 1RM et objectifs : traction lestée, dips lestés, muscle-up lesté (charge = poids du corps + lest), développé couché, soulevé de terre (charge à la barre seule, sans pesée) ;
- **au poids du corps**, sans charge ni 1RM : tractions, dips, muscle-up, pompes, squat ;
- **renfo**, saisi par son seul nombre de séries, pour la récupération : curl, extension triceps, élévations latérales et frontales, squat.

La prise (supination, pronation, neutre) se choisit à chaque série de tractions. Dans un **cluster** de tractions, elle se choisit répétition par répétition ; la fatigue par muscle en tient compte. Une série de **back-off** compte dans la fatigue, jamais dans le 1RM ni dans l'auto-régulation.

**Types de séance** : test 1RM (violet), force (rouge), volume (bleu), poids de corps (vert). Un test s'intitule « Test 1RM Traction » ; sa **montée en charge** est un échauffement : elle compte dans la fatigue (comme facile, sauf RPE noté), jamais dans le max.

**Format d'un bloc** (fichier JSON importé) : la suite des séances se répète `cycles` fois, sans jour fixe, ou chaque séance porte sa `date` (alors `cycles` vaut 1). Jusqu'à 200 séances et 100 répétitions par série. `"series": [3, 5]` est une plage dans laquelle l'algorithme choisit.

```json
{
  "nom": "Printemps — trois mouvements",
  "type": "force",
  "cycles": 1,
  "objectifs": [
    { "exercice": "traction", "valeur_cible_kg": 55, "date_cible": "2027-03-27" },
    { "exercice": "dips",     "valeur_cible_kg": 70, "date_cible": "2027-04-03" }
  ],
  "seances": [
    { "nom": "Haut du corps lourd", "date": "2027-01-04",
      "exercices": [
        { "exercice": "traction", "series": [3, 5], "reps": 3, "rpe_cible": 8 },
        { "exercice": "dips",     "series": 4,      "reps": 5, "rpe_cible": 7.5 }
      ],
      "renfo": [{ "exercice": "curl", "series": 3 }] }
  ]
}
```

- **Plusieurs objectifs** (22/12/2026) : un par mouvement, chacun avec sa cible et sa date. L'ancien format, avec un seul `objectif`, marche toujours.
- **Isolation** : dans les mêmes séances, sous `renfo` ou parmi les exercices ; seul le nombre de séries compte.
- **Test 1RM** (22/12/2026) : `"type_seance": "test"`. Les paliers de la montée en charge portent `"echauffement": true`, la tentative non. Un programme écrit en toutes lettres (« TEST 1RM : montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 ») est compris aussi.
- **Plusieurs blocs à la fois** (23/12/2026) : `{"blocs": [...]}`, une liste, ou plusieurs JSON à la suite. Chaque bloc s'arrête après sa dernière séance, donc les fins peuvent être différentes. Schéma : `docs/import/schema-blocs.json`.
- **Ajouter, remplacer ou ignorer** : un bloc qui porte l'`id` ou le nom d'un bloc existant le remplace. Les séances faites restent, les décalages suivent leur séance, et la version d'avant est gardée. Un bloc identique est ignoré, un bloc absent du texte n'est pas touché. L'aperçu le dit avant, et on peut choisir autrement.
- **La séance du jour** vient du bloc dont la séance est datée le plus tôt ; à défaut, du plus récent. Deux blocs le même jour donnent une seule séance, la plus lourde d'abord, qui compte pour les deux.
- Au-delà de 12 répétitions, la table RPE ne dit plus rien : la charge part de ce qui a été fait, ou reste à choisir.
- Exemples : `docs/exemples/plusieurs-blocs.json` (trois blocs), `docs/exemples/programme-plusieurs-objectifs.json` (complet) et `docs/exemples/bloc-force.json` (ancien format).

**Charge proposée** — même table RPE que le 1RM :
- charge totale = 1RM estimé récent × %(reps, RPE cible) ; lest = charge totale − poids du corps, **arrondi à 1,25 kg**, jamais négatif
- garde-fous : ±5 % au plus d'une séance à l'autre ; deux séances de suite en échec → deload localisé (−10 %, une fois ; il faut ensuite deux nouveaux échecs). La limite de ±5 % tient compte de l'arrondi, et ne retient pas l'allègement d'un bloc de décharge. Ces comparaisons se font **dans le même format** (même nombre de reps) : des triples lourds ne brident pas une série de 8, et un cluster ne se compare qu'à des clusters
- premier essai d'un format : pas plus de 5 % au-dessus de la charge totale la plus lourde des 6 dernières semaines
- **sans max fiable**, aucune extrapolation : premier essai d'un format → la plus lourde charge déjà soulevée sur au moins autant de répétitions ; format déjà fait → la charge de la dernière fois, ± 2,5 kg selon le RPE ; rien de comparable → l'utilisateur choisit
- une série plus longue passée plus lourd depuis, sans effort plus dur, sert de minimum
- séries : bas de la plage si la dernière séance était trop dure (ou en échec), haut si elle était trop facile, milieu sinon
- chaque proposition affiche sa justification (ex. « −3,75 kg : RPE 9,5 la dernière fois »)

**Cibles de RPE par défaut** (quand le bloc n'en donne pas) :

| Format | Force / spécifique | Volume | Deload |
|---|---|---|---|
| Single | 9 | 8 | 6 |
| 2–3 reps | 8,5 | 8 | 6 |
| 4–6 reps (5×5) | 8 | 7,5 | 6 |
| 7 reps et plus | 7,5 | 7 | 6 |

En deload, un tiers de séries en moins. Nuit < 6 h → cible −1 ; nuit < 4 h → cible −1 et pas de tentative de max (RPE plafonné à 8). Toutes ces valeurs vivent dans `backend/app/moteurs/regles/autoregulation.toml`.
