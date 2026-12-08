# Classements entre amis : calculs, sources et hypothèses

Réglages : `backend/app/moteurs/regles/classements.toml`. Calcul : `backend/app/moteurs/classements.py`.

## Les quatre tableaux (une saison = un trimestre civil, heure de Paris)

| Tableau | Calcul |
|---|---|
| Force | somme des points des deux meilleurs mouvements (traction lestée, dips lestés, développé couché, soulevé de terre) |
| Progression | gain en % du score de force par rapport à la base, plafonné à 50 %, à partir de 3 séances mesurées |
| Semaines en mer | semaines avec au moins une sortie au niveau vert |
| Kilomètres nagés | nages au vert dont la durée ne dépasse pas le temps conseillé pour la température de l'eau |

La base de la progression est le meilleur des 90 jours avant la saison ; à défaut, la première séance de la saison.

## Points d'un mouvement

    points = 100 × (charge ÷ poids^0,67) ÷ (seuil Élite × poids de référence^0,33)

- `charge` : le lest (tractions, dips) ou la barre, la plus forte entre ce qui a été soulevé et le 1RM estimé d'une
  série lourde (RPE 8 au moins, 6 répétitions au plus), comme pour les succès.
- `poids` : le poids du corps retenu le jour de la série.
- 100 points = le seuil du rang Élite, pour quelqu'un au poids de référence.

Exemple : 40 kg de lest à 76 kg aux tractions : `100 × (40 ÷ 76^0,67) ÷ (0,75 × 75^0,33)` = 70,5 points.

## Sources

- Exposant 0,67 : Jaric S. (2002), « Muscle strength testing: use of normalisation for body size », *Sports Medicine*
  32(10):615-631, DOI 10.2165/00007256-200232100-00002. Référence confirmée par son résumé ; texte intégral non lu.
  La revue recommande cet exposant pour une force ; d'autres travaux défendent des exposants plus élevés.
- Facteur des repères femmes (0,72) : rapport entre les références femmes et hommes de la formule IPF GL (document de
  mai 2020) à 63 kg : 0,70 au développé couché, 0,73 au total.

## Hypothèses de modélisation (choix de jeu, à ajuster à l'usage)

- Appliquer l'exposant au **lest** des tractions et des dips, alors que le corps est lui aussi soulevé.
- Les seuils Élite (`niveaux.toml`), les poids de référence (75 kg ; 63 kg en repères femmes), le nombre de
  mouvements additionnés, la fenêtre et le plafond de la progression.
- Appliquer à tous les mouvements un facteur femmes tiré du développé couché et du total.

## Limites

Tout repose sur ce que chacun saisit (charges, RPE, pesées). Aucun contrôle : entre amis, on se fait confiance.
